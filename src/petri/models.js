// Procedural heroes: velvet mushrooms in separate parts (body with a face, cap, fist, foot) and the two mothers.
// Parts are separate so that a fight can knock a cap off, swing fists and stamp feet. hero.js puts them together.
;(function() {
    'use strict'
    var C = petriConfig, Clay = petriClay.Clay, mix = petriClay.mix, rgb = petriClay.rgb
    var BLUE = 1, RED = 2, PURPLE = 3, YELLOW = 4, GREEN = 5, ORANGE = 6, RAINBOW = 7, TAU = Math.PI * 2
    var SKIN = [[0.99, 0.92, 0.80], [0.23, 0.24, 0.32]]   // cream bodies are mine, charcoal ones are the rival's
    var INK = [0.10, 0.08, 0.12], WHITE = [1, 1, 1], TONGUE = [0.95, 0.38, 0.44], NECK = 0.74

    // Every species has its paint; the rainbow has all of them.
    function stops(mask) {
        if (mask === RAINBOW) return ['#a03cf0', '#2468ff', '#17b35c', '#ffc917', '#ff7a12', '#f2301f'].map(rgb)
        var c = C.kinds[mask] ? rgb(C.kinds[mask].tint) : [0.4, 0.43, 0.45]
        return [c, mix(c, WHITE, 0.4)]
    }
    // One colour for splashes and trails.
    function tint(mask) { return mask === RAINBOW ? [1, 0.45, 0.75] : stops(mask)[0] }
    function ramp(list, k) { var p = Math.max(0, Math.min(0.9999, k)) * (list.length - 1), i = Math.floor(p); return mix(list[i], list[i + 1], p - i) }
    function wobble(seed) { return function(a) { return 1 + Math.sin(a * 3 + seed) * 0.02 + Math.sin(a * 5 + seed * 2) * 0.015 } }

    // Cap profiles run from the lip to the crown.
    function crown(kind) {
        var out = [], i, t, half
        for (i = 0; i <= 14; i++) {
            t = i / 14; half = t * Math.PI / 2
            if (kind === YELLOW) out.push([0.50 * Math.pow(1 - t, 0.62) + 0.10 * t, 0.80 * t])
            else if (kind === BLUE) out.push([0.68 * Math.pow(Math.cos(half), 0.5), 0.42 * Math.sin(half)])
            else if (kind === GREEN) out.push([0.56 * Math.cos(half) + 0.08 * Math.sin(t * Math.PI), 0.56 * Math.sin(half)])
            else if (kind === PURPLE) out.push([0.68 * Math.pow(1 - t, 1.7) + 0.02, 0.98 * Math.pow(t, 0.85)])
            else out.push([0.58 * Math.pow(Math.cos(half), 0.68), 0.52 * Math.sin(half)])
        }
        out[out.length - 1][0] = 0.001
        return out
    }

    // ---------- the face ----------
    // Every class has its own temper: rage, laziness, contempt, panic, care, mystery, joy.
    function face(g, kind, value, side, skin, mood) {
        var iris = kind === RAINBOW ? [0.2, 0.65, 0.9] : mix(stops(kind)[0], side ? WHITE : INK, 0.18), brow = mix(stops(kind)[0], INK, 0.5), ink = INK
        function eye(x, y, r, look, down, size) {
            var z = 0.33
            g.of(0, 1, side ? 0.06 : 0).ball(x, y, z, r, r * 1.08, r * 0.72, WHITE, { rows: 12 })
            g.of(0, 0.9, 0.05).ball(x + look, y + down, z + r * 0.60, r * size, r * size, r * 0.22, iris, { rows: 8 })
            g.of(0, 1, 0).ball(x + look * 1.12, y + down, z + r * 0.70, r * size * 0.58, r * size * 0.58, r * 0.2, [0.02, 0.02, 0.03], { rows: 7 })
            g.of(0, 0, 0.5).ball(x + look - r * 0.22, y + down + r * 0.26, z + r * 0.90, r * 0.15, r * 0.15, r * 0.05, WHITE, { rows: 5 })
        }
        // Lids carry the expression: `shut` 0..1 is how far they come down, `tilt` lowers the inner corner.
        function lids(x, y, r, shut, tilt) { if (shut > 0) [-1, 1].forEach(function(s) { g.of(0.35, 0.15).ball(s * x, y, 0.33, r * 1.1, r * 1.18, r * 0.83, mix(skin, stops(kind)[0], 0.3), { rows: 9, to: shut, tilt: s * tilt, lean: 0.25 }) }) }
        function brows(inner, outer, width) { [-1, 1].forEach(function(s) { g.of(0.8, 0).tube([[s * 0.05, inner, 0.45], [s * 0.16, (inner + outer) / 2 + 0.02, 0.47], [s * 0.29, outer, 0.38]], function(k) { return width * (1.1 - k * 0.55) }, brow) }) }
        function mouth(y, w, h, z) { g.of(0, 0.5).ball(0, y, (z || 0.40), w, h, 0.05, [0.22, 0.03, 0.06], { rows: 9 }) }
        function teeth(y, list, h) { g.of(0, 0.9); list.forEach(function(x) { g.tooth(x, y, 0.445, 0.075, h || 0.07, 0.05, WHITE) }) }
        function tongue(y, w) { g.of(0, 0.7).ball(0.01, y, 0.425, w, 0.045, 0.05, TONGUE, { rows: 7 }) }
        function stroke(points, w) { g.of(0, 0.3).tube(points, w || 0.024, side ? [0.95, 0.95, 0.98] : ink, 6) }
        if (value >= 8 && kind === ORANGE) mood = mood || 'scared'
        if (value >= 8 && kind === RAINBOW) mood = mood || 'happy'

        if (mood === 'ouch') {
            ;[-1, 1].forEach(function(s) { stroke([[s * 0.27, 0.60, 0.40], [s * 0.10, 0.52, 0.46], [s * 0.27, 0.44, 0.42]], 0.03) })
            mouth(0.23, 0.13, 0.15); teeth(0.34, [-0.05, 0.05]); tongue(0.13, 0.09)
            g.of(0, 0.7).ball(0.05, 0.05, 0.45, 0.06, 0.1, 0.04, TONGUE, { rows: 6 })
            return
        }
        if (mood === 'happy') {
            ;[-1, 1].forEach(function(s) { stroke([[s * 0.28, 0.47, 0.40], [s * 0.22, 0.56, 0.44], [s * 0.15, 0.585, 0.46], [s * 0.09, 0.56, 0.46], [s * 0.05, 0.47, 0.47]], 0.026) })
            mouth(0.26, 0.21, 0.135); teeth(0.335, [-0.12, -0.04, 0.04, 0.12], 0.075); tongue(0.18, 0.12)
            return
        }
        if (mood === 'scared') {
            eye(-0.155, 0.52, 0.175, 0.01, 0.01, 0.34); eye(0.155, 0.52, 0.175, -0.01, 0.01, 0.34)
            brows(0.79, 0.68, 0.028)
            mouth(0.21, 0.17, 0.065); teeth(0.235, [-0.12, -0.04, 0.04, 0.12], 0.05); teeth(0.18, [-0.08, 0, 0.08], 0.045)
            return
        }
        if (mood === 'sleep') {
            // Eyes shut, a small round mouth that lets the air out.
            ;[-1, 1].forEach(function(s) { stroke([[s * 0.27, 0.53, 0.40], [s * 0.22, 0.475, 0.44], [s * 0.15, 0.455, 0.46], [s * 0.09, 0.475, 0.46], [s * 0.04, 0.53, 0.47]], 0.026) })
            mouth(0.25, 0.065, 0.07)
            return
        }
        if (mood === 'effort') {
            eye(-0.15, 0.52, 0.15, 0.04, -0.01, 0.5); eye(0.15, 0.52, 0.15, -0.04, -0.01, 0.5)
            lids(0.15, 0.52, 0.15, 0.40, 0.5); brows(0.57, 0.74, 0.042)
            mouth(0.22, 0.18, 0.085); teeth(0.255, [-0.12, -0.04, 0.04, 0.12], 0.075); teeth(0.185, [-0.12, -0.04, 0.04, 0.12], 0.06)
            return
        }
        if (value < 8) {
            // A child: one eye still sleepy, a tiny mouth with one tooth.
            eye(-0.14, 0.48, 0.13, 0.01, 0, 0.62); eye(0.14, 0.48, 0.13, -0.01, 0, 0.62)
            lids(0.14, 0.48, 0.13, 0.36, -0.12)
            mouth(0.25, 0.07, 0.05); teeth(0.28, [0.015], 0.05)
            return
        }
        if (kind === RED) {
            eye(-0.15, 0.52, 0.145, 0.045, -0.02, 0.42); eye(0.15, 0.52, 0.145, -0.045, -0.02, 0.42)
            lids(0.15, 0.52, 0.145, 0.42, 0.55); brows(0.55, 0.75, 0.05)
            mouth(0.23, 0.2, 0.12); teeth(0.315, [-0.12, -0.04, 0.04, 0.12], 0.08); teeth(0.15, [-0.09, 0.09], 0.09); tongue(0.165, 0.1)
        } else if (kind === GREEN) {
            eye(-0.15, 0.50, 0.155, 0.01, 0.01, 0.64); eye(0.15, 0.50, 0.155, -0.01, 0.01, 0.64)
            lids(0.15, 0.50, 0.155, 0.28, -0.35); brows(0.74, 0.69, 0.024)
            mouth(0.25, 0.12, 0.07); teeth(0.295, [-0.035, 0.035], 0.05); tongue(0.215, 0.07)
        } else if (kind === YELLOW) {
            eye(-0.15, 0.51, 0.13, 0.05, 0, 0.5); eye(0.15, 0.51, 0.15, 0.05, 0.01, 0.5)
            lids(0.15, 0.51, 0.145, 0.44, 0.1); brows(0.66, 0.66, 0.04)
            g.of(0.4, 0.2).ball(0, 0.26, 0.45, 0.105, 0.10, 0.10, mix(skin, stops(kind)[0], 0.45), { rows: 9 })
            g.of(0, 0.6).ball(0, 0.26, 0.535, 0.062, 0.06, 0.03, [0.22, 0.03, 0.06], { rows: 7 })
        } else if (kind === PURPLE) {
            eye(-0.15, 0.51, 0.15, 0.03, 0.02, 0.6); eye(0.15, 0.51, 0.15, -0.03, 0.02, 0.6)
            lids(0.15, 0.51, 0.15, 0.40, 0.28); brows(0.62, 0.80, 0.03)
            stroke([[-0.14, 0.27, 0.42], [-0.05, 0.225, 0.45], [0.06, 0.235, 0.45], [0.16, 0.31, 0.41]], 0.024); teeth(0.215, [0.05], 0.06)
        } else {
            eye(-0.15, 0.49, 0.145, 0, -0.03, 0.58); eye(0.15, 0.49, 0.145, 0, -0.03, 0.58)
            lids(0.15, 0.49, 0.145, 0.50, -0.1); brows(0.63, 0.64, 0.052)
            stroke([[-0.15, 0.22, 0.42], [-0.05, 0.245, 0.45], [0.05, 0.245, 0.45], [0.15, 0.22, 0.42]], 0.026); teeth(0.285, [-0.09, 0.09], 0.09)
        }
    }

    function body(side, mask, value, mood, detail) {
        var g = new Clay(detail), c = stops(mask), skin = mask === RAINBOW ? SKIN[side] : mix(SKIN[side], c[0], side ? 0.10 : 0.08), low = mix(skin, c[0], 0.4), fat = mask === BLUE ? 1.14 : 1, spots = mix(skin, c[0], 0.6)
        g.of(0.55, 0.10).lathe([[0.01, 0.02], [0.24, 0.0], [0.36, 0.04], [0.425, 0.14], [0.435, 0.25], [0.41, 0.42], [0.355, 0.58], [0.29, 0.70], [0.25, NECK + 0.04]].map(function(p) { return [p[0] * fat, p[1]] }), function(k) {
            var t = Math.min(1, k * 2.1), dusk = k > 0.8 ? 0.72 : 0.78 + 0.22 * Math.min(1, k * 3)
            return mix(low, skin, t).map(function(v) { return v * dusk })
        }, null, 36, wobble(mask))
        // A ruffled skirt under the cap.
        g.of(0.4, 0.15).lathe([[0.27, 0.70], [0.36, 0.665], [0.42, 0.635], [0.36, 0.68], [0.27, 0.73]], mix(skin, WHITE, side ? 0.12 : 0.4), null, 40, function(a, k) { return 1 + Math.sin(a * 11) * 0.05 * k })
        ;[-1, 1].forEach(function(s) { g.of(0.6, 0).ball(s * 0.29, 0.33, 0.30, 0.075, 0.05, 0.04, mix(skin, side ? [0.6, 0.3, 0.45] : [1, 0.5, 0.45], 0.45), { rows: 6 }) })
        if (value >= 32) for (var i = 0; i < 7; i++) { var a = 2.2 + i * 0.75; g.of(0.5, 0.1).ball(Math.cos(a) * 0.40 * fat, 0.16 + i % 3 * 0.13, Math.sin(a) * 0.40, 0.05, 0.05, 0.05, spots, { rows: 5 }) }
        face(g, mask, value, side, skin, mood)
        return g
    }

    function cap(mask, value, detail) {
        var g = new Clay(detail), c = stops(mask), young = value < 8, k = young ? 0.86 : 1, pale = [1, 0.96, 0.86], i, a, line = crown(mask).map(function(p) { return [p[0] * k, p[1] * (young ? 0.88 : 1)] }), wide = line[0][0]
        // Gills.
        g.of(0.05, 0.1).lathe([[0.2, 0.03], [wide * 0.6, -0.015], [wide * 0.93, -0.045], [wide * 1.0, -0.015]], function(t, b) { var s = Math.sin(b * 34) * 0.5 + 0.5; return mix(mix(pale, c[0], 0.55), pale, s * 0.75).map(function(v) { return v * (0.55 + t * 0.45) }) }, null, 136)
        g.of(1, 0.12).lathe([[wide, -0.02], [wide * 1.03, 0.02]].concat(line.slice(1)), function(t, b) {
            if (mask === RAINBOW) return ramp(c, t * 1.05)
            var edge = Math.max(0, 1 - t * 7), dusk = Math.sin(b * 23) * 0.03
            return mix(mix(mix(c[0], INK, 0.10), c[0], Math.min(1, t * 2.4)), mix(c[0], c[1], 0.75), Math.max(0, t * 1.5 - 0.6)).map(function(v) { return v * (1 - edge * 0.12) + dusk })
        }, null, 44, wobble(mask + 2))
        function wart(u, b, r, colour, m) {
            // A crumb of the old veil sitting on the cap at the share u of its height.
            var p = line[Math.round(u * 14)], n = line[Math.min(14, Math.round(u * 14) + 1)], lean = Math.atan2(p[0] - n[0], n[1] - p[1])
            g.of(m ? 0 : 0.5, m || 0.1, m === 1 ? 0.25 : 0).ball(Math.cos(b) * p[0], p[1], Math.sin(b) * p[0], r * (0.6 + 0.4 * Math.sin(lean)), r * 0.72, r * (0.6 + 0.4 * Math.sin(lean)), colour, { rows: 7 })
        }
        if (mask === BLUE) for (i = 0; i < 13; i++) wart([0.28, 0.5, 0.71][i % 3], i * 2.4 + 0.5, [0.085, 0.07, 0.10][i % 3] * k, pale)
        if (mask === RED) {
            for (i = 0; i < 6; i++) wart([0.42, 0.71][i % 2], i * 1.05 + 2.4, 0.06 * k, pale)
            ;[-1, 1].forEach(function(s) { g.of(0, 0.75).tube([[s * 0.34 * k, 0.27, 0.12], [s * 0.45 * k, 0.40, 0.14], [s * 0.47 * k, 0.55, 0.18], [s * 0.41 * k, 0.67, 0.22]], function(t) { return 0.095 * (1 - t) + 0.008 }, function(t) { return mix([0.95, 0.80, 0.62], [1, 0.97, 0.90], t) }, 12) })
        }
        if (mask === YELLOW) {
            g.of(0.6, 0.1).lathe([[0.10 * k, 0], [0.16 * k, 0.09], [0.185 * k, 0.12], [0.12 * k, 0.10], [0.01, 0.01]], function(t) { return t > 0.7 ? [0.25, 0.10, 0.02] : mix(c[0], WHITE, 0.35) }, [0, 0.74 * (young ? 0.88 : 1), 0], 24)
            for (i = 0; i < 9; i++) wart([0.14, 0.35, 0.57][i % 3], i * 2.1, 0.05 * k, mix(c[0], [0.85, 0.35, 0], 0.55))
        }
        if (mask === ORANGE) {
            g.of(0, 0.8).lathe([[0.13, 0], [0.13, 0.07], [0.10, 0.085], [0.01, 0.085]], [0.30, 0.30, 0.34], [0, 0.49 * (young ? 0.88 : 1), 0], 18)
            g.of(0.4, 0).tube([[0, 0.54, 0], [0.02, 0.70, 0], [0.10, 0.80, 0.02], [0.20, 0.82, 0.05]], 0.026, [0.62, 0.52, 0.38])
            g.of(0, 0, 1).ball(0.23, 0.83, 0.06, 0.075, 0.075, 0.075, [1, 0.72, 0.12], { rows: 7 })
            for (i = 0; i < 6; i++) wart(0.35, i * 1.05 + 0.4, 0.06 * k, [0.30, 0.14, 0.08])
        }
        if (mask === GREEN) {
            // A doctor's plaster with a cross, turned to the viewer.
            g.of(0, 0.5).ball(0, 0.26 * k, 0.485 * k, 0.17, 0.165, 0.05, [0.98, 0.98, 0.96], { rows: 8, lean: -0.45 })
            g.of(0, 0.4, 0.15).ball(0, 0.275 * k, 0.53 * k, 0.115, 0.036, 0.03, [0.93, 0.14, 0.16], { rows: 6, lean: -0.45 }).ball(0, 0.275 * k, 0.53 * k, 0.036, 0.115, 0.03, [0.93, 0.14, 0.16], { rows: 6, lean: -0.45 })
            for (i = 0; i < 6; i++) wart(0.5, i * 0.72 + 2.6, 0.075 * k, mix(c[1], WHITE, 0.4))
        }
        if (mask === PURPLE) {
            g.of(0.5, 0.3).lathe([[0.475 * k, 0.10], [0.50 * k, 0.135], [0.455 * k, 0.17]], [0.98, 0.78, 0.25], null, 36)
            for (i = 0; i < 9; i++) { a = i * 2.05 + 1.2; wart([0.29, 0.43, 0.64][i % 3], a, [0.05, 0.065, 0.045][i % 3], [1, 0.88, 0.35], 1) }
            g.of(0.8, 0).ball(0.0, 0.99 * (young ? 0.88 : 1), 0, 0.085, 0.085, 0.085, [1, 0.9, 0.5], { rows: 8 })
        }
        if (mask === RAINBOW) for (i = 0; i < 10; i++) wart([0.28, 0.57][i % 2], i * 1.9, 0.06, WHITE)
        return g
    }

    // A mitten. The ram wears boxing gloves.
    function fist(side, mask, detail) {
        var g = new Clay(detail), boxer = mask === RED, c = boxer ? [0.86, 0.06, 0.05] : mix(SKIN[side], stops(mask)[0], mask === RAINBOW ? 0 : 0.35), r = boxer ? 0.165 : 0.125
        g.of(boxer ? 0 : 0.7, boxer ? 0.85 : 0.1).ball(0, 0, 0, r, r * 0.92, r * 1.05, c, { rows: 11 }).ball(-r * 0.7, r * 0.35, r * 0.35, r * 0.36, r * 0.33, r * 0.55, c, { rows: 7 })
        if (boxer) g.of(0, 0.6).lathe([[r * 0.62, 0], [r * 0.72, r * 0.35], [r * 0.6, r * 0.42]], [0.97, 0.95, 0.9], [0, -r * 1.2, -r * 0.25], 16)
        else for (var i = 0; i < 3; i++) g.ball((i - 1) * r * 0.55, -r * 0.1, r * 0.72, r * 0.33, r * 0.42, r * 0.45, c, { rows: 6 })
        return g
    }
    function foot(side, mask, detail) { return new Clay(detail).of(0.5, 0.2).ball(0, 0.06, 0.05, 0.13, 0.075, 0.18, mix(SKIN[side], mask === RAINBOW ? [0.5, 0.4, 0.4] : stops(mask)[0], 0.5).map(function(v) { return v * 0.8 }), { rows: 9 }) }

    // ---------- the mothers ----------
    // A family of mushrooms on one root. Mine is a kind milk-white one, the rival's is an ink one with doctor's glasses.
    function mother(side) {
        var g = new Clay(), a = side ? [0.17, 0.17, 0.25] : [1, 0.98, 0.94], b = side ? [0.05, 0.05, 0.09] : [0.93, 0.80, 0.62], skin = side ? [0.50, 0.52, 0.64] : [1, 0.94, 0.84], dot = side ? [0.75, 0.80, 0.95] : [0.96, 0.60, 0.42], i, n
        for (i = 0; i < 11; i++) {
            var u = i / 11 * TAU + 0.2, w = u + (i % 2 ? 0.35 : -0.3), far = 0.95 + i % 3 * 0.18
            g.of(0.5, 0.1).tube([[Math.cos(u) * 0.3, 0.26, Math.sin(u) * 0.3], [Math.cos(u) * 0.55, 0.13, Math.sin(u) * 0.55], [Math.cos(w) * 0.8, 0.05, Math.sin(w) * 0.8], [Math.cos(w) * far, 0.0, Math.sin(w) * far]], function(k) { return 0.11 * (1 - k) + 0.018 }, function(k) { return mix(skin, b, k * 0.6) }, 9)
        }
        ;[[-0.62, 0.18, 0.42, 7], [0.64, 0.22, 0.50, 8], [-0.40, -0.52, 0.55, 9], [0.46, -0.50, 0.46, 8], [-0.78, -0.22, 0.30, 6], [0, 0, 1.16, 16]].forEach(function(m, q) {
            var s = m[2], at = [m[0], 0, m[1]]
            g.of(0.5, 0.1).lathe([[0.01, 0.02], [0.30 * s, 0], [0.40 * s, 0.12 * s], [0.36 * s, 0.5 * s], [0.25 * s, 0.86 * s]], function(k) { return mix(mix(skin, b, 0.5), skin, Math.min(1, k * 2)).map(function(v) { return v * (k > 0.8 ? 0.72 : 1) }) }, at, 30, wobble(q))
            g.of(0, 0.1).lathe([[0.2 * s, 0.86 * s], [0.62 * s, 0.74 * s], [0.70 * s, 0.78 * s]], function(k, t) { return mix(mix(b, skin, 0.4), skin, Math.sin(t * 30) * 0.5 + 0.5).map(function(v) { return v * (0.5 + k * 0.5) }) }, at, 120)
            var line = crown(BLUE).map(function(p) { return [p[0] * s * 1.05, p[1] * s * 1.45 + 0.78 * s] })
            g.of(1, 0.12).lathe(line, function(k) { return mix(b, a, Math.min(1, k * 1.7)) }, at, 44, wobble(q * 3))
            for (n = 0; n < m[3]; n++) { var h = [4, 7, 10][n % 3], t = n * 2.4 + 0.9; g.of(0.4, 0.2, side ? 0.12 : 0).ball(m[0] + Math.cos(t) * line[h][0], line[h][1], m[1] + Math.sin(t) * line[h][0], 0.10 * s, 0.075 * s, 0.10 * s, dot, { rows: 7 }) }
        })
        // The big one looks around.
        ;[-1, 1].forEach(function(s) {
            g.of(0, 1).ball(s * 0.17, 0.60, 0.37, 0.155, 0.17, 0.12, WHITE, { rows: 12 })
            g.of(0, 0.9).ball(s * 0.15, 0.585, 0.455, 0.085, 0.09, 0.05, side ? [0.55, 0.42, 0.9] : [0.35, 0.62, 0.35], { rows: 8 })
            g.of(0, 1).ball(s * 0.145, 0.585, 0.485, 0.05, 0.055, 0.035, [0.02, 0.02, 0.03], { rows: 7 })
            g.of(0, 0, 0.5).ball(s * 0.145 - 0.03, 0.625, 0.518, 0.02, 0.02, 0.01, WHITE, { rows: 5 })
            g.of(0.35, 0.1).ball(s * 0.17, 0.60, 0.37, 0.17, 0.185, 0.135, skin, { rows: 9, to: side ? 0.42 : 0.30, tilt: s * (side ? 0.4 : -0.2), lean: 0.2 })
            if (side) { var ring = []; for (i = 0; i <= 20; i++) ring.push([s * 0.19 + Math.cos(i / 20 * TAU) * 0.19, 0.59 + Math.sin(i / 20 * TAU) * 0.19, 0.51]); g.of(0, 1).tube(ring, 0.02, [1, 0.76, 0.22], 7) }
        })
        g.of(0, 0.5).ball(0, 0.31, 0.445, side ? 0.13 : 0.12, side ? 0.045 : 0.075, 0.04, [0.22, 0.03, 0.06], { rows: 8 })
        g.of(0, 0.9); (side ? [-0.08, 0, 0.08] : [-0.035, 0.035]).forEach(function(x) { g.tooth(x, 0.345, 0.48, 0.07, 0.055, 0.04, WHITE) })
        return g
    }

    window.petriModels = { body: body, cap: cap, fist: fist, foot: foot, mother: mother, stops: stops, tint: tint, mix: mix, rgb: rgb, NECK: NECK }
})()
