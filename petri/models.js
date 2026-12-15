// Procedural figures: gradient mushrooms, mother colonies, black mold, glassware.
;(function() {
    'use strict'
    var C = petriConfig, Geometry = lowPolyGL.Geometry
    var GREY = [[0.4, 0.43, 0.45], [0.64, 0.67, 0.68]]
    var AGAR = [[0.86, 0.87, 0.86], [0.92, 0.925, 0.915]]
    var MOLD = [[0.26, 0.4, 0.09], [0.42, 0.56, 0.2]], SKIN = [[1, 0.96, 0.88], [0.72, 0.62, 0.9]]   // cream bodies against lilac ones

    function rgb(hex) { return lowPolyGL.rgb(hex) }
    function mix(a, b, k) { return a.map(function(v, i) { return v + (b[i] - v) * k }) }

    // Every mushroom owns a gradient of its colour. The colour is the same for both sides.
    function stops(side, mask) {
        var list = petriDish.bits(mask).map(function(b) { return rgb(C.palette[b]) })
        if (!list.length) return GREY
        return list.length > 1 ? list : [list[0], mix(list[0], [1, 1, 1], 0.5)]
    }
    function ramp(list, k) {
        var p = Math.max(0, Math.min(0.9999, k)) * (list.length - 1), i = Math.floor(p)
        return mix(list[i], list[i + 1], p - i)
    }
    function tileTint(owner, mask) {
        if (owner === 2) return MOLD
        if (owner < 0) return AGAR
        var s = stops(owner, mask), shade = owner ? [0.12, 0.13, 0.16] : [1, 1, 1]
        return [mix(s[0], shade, owner ? 0.45 : 0.12), mix(s[0], shade, 0.32)]
    }

    function push(geo, p, n, c) { geo.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]) }

    // Smooth surface of revolution. profile = [[radius, y], ...], colour = fn(0..1 along the profile, angle).
    function lathe(geo, profile, colour, at, segments) {
        var n = segments || 28, last = profile.length - 1
        at = at || [0, 0, 0]
        var normals = profile.map(function(p, i) {
            var a = profile[Math.max(0, i - 1)], b = profile[Math.min(last, i + 1)]
            var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
            return [dy / len, -dx / len]
        })
        function vertex(i, j) {
            var a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = profile[i], m = normals[i]
            push(geo, [at[0] + p[0] * c, at[1] + p[1], at[2] + p[0] * s], [m[0] * c, m[1], m[0] * s], colour(i / last, a))
        }
        for (var i = 0; i < last; i++) for (var j = 0; j < n; j++) {
            vertex(i, j); vertex(i + 1, j); vertex(i + 1, j + 1)
            vertex(i, j); vertex(i + 1, j + 1); vertex(i, j + 1)
        }
    }
    function ball(geo, x, y, z, rx, ry, rz, colour, n) {
        var rows = n || 8, cols = rows * 2
        function v(i, j) {
            var a = i / rows * Math.PI, b = j / cols * Math.PI * 2
            var d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]
            var m = [d[0] / rx, d[1] / ry, d[2] / rz], len = Math.hypot(m[0], m[1], m[2])
            push(geo, [x + d[0] * rx, y + d[1] * ry, z + d[2] * rz], m.map(function(q) { return q / len }), typeof colour === 'function' ? colour(1 - i / rows) : colour)
        }
        for (var i = 0; i < rows; i++) for (var j = 0; j < cols; j++) {
            v(i, j); v(i + 1, j); v(i + 1, j + 1); v(i, j); v(i + 1, j + 1); v(i, j + 1)
        }
    }

    // Cap profiles run from the lip to the crown.
    function capProfile(kind) {
        var out = [[0.12, -0.02], [0.4, -0.05]], i, t
        for (i = 0; i <= 10; i++) {
            t = i / 10
            if (kind === C.SPIT) out.push([0.5 * Math.pow(1 - t, 0.72) + 0.09 * t, 0.86 * t])                                   // tall funnel
            else if (kind === C.SHIELD) out.push([0.66 * Math.pow(Math.cos(t * Math.PI / 2), 0.55), 0.4 * Math.sin(t * Math.PI / 2)])  // wide helmet
            else if (kind === C.HEAL) out.push([0.54 * Math.cos(t * Math.PI / 2) + 0.07 * Math.sin(t * Math.PI), 0.58 * Math.sin(t * Math.PI / 2)]) // soft bell
            else if (kind === C.BRAWL) out.push([0.57 * Math.pow(Math.cos(t * Math.PI / 2), 0.72), 0.52 * Math.sin(t * Math.PI / 2)]) // heavy bun
            else out.push([0.43 * Math.pow(Math.cos(t * Math.PI / 2), 0.8), 0.42 * Math.sin(t * Math.PI / 2)])
        }
        return out
    }

    // Every class has its own temper: rage, pride, disgust, joy. Grey ones are still asleep.
    function face(geo, kind, value, ink, brow, mood) {
        var white = [1, 1, 1], tongue = [0.95, 0.42, 0.45]
        function eye(x, y, r, px, py, pupil) {
            ball(geo, x, y, 0.27, r, r * 1.12, 0.08, white, 8)
            ball(geo, x + px, y + py, 0.335, pupil, pupil * 1.2, 0.03, ink, 6)
            ball(geo, x + px - pupil * 0.35, y + py + pupil * 0.5, 0.362, pupil * 0.3, pupil * 0.3, 0.01, white, 4)
        }
        function brows(inner, outer, width) {
            ;[-1, 1].forEach(function(s) { geo.branch([s * 0.04, inner, 0.35], [s * 0.25, outer, 0.27], width, brow) })
        }
        function line(x1, y1, x2, y2) { [-1, 1].forEach(function(s) { geo.branch([s * x1, y1, 0.36], [s * x2, y2, 0.37], 0.026, ink) }) }
        if (mood === 'ouch') {
            line(0.24, 0.54, 0.08, 0.46); line(0.08, 0.46, 0.24, 0.38)
            ball(geo, 0, 0.19, 0.33, 0.13, 0.14, 0.06, ink, 8)
            ball(geo, 0.03, 0.1, 0.39, 0.07, 0.1, 0.04, tongue, 6)
            return
        }
        if (mood === 'happy') {
            line(0.25, 0.42, 0.16, 0.54); line(0.16, 0.54, 0.07, 0.42)
            ball(geo, 0, 0.23, 0.33, 0.19, 0.12, 0.06, ink, 8)
            geo.box(0, 0.27, 0.38, 0.28, 0.055, 0.03, '#ffffff')
            ball(geo, 0, 0.15, 0.37, 0.1, 0.045, 0.04, tongue, 6)
            return
        }
        if (mood === 'scared') {
            eye(-0.15, 0.47, 0.155, 0, 0.01, 0.032); eye(0.15, 0.47, 0.155, 0, 0.01, 0.032)
            brows(0.72, 0.62, 0.026)
            ball(geo, 0, 0.18, 0.335, 0.15, 0.06, 0.05, ink, 8)
            ;[-0.09, -0.03, 0.03, 0.09].forEach(function(x, i) { geo.box(x, 0.165 + (i % 2) * 0.022, 0.375, 0.045, 0.045, 0.02, '#ffffff') })
            return
        }
        if (value < 8) {
            ;[-1, 1].forEach(function(s) { ball(geo, s * 0.11, 0.26, 0.335, 0.06, 0.016, 0.02, ink, 5) })
            ball(geo, 0, 0.16, 0.35, 0.03, 0.03, 0.02, ink, 5)
            return
        }
        if (kind === C.BRAWL) {
            eye(-0.13, 0.47, 0.115, 0.035, -0.015, 0.04); eye(0.13, 0.47, 0.115, -0.035, -0.015, 0.04)
            brows(0.5, 0.64, 0.034)
            ball(geo, 0, 0.21, 0.31, 0.2, 0.13, 0.07, ink, 8)
            ball(geo, 0, 0.13, 0.355, 0.1, 0.045, 0.04, tongue, 6)
            ;[-0.1, 0, 0.1].forEach(function(x) { geo.box(x, 0.265, 0.36, 0.08, 0.05, 0.03, '#ffffff') })
        } else if (kind === C.HEAL) {
            eye(-0.14, 0.42, 0.135, 0.01, 0.01, 0.07); eye(0.14, 0.42, 0.135, -0.01, 0.01, 0.07)
            brows(0.62, 0.62, 0.018)
            ball(geo, 0, 0.19, 0.325, 0.14, 0.085, 0.06, ink, 8)
            ball(geo, 0, 0.15, 0.36, 0.08, 0.04, 0.035, tongue, 6)
        } else if (kind === C.SPIT) {
            eye(-0.14, 0.45, 0.115, 0.045, 0, 0.05); eye(0.14, 0.45, 0.13, 0.05, 0.01, 0.05)
            brows(0.55, 0.53, 0.04)
            ball(geo, 0.02, 0.2, 0.36, 0.075, 0.08, 0.07, brow, 7)
            ball(geo, 0.02, 0.2, 0.42, 0.045, 0.05, 0.03, ink, 6)
        } else if (kind === C.SHIELD) {
            eye(-0.14, 0.42, 0.12, 0, -0.035, 0.05); eye(0.14, 0.42, 0.12, 0, -0.035, 0.05)
            brows(0.5, 0.52, 0.055)
            ball(geo, 0, 0.2, 0.345, 0.15, 0.03, 0.03, ink, 6)
            ;[-0.09, 0.09].forEach(function(x) { geo.frustum(x, 0.2, 0.37, 0.03, 0, 0.07, 5, '#ffffff') })
        } else {
            eye(-0.13, 0.42, 0.11, 0, 0, 0.045); eye(0.13, 0.42, 0.11, 0, 0, 0.045)
            ball(geo, 0, 0.2, 0.35, 0.05, 0.02, 0.02, ink, 5)
        }
    }

    function mushroom(side, mask, value, mood) {
        var geo = new Geometry(), bits = petriDish.bits(mask), kind = bits[0] || 0, colours = stops(side, mask)
        var young = value < 8, stem = young ? 0.42 : 0.6, dull = !mask
        var skin = dull ? mix(SKIN[side], [0.93, 0.94, 0.93], side ? 0.15 : 0.8) : SKIN[side], ink = [0.13, 0.12, 0.16], low = colours[colours.length - 1]
        var flesh = dull ? skin : mix(skin, colours[0], 0.3)
        lathe(geo, [[0.02, 0], [0.31, 0], [0.36, 0.1], [0.34, 0.3], [0.29, stem], [0.24, stem + 0.08]], function(k) {
            return mix(mix(flesh, dull ? mix(skin, [0.3, 0.32, 0.32], 0.5) : colours[0], 0.4), flesh, Math.min(1, k * 1.9))
        }, null, 22)
        var tilt = value === 2 ? 0.78 : 1
        lathe(geo, capProfile(kind).map(function(p) { return [p[0] * tilt, p[1] * (young ? 0.95 : 1) + stem] }), function(k) {
            if (k < 0.16) return mix(skin, low, 0.35)
            return ramp(colours.slice().reverse(), (k - 0.16) / 0.7)
        })
        face(geo, kind, value, ink, mix(colours[0], ink, 0.35), mood)

        // Class marks stay readable without colour.
        if (bits.indexOf(C.SHIELD) >= 0) for (var r = 0; r < 7; r++) {
            var a = r / 7 * Math.PI * 2 + 0.2, rr = kind === C.SHIELD ? 0.6 : 0.45
            ball(geo, Math.cos(a) * rr, stem + 0.1, Math.sin(a) * rr, 0.065, 0.065, 0.065, [1, 0.97, 0.86], 5)
        }
        if (bits.indexOf(C.BRAWL) >= 0) [-1, 1].forEach(function(s) {
            lathe(geo, [[0.13, 0], [0.1, 0.12], [0.045, 0.27], [0.001, 0.36]], function(k) { return mix([1, 0.95, 0.85], colours[0], (1 - k) * 0.5) },
                [s * 0.33, stem + (kind === C.SPIT ? 0.18 : 0.32), 0.05], 10)
        })
        if (bits.indexOf(C.SPIT) >= 0) {
            var top = kind === C.SPIT ? stem + 0.84 : stem + 0.46
            lathe(geo, [[0.09, 0], [0.13, 0.1], [0.15, 0.14], [0.09, 0.13], [0.01, 0.06]], function(k) { return k > 0.65 ? ink : mix(colours[0], [1, 1, 1], 0.45) }, [0, top - 0.02, 0], 16)
        }
        if (bits.indexOf(C.HEAL) >= 0) {
            var hy = stem + (kind === C.SPIT ? 0.3 : kind === C.SHIELD ? 0.24 : 0.36), hz = kind === C.SPIT ? 0.36 : kind === C.SHIELD ? 0.56 : 0.46
            ball(geo, 0, hy, hz, 0.15, 0.05, 0.05, [1, 1, 1], 6)
            ball(geo, 0, hy, hz, 0.05, 0.15, 0.06, [1, 1, 1], 6)
        }
        if (!mask && value >= 8) for (var d = 0; d < 4; d++) ball(geo, Math.cos(d * 1.9) * 0.24, stem + 0.33, Math.sin(d * 1.9) * 0.22, 0.05, 0.025, 0.05, [0.9, 0.91, 0.9], 5)
        return geo
    }

    function mother(side) {
        var geo = new Geometry(), a = side ? [0.5, 0.3, 0.78] : [0.99, 0.99, 0.98], b = side ? [0.34, 0.18, 0.58] : [0.78, 0.81, 0.83], skin = side ? [0.95, 0.91, 1] : SKIN[0], dot = side ? [1, 1, 1] : [0.16, 0.18, 0.2]
        ;[[-0.46, 0.1, 0.55], [0.46, 0.16, 0.62], [0, 0, 1.05]].forEach(function(m) {
            var s = m[2], at = [m[0], 0, m[1]]
            lathe(geo, [[0.02, 0], [0.34 * s, 0], [0.26 * s, 0.4 * s], [0.22 * s, 0.75 * s]], function(k) { return mix(mix(skin, b, 0.4), skin, k) }, at, 18)
            lathe(geo, capProfile(C.SHIELD).map(function(q) { return [q[0] * s * 1.05, q[1] * s * 1.35 + 0.68 * s] }), function(k) { return mix(b, a, Math.max(0, k * 1.2 - 0.2)) }, at)
            for (var d = 0; d < 5; d++) ball(geo, m[0] + Math.cos(d * 1.3 + 0.4) * 0.36 * s, (0.68 + 0.4) * s, m[1] + Math.sin(d * 1.3 + 0.4) * 0.36 * s, 0.08 * s, 0.05 * s, 0.08 * s, dot, 5)
        })
        ;[-1, 1].forEach(function(s) {
            ball(geo, s * 0.13, 0.44, 0.25, 0.11, 0.13, 0.08, [1, 1, 1], 7)
            ball(geo, s * 0.11, 0.43, 0.32, 0.05, 0.065, 0.03, [0.13, 0.12, 0.16], 6)
            // The rival is a doctor: round glasses.
            if (side) for (var g = 0; g < 12; g++) { var u = g / 12 * Math.PI * 2, w = (g + 1) / 12 * Math.PI * 2; geo.branch([s * 0.15 + Math.cos(u) * 0.15, 0.44 + Math.sin(u) * 0.15, 0.36], [s * 0.15 + Math.cos(w) * 0.15, 0.44 + Math.sin(w) * 0.15, 0.36], 0.024, [0.1, 0.09, 0.14]) }
        })
        return geo
    }

    function mold() {
        var geo = new Geometry(), dark = [0.2, 0.32, 0.07], edge = [0.5, 0.64, 0.26]
        ball(geo, 0, 0.12, 0, 0.62, 0.24, 0.56, function(k) { return mix(edge, dark, k) })
        for (var i = 0; i < 15; i++) {
            var a = i * 2.4, r = 0.1 + 0.45 * Math.sqrt(i / 15), h = 0.5 + ((i * 7) % 5) * 0.11 - r * 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9
            geo.branch([x * 0.7, 0.1, z * 0.7], [x * 1.15, h, z * 1.15], 0.018, '#6b7f45')
            ball(geo, x * 1.15, h, z * 1.15, 0.095, 0.095, 0.095, function(k) { return mix(dark, edge, k * 0.7) }, 6)
        }
        ;[-1, 1].forEach(function(s) { ball(geo, s * 0.15, 0.26, 0.52, 0.1, 0.06, 0.05, [0.93, 0.95, 0.9], 6); ball(geo, s * 0.14, 0.25, 0.565, 0.035, 0.045, 0.02, dark, 5) })
        return geo
    }

    function hex(radius) {
        var geo = new Geometry(), n = 6, top = [], low = [], c = [1, 1, 1]
        for (var i = 0; i < n; i++) {
            var a = (i + 0.5) * Math.PI / 3
            top.push([Math.cos(a) * radius, 0, Math.sin(a) * radius])
            low.push([Math.cos(a) * radius * 1.03, -0.22, Math.sin(a) * radius * 1.03])
        }
        for (i = 0; i < n; i++) {
            var j = (i + 1) % n
            geo.triangle([0, 0, 0], top[j], top[i], c)
            geo.quad(low[i], top[i], top[j], low[j], [0.72, 0.73, 0.73])
        }
        return geo
    }

    // A drop of nutrient broth: round belly, sharp tip.
    function drop() {
        var geo = new Geometry()
        lathe(geo, [[0.001, 0], [0.3, 0.02], [0.45, 0.14], [0.5, 0.32], [0.44, 0.52], [0.3, 0.72], [0.15, 0.92], [0.05, 1.08], [0.001, 1.16]], function(k) { return mix([0.72, 0.72, 0.72], [1.12, 1.12, 1.12], k) }, null, 22)
        ball(geo, -0.17, 0.5, 0.36, 0.08, 0.13, 0.04, [2.2, 2.2, 2.2], 6)
        return geo
    }

    // A square Petri dish with round corners: half sizes along x and z. The arena is a round one.
    function tray(hx, hz, round) {
        var glass = new Geometry(), agar = new Geometry(), n = 96, P = round ? 2 : 7
        // A point of the outline moved outwards by `out`, and its normal.
        function at(i, out, y) {
            var a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.pow(Math.abs(c), 2 / P), z = Math.sign(s) * Math.pow(Math.abs(s), 2 / P)
            var nx = Math.sign(x) * Math.pow(Math.abs(x), P - 1) / hx, nz = Math.sign(z) * Math.pow(Math.abs(z), P - 1) / hz, len = Math.hypot(nx, nz) || 1
            return { p: [x * hx + nx / len * out, y, z * hz + nz / len * out], n: [nx / len, 0, nz / len] }
        }
        function wall(geo, profile, c) {
            for (var r = 0; r < profile.length - 1; r++) {
                var a = profile[r], b = profile[r + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
                for (var i = 0; i < n; i++) [[i, a], [i, b], [i + 1, b], [i, a], [i + 1, b], [i + 1, a]].forEach(function(v) {
                    var q = at(v[0], v[1][0], v[1][1])
                    push(geo, q.p, [q.n[0] * dy / len, -dx / len, q.n[2] * dy / len], c)
                })
            }
        }
        wall(glass, [[0.02, -0.3], [0.14, -0.3], [0.16, 0.3], [0.1, 0.36], [0.03, 0.3], [0.02, -0.24]], [1, 1, 1])
        wall(agar, [[0, -0.34], [0, -0.24]], [0.85, 0.86, 0.85])
        for (var i = 0; i < n; i++) [at(i, 0, -0.24).p, at(i + 1, 0, -0.24).p, [0, -0.24, 0]].forEach(function(p) { push(agar, p, [0, 1, 0], [0.85, 0.86, 0.85]) })
        return { glass: glass, agar: agar }
    }

    function disc() {
        var geo = new Geometry()
        for (var i = 0; i < 32; i++) {
            var a = i / 32 * Math.PI * 2, b = (i + 1) / 32 * Math.PI * 2
            geo.triangle([0, 0, 0], [Math.cos(b), 0, Math.sin(b)], [Math.cos(a), 0, Math.sin(a)], [1, 1, 1])
        }
        return geo
    }
    function ring(inner, outer, n) {
        var geo = new Geometry()
        for (var i = 0; i < n; i++) {
            var a = (i + 0.5) / n * Math.PI * 2, b = (i + 1.5) / n * Math.PI * 2
            geo.quad([Math.cos(a) * inner, 0, Math.sin(a) * inner], [Math.cos(a) * outer, 0, Math.sin(a) * outer], [Math.cos(b) * outer, 0, Math.sin(b) * outer], [Math.cos(b) * inner, 0, Math.sin(b) * inner], [1, 1, 1])
        }
        return geo
    }
    // Rounded square: solid when inner is 0, a frame otherwise.
    function well(inner) {
        var geo = new Geometry(), n = 48
        function at(i, k) { var a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = k / Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(s), 6), 1 / 6); return [c * r, 0, s * r] }
        for (var i = 0; i < n; i++) geo.quad(at(i, inner), at(i + 1, inner), at(i + 1, 1), at(i, 1), [1, 1, 1])
        return geo
    }
    // Flat medical cross, readable from the camera.
    function plus() {
        var geo = new Geometry(), w = 0.36
        geo.box(0, -w, 0, w * 2, w * 2, 0.1, '#ffffff')
        ;[[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function(d) { geo.box(d[0] * 0.68, d[1] * 0.68 - w, 0, d[0] ? 0.64 : w * 2, d[0] ? w * 2 : 0.64 + w * 0.2, 0.1, '#ffffff') })
        return geo
    }
    function sphere() { var geo = new Geometry(); ball(geo, 0, 0, 0, 1, 1, 1, [1, 1, 1], 7); return geo }

    // Pigment beaker: straight glass with a lip. The liquid is a separate mesh scaled by its level.
    function beaker() {
        var glass = new Geometry(), liquid = new Geometry()
        lathe(glass, [[0.001, 0], [0.4, 0], [0.43, 0.06], [0.43, 0.95], [0.5, 1.03], [0.46, 1.02], [0.4, 0.94]], function() { return [1, 1, 1] }, null, 28)
        lathe(liquid, [[0.001, 0], [0.38, 0], [0.4, 0.05], [0.4, 0.97], [0.36, 1], [0.001, 1]], function(k) { return k > 0.75 ? [1, 1, 1] : [0.82, 0.82, 0.84] }, null, 28)
        return { glass: glass, liquid: liquid }
    }

    window.petriModels = {
        mushroom: mushroom, mother: mother, mold: mold, hex: hex, drop: drop, tray: tray, disc: disc, ring: ring,
        sphere: sphere, plus: plus, beaker: beaker, well: well, tileTint: tileTint, stops: stops, AGAR: AGAR, rgb: rgb
    }
})()
