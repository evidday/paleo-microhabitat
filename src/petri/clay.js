// Clay for procedural figures: turned shapes, balls, tubes, boxes. Every vertex carries place, normal, colour and material.
;(function() {
    'use strict'
    var TAU = Math.PI * 2

    function mix(a, b, k) { return a.map(function(v, i) { return v + (b[i] - v) * k }) }
    function rgb(hex) { return [1, 3, 5].map(function(i) { return parseInt(hex.slice(i, i + 2), 16) / 255 }) }
    function unit(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

    // detail 1 is for close-ups, less for figures that are small on screen.
    function Clay(detail) { this.data = []; this.index = []; this.fur = []; this.m = [0, 0, 0]; this.detail = detail || 1 }
    // Material of everything that follows: fuzz (velvet), gloss (wet), glow (light from inside).
    Clay.prototype.of = function(fuzz, gloss, glow) { this.m = [fuzz || 0, gloss || 0, glow || 0]; return this }
    Clay.prototype.push = function(p, n, c) { this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], this.m[0], this.m[1], this.m[2]) }
    // A net of rows and columns; v(i, j) pushes one vertex. Velvet triangles are kept apart, only they get hair.
    Clay.prototype.net = function(rows, cols, v) {
        var from = this.data.length / 12, w = cols + 1, list = this.m[0] >= 0.5 ? this.fur : this.index
        for (var i = 0; i <= rows; i++) for (var j = 0; j <= cols; j++) v.call(this, i, j)
        for (i = 0; i < rows; i++) for (j = 0; j < cols; j++) { var a = from + i * w + j, b = a + w; list.push(a, b, b + 1, a, b + 1, a + 1) }
        return this
    }
    Clay.prototype.parts = function(n, least) { return Math.max(least, Math.round(n * this.detail)) }

    // Surface of revolution. profile = [[radius, y], ...] from the bottom up; colour is a value or fn(0..1 along the profile, angle).
    // wave(angle, 0..1) stretches the radius, so caps are never perfect circles.
    Clay.prototype.lathe = function(profile, colour, at, parts, wave) {
        var n = this.parts(parts || 32, 9), last = profile.length - 1, me = this
        at = at || [0, 0, 0]
        var normals = profile.map(function(p, i) {
            var a = profile[Math.max(0, i - 1)], b = profile[Math.min(last, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
            return [dy / l, -dx / l]
        })
        function v(i, j) {
            var a = j / n * TAU, c = Math.cos(a), s = Math.sin(a), k = wave ? wave(a, i / last) : 1, p = profile[i], m = normals[i]
            me.push([at[0] + p[0] * c * k, at[1] + p[1], at[2] + p[0] * s * k], [m[0] * c, m[1], m[0] * s], typeof colour === 'function' ? colour(i / last, a) : colour)
        }
        return this.net(last, n, v)
    }
    // An egg. o: { rows, to (how much of it from the top, 0..1), tilt (roll of the axis), lean (axis towards the viewer) }.
    Clay.prototype.ball = function(x, y, z, rx, ry, rz, colour, o) {
        o = o || {}
        var rows = this.parts(o.rows || 10, 4), cols = rows * 2, to = o.to || 1, ct = Math.cos(o.tilt || 0), st = Math.sin(o.tilt || 0), cl = Math.cos(o.lean || 0), sl = Math.sin(o.lean || 0), me = this
        function spin(d) { var a = [d[0] * ct - d[1] * st, d[0] * st + d[1] * ct, d[2]]; return [a[0], a[1] * cl - a[2] * sl, a[1] * sl + a[2] * cl] }
        function v(i, j) {
            var a = i / rows * Math.PI * to, b = j / cols * TAU, d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], p = spin([d[0] * rx, d[1] * ry, d[2] * rz])
            me.push([x + p[0], y + p[1], z + p[2]], unit(spin([d[0] / rx, d[1] / ry, d[2] / rz])), typeof colour === 'function' ? colour(1 - i / rows, b) : colour)
        }
        return this.net(rows, cols, v)
    }
    // A soft tube through points; radius is a number or fn(0..1).
    Clay.prototype.tube = function(points, radius, colour, parts) {
        var n = this.parts(parts || 8, 4), last = points.length - 1, me = this
        function ring(i) {
            var a = points[Math.max(0, i - 1)], b = points[Math.min(last, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
            var u = unit([t[1] * side[2] - t[2] * side[1], t[2] * side[0] - t[0] * side[2], t[0] * side[1] - t[1] * side[0]]), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
            return { p: points[i], u: u, w: w, r: typeof radius === 'function' ? radius(i / last) : radius }
        }
        var rings = points.map(function(p, i) { return ring(i) })
        function v(i, j) {
            var g = rings[i], a = j / n * TAU, c = Math.cos(a), s = Math.sin(a), d = [0, 1, 2].map(function(k) { return g.u[k] * c + g.w[k] * s })
            me.push(g.p.map(function(q, k) { return q + d[k] * g.r }), d, typeof colour === 'function' ? colour(i / last) : colour)
        }
        return this.net(last, n, v)
    }
    // A pillow-like box, good for teeth.
    Clay.prototype.tooth = function(x, y, z, w, h, d, colour) { return this.ball(x, y, z, w / 2, h / 2, d / 2, colour, { rows: 5 }) }
    // A flat ring on the table; inner 0 makes a disc.
    Clay.prototype.ring = function(inner, outer, parts, colour, height) {
        var me = this
        function v(r, j) { var a = j / parts * TAU; me.push([Math.cos(a) * r, height || 0, Math.sin(a) * r], [0, 1, 0], colour) }
        return this.net(1, parts, function(i, j) { v(i ? outer : inner, j) })
    }

    window.petriClay = { Clay: Clay, mix: mix, rgb: rgb }
})()
