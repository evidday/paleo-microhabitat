// Everything made of glass and steel: Petri dishes, beakers, bottles, a stack of clean dishes. Geometry and set dressing only.
;(function() {
    'use strict'
    var Clay = petriClay.Clay, mix = petriClay.mix, WHITE = [1, 1, 1], kit = null

    // A round dish of radius 1, walls as high as `high`. Thickness is kept in table units by the caller's stretch.
    function dish(r, high) { return new Clay().of(0, 1).lathe([[r + 0.02, -0.30], [r + 0.20, -0.30], [r + 0.235, -0.22], [r + 0.235, high - 0.05], [r + 0.19, high], [r + 0.09, high + 0.01], [r + 0.035, high - 0.05], [r + 0.02, -0.10]], WHITE, null, 128) }
    function lid(r, high) { return new Clay().of(0, 1).lathe([[0.01, high + 0.02], [r * 0.6, high + 0.02], [r, high], [r + 0.05, high - 0.06], [r + 0.05, 0]], WHITE, null, 72) }
    // Straight glass with a lip; the liquid inside is a separate shape scaled by its level.
    function beaker() { return new Clay().of(0, 1).lathe([[0.001, 0], [0.40, 0], [0.44, 0.05], [0.44, 0.98], [0.50, 1.06], [0.47, 1.065], [0.405, 0.98], [0.40, 0.07], [0.001, 0.05]], WHITE, null, 48) }
    function shot() { return new Clay().of(0, 1).lathe([[0.001, 0], [0.62, 0], [0.64, 0.05], [0.30, 0.16], [0.26, 0.34], [0.60, 0.80], [0.74, 1.35], [0.71, 1.36], [0.56, 0.83], [0.10, 0.42]], WHITE, null, 48) }
    function bottle() { return new Clay().of(0, 1).lathe([[0.001, 0], [0.62, 0], [0.68, 0.08], [0.68, 1.25], [0.52, 1.55], [0.30, 1.72], [0.28, 2.02], [0.37, 2.06], [0.37, 2.18], [0.30, 2.2], [0.24, 2.05]], WHITE, null, 48) }
    function liquid() { return new Clay().of(0, 0.9, 0.10).lathe([[0.001, 0.05], [0.375, 0.06], [0.395, 0.1], [0.395, 0.95], [0.37, 0.97], [0.001, 0.96]], function(k) { return k > 0.7 ? WHITE : [0.80, 0.80, 0.82] }, null, 40) }
    function wine() { return new Clay().of(0, 0.9, 0.10).lathe([[0.001, 0.43], [0.12, 0.45], [0.42, 0.78], [0.55, 1.05], [0.53, 1.06], [0.001, 1.06]], function(k) { return k > 0.7 ? WHITE : [0.78, 0.78, 0.80] }, null, 40) }
    // An inoculation loop: a steel wire with a blue handle, as on every microbiologist's table.
    function loop() {
        var g = new Clay(), ring = []
        g.of(0, 0.7).tube([[0, 0.16, 0], [0, 0.17, 1.2], [0, 0.18, 2.6]], function(k) { return 0.15 + Math.sin(k * 3.1) * 0.05 }, [0.05, 0.36, 0.82], 12)
        g.of(0, 1).tube([[0, 0.16, -0.1], [0, 0.16, -2.6]], 0.045, [0.72, 0.74, 0.76], 8)
        for (var i = 0; i <= 16; i++) ring.push([Math.sin(i / 16 * 6.283) * 0.2, 0.16, -2.8 + Math.cos(i / 16 * 6.283) * 0.2])
        return g.tube(ring, 0.03, [0.72, 0.74, 0.76], 6)
    }

    // A rounded slab lying on the table: `steps` go from its edge to the middle as [how far inside, height, normal outwards, normal up].
    function slab(w, d, r, steps, colour, gloss) {
        var g = new Clay().of(0, gloss || 0.5), n = 48
        return g.net(steps.length, n, function(i, j) {
            var a = (j + 0.5) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = steps[Math.min(i, steps.length - 1)], k = i < steps.length ? 1 : 0
            g.push([((c > 0 ? 1 : -1) * (w / 2 - r) + c * (r - p[0])) * k, p[1], ((s > 0 ? 1 : -1) * (d / 2 - r) + s * (r - p[0])) * k], [c * p[2], p[3], s * p[2]], colour)
        })
    }
    function tray(w, d) { return slab(w, d, 0.42, [[0, -0.45, 1, 0], [0, 0.02, 1, 0], [0.03, 0.07, 0.5, 0.86], [0.08, 0.07, -0.5, 0.86], [0.12, 0.0, -0.6, 0.8], [0.16, -0.02, 0, 1]], WHITE, 0.8) }
    function card(w, d) { return slab(w, d, 0.26, [[0, -0.05, 1, 0], [0, 0.02, 0.8, 0.6], [0.03, 0.05, 0, 1]], WHITE, 0.3) }

    function init(gl, field, mine) {
        function m(g) { return gl.mesh(g) }
        kit = { gl: gl, field: field, mine: mine, fieldDish: m(dish(field, 1.15)), myDish: m(dish(mine, 0.85)), clean: m(dish(1.75, 0.42)), lid: m(lid(1.95, 0.42)), beaker: m(beaker()), shot: m(shot()), bottle: m(bottle()), liquid: m(liquid()), wine: m(wine()), loop: m(loop()), disc: m(new Clay().ring(0, 1, 48, WHITE)), ball: m(new Clay().of(0.2, 0.7).ball(0, 0, 0, 1, 1, 1, WHITE, { rows: 9 })), puff: m(new Clay().of(1, 0).ball(0, 0, 0, 1, 1, 1, WHITE, { rows: 9 })), drop: m(new Clay().of(0, 1, 0.12).ball(0, 0, 0, 1, 1, 1, WHITE, { rows: 9 })), glow: m(new Clay().of(0, 0, 1).ball(0, 0, 0, 1, 1, 1, WHITE, { rows: 7 })), tooth: m(new Clay().of(0, 0.9).ball(0, 0, 0, 0.7, 1, 0.45, [1, 0.99, 0.94], { rows: 6 })), hoop: m(new Clay().ring(0.86, 1, 56, WHITE)), thin: m(new Clay().ring(0.95, 1, 64, WHITE)), star: m(star()) }
        return kit
    }
    function star() {
        var g = new Clay().of(0, 0.5, 0.7), c = [1, 0.82, 0.18], i, a, b
        for (i = 0; i < 10; i++) { a = i / 10 * 6.283; b = (i + 1) / 10 * 6.283; [[0, 0, 0.3], [Math.sin(a) * (i % 2 ? 0.45 : 1), Math.cos(a) * (i % 2 ? 0.45 : 1), 0], [Math.sin(b) * (i % 2 ? 1 : 0.45), Math.cos(b) * (i % 2 ? 1 : 0.45), 0]].forEach(function(p) { g.index.push(g.data.length / 12); g.push(p, [Math.sin((a + b) / 2) * 0.6, Math.cos((a + b) / 2) * 0.6, 0.6], c) }) }
        return g
    }

    // Glassware around the big dish. Colours are the three paints of the game.
    var RED = [0.88, 0.06, 0.05], GOLD = [0.98, 0.72, 0.04], BLUE = [0.05, 0.24, 0.92]
    function full(shape, inner, x, z, s, colour, level, y) {
        if (y === undefined) y = -0.56
        kit.gl.body(inner, { pos: [x, y, z], scale: s, stretch: [1, level || 1, 1], mul: colour })
        kit.gl.glass(shape, { pos: [x, y, z], scale: s, mul: mix(colour, WHITE, 0.6) })
    }
    function props() {
        var gl = kit.gl, y = -0.56
        full(kit.shot, kit.wine, -15.2, -8.4, 1.7, RED); full(kit.shot, kit.wine, -12.3, -10.9, 1.7, GOLD); full(kit.shot, kit.wine, -8.9, -13.0, 1.7, BLUE)
        full(kit.bottle, kit.liquid, 9.4, -12.6, 1.55, [0.55, 0.68, 0.74], 1.05); full(kit.bottle, kit.liquid, 12.4, -10.8, 1.55, [0.55, 0.68, 0.74], 1.2); full(kit.bottle, kit.liquid, 15.2, -8.6, 1.55, [0.55, 0.68, 0.74], 0.9)
        for (var i = 0; i < 4; i++) { gl.glass(kit.clean, { pos: [15.6, y + 0.3 + i * 0.62, 3.2], mul: [0.85, 0.93, 0.96] }) }
        gl.glass(kit.lid, { pos: [13.6, y + 0.02, 8.6], roll: 0.0, mul: [0.85, 0.93, 0.96] })
        full(kit.beaker, kit.liquid, -17.5, -4.6, 2.5, [0.40, 0.10, 0.62], 0.62)
        gl.body(kit.loop, { pos: [-13.4, y, 0.5], scale: 1.2, yaw: -0.42 })
    }

    window.petriLab = { init: init, props: props, full: full, tray: tray, card: card }
})()
