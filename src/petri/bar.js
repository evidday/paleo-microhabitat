// The barter table: two little dishes with samples at my thumbs, and the gear that mutations put on the fighters. Drawing only.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, H = petriHero, Clay = petriClay.Clay, TAU = Math.PI * 2, WHITE = [1, 1, 1]
    var gl = null, kit = null, items = {}, gear = {}, shy = {}, born = {}
    // The lower corners of the square around my round dish: that is where thumbs are. The thermostat stands between them.
    var PLACES = [[-2.95, 3.98], [2.95, 3.98]], BIG = 1.36

    function cone(g, at, dir, long, wide, colour) { g.tube([0, 0.5, 1].map(function(k) { return at.map(function(v, i) { return v + dir[i] * long * k }) }), function(k) { return wide * (1 - k) + 0.004 }, colour, 7) }
    function coil(turns, r, high, thick, colour) { var p = [], n = turns * 14; for (var i = 0; i <= n; i++) p.push([Math.cos(i / 14 * TAU) * r, i / n * high, Math.sin(i / 14 * TAU) * r]); return new Clay().of(0, 1).tube(p, thick, colour, 7) }
    var MAKE = {
        coat: function() { return new Clay().of(0, 0.95).lathe([[0.62, -0.12], [0.80, -0.10], [0.80, -0.03], [0.60, 0.0], [0.57, 0.22], [0.42, 0.46], [0.16, 0.58], [0.001, 0.60]], [0.60, 0.64, 0.68], null, 32).ball(0, 0.63, 0, 0.09, 0.09, 0.09, [0.85, 0.63, 0.20], { rows: 6 }) },
        spring: function() { return coil(4, 0.34, 0.95, 0.075, [0.72, 0.76, 0.80]) },
        spike: function() {
            var g = new Clay().of(0.1, 0.5).ball(0, 0.35, 0, 0.36, 0.36, 0.36, [0.45, 0.20, 0.62], { rows: 9 })
            g.of(0, 0.9)
            for (var i = 0; i < 16; i++) { var y = 1 - (i + 0.5) / 8, r = Math.sqrt(1 - y * y), a = i * 2.4, d = [Math.cos(a) * r, y, Math.sin(a) * r]; cone(g, [d[0] * 0.33, 0.35 + d[1] * 0.33, d[2] * 0.33], d, 0.34, 0.11, [0.97, 0.94, 0.84]) }
            return g
        },
        leech: function() { return new Clay().of(0.1, 0.9).lathe([[0.62, 0.02], [0.60, 0.12], [0.30, 0.30], [0.16, 0.46], [0.24, 0.62], [0.20, 0.76], [0.001, 0.80]], [0.95, 0.42, 0.52], null, 30) },
        bang: function() { return new Clay().of(0, 0.8).ball(0, 0.40, 0, 0.42, 0.42, 0.42, [0.10, 0.10, 0.12], { rows: 11 }).lathe([[0.14, 0.78], [0.14, 0.90], [0.001, 0.90]], [0.30, 0.30, 0.32], null, 16).of(0.2, 0).tube([[0, 0.88, 0], [0.05, 1.05, 0], [0.18, 1.14, 0]], 0.035, [0.80, 0.68, 0.45], 6).of(0, 0, 1).ball(0.20, 1.16, 0, 0.10, 0.10, 0.10, [1, 0.62, 0.12], { rows: 6 }) },
        heir: function() { return new Clay().of(0, 0.6).ball(0, 0.42, 0, 0.36, 0.48, 0.36, [0.97, 0.93, 0.84], { rows: 11 }).of(0.6, 0).ball(-0.16, 0.60, 0.27, 0.09, 0.08, 0.05, [0.95, 0.45, 0.30], { rows: 5 }).ball(0.17, 0.40, 0.31, 0.08, 0.08, 0.05, [0.30, 0.50, 0.95], { rows: 5 }).ball(-0.05, 0.24, 0.31, 0.07, 0.07, 0.05, [0.98, 0.78, 0.15], { rows: 5 }) },
        broom: function() { return new Clay().of(0, 0.5).tube([[0.42, 1.10, 0], [0.12, 0.56, 0]], 0.055, [0.72, 0.45, 0.22], 8).of(0.7, 0).tube([[0.13, 0.58, 0], [0.02, 0.38, 0], [-0.16, 0.02, 0]], function(k) { return 0.10 + k * 0.24 }, [0.95, 0.78, 0.30], 14).of(0, 0.4).ball(0.08, 0.50, 0, 0.13, 0.05, 0.13, [0.85, 0.20, 0.15], { rows: 5, tilt: -0.5 }) },
        dew: function() { return new Clay().of(0, 1, 0.15).lathe([[0.001, 0], [0.24, 0.03], [0.40, 0.18], [0.42, 0.34], [0.32, 0.55], [0.16, 0.78], [0.05, 0.98], [0.001, 1.04]], [1, 0.68, 0.10], null, 28) }
    }
    function init(renderer, set) {
        gl = renderer; kit = set
        Object.keys(MAKE).forEach(function(k) { items[k] = gl.mesh(MAKE[k]()) })
        items.fist = gl.mesh(M.fist(0, 2, 1))
        // A crown of thorns for the cap and a pair of springs for the feet.
        var g = new Clay(0.7).of(0, 0.9)
        for (var i = 0; i < 9; i++) { var a = i / 9 * TAU + 0.2, d = [Math.cos(a) * 0.80, 0.60, Math.sin(a) * 0.80]; cone(g, [d[0] * 0.62, M.NECK + 0.22, d[2] * 0.62], d, 0.30, 0.085, [0.97, 0.94, 0.84]) }
        gear.spike = gl.mesh(g); gear.spring = gl.mesh(coil(3, 0.11, 0.26, 0.030, [0.72, 0.76, 0.80]))
    }
    function reset() { born = {}; shy = {} }

    function sample(m, x, z, k, now, calm) {
        var y = 0.10 + (calm ? 0 : Math.sin(now / 520 + x) * 0.03), sway = calm ? 0 : Math.sin(now / 700 + z) * 0.22
        if (m.give) { H.draw({ side: 0, c: m.give.c, v: m.give.v, x: x, y: y, z: z + 0.10, scale: 0.58 * k, roll: sway * 0.4, lean: 0.62, mood: 'happy', fine: true }); return }
        if (m.strain === 'twin') { [-1, 1].forEach(function(s) { H.draw({ side: 0, c: 1, v: 2, x: x + s * 0.32, y: y, z: z + 0.10, scale: 0.42 * k, roll: s * 0.12 + sway * 0.3, lean: 0.62, bare: true, mood: 'happy', fine: true }) }); return }
        var big = { fist: 2.1, coat: 0.62, bang: 0.66, dew: 0.66 }[m.strain] || 0.64
        gl.body(items[m.strain], { pos: [x, y + (m.strain === 'fist' ? 0.36 : 0), z + 0.12], scale: big * k, yaw: m.strain === 'coat' ? 0 : sway * 2, lean: 0.72, roll: sway * 0.5, fur: 0.03 })
    }
    // Everything stands in the scene of my dish. `cells` are my mushrooms: those who can pay hop.
    function draw(g, cells, now, calm) {
        g.market.forEach(function(m, i) {
            if (!m) return
            var at = PLACES[i], x = at[0], z = at[1], t = born[m.id] || (born[m.id] = now), k = calm ? 1 : Math.min(1, (now - t) / 320), ok = petriBreed.covered(cells, m.price), full = !!petriBreed.pay(cells, m.price), no = Math.max(0, 1 - (now - (shy[m.id] || -9999)) / 400)
            k = k * (2 - k) * BIG; x += Math.sin(now / 20) * no * 0.12
            gl.mark(kit.disc, { pos: [x + 0.1, -0.35, z + 0.12], scale: 1.05 * k, mul: [0.03, 0.03, 0.04], alpha: 0.75, soft: true })
            // A sample that can be paid for glows.
            if (full) gl.mark(kit.disc, { pos: [x, -0.02, z], scale: (0.98 + (calm ? 0 : Math.sin(now / 160) * 0.06)) * k, mul: [1, 0.86, 0.25], alpha: 0.95, soft: true })
            gl.body(kit.disc, { pos: [x, 0.0, z], scale: 0.62 * k, mul: m.give ? [0.80, 0.92, 0.82] : [0.96, 0.90, 0.74], ghost: true })
            sample(m, x, z - 0.05, k, now, calm)
            gl.glass(kit.clean, { pos: [x, 0.04, z], scale: 0.345 * k, mul: [0.85, 0.94, 0.97] })
            if (m.give) gl.plate(m.give.v, x + 0.62, 0.7, z - 0.40, 0.46, 15, 0.97, 0.10)
            m.price.forEach(function(c, n) {
                var hop = ok[n] && !calm ? Math.abs(Math.sin(now / 170 + n)) * 0.12 : 0
                H.draw({ side: 0, c: c, v: C.grown, x: x + (n - (m.price.length - 1) / 2) * 0.54, y: 0.02 + hop, z: z + 1.06, scale: 0.42 * k, lean: 0.55, bare: true, fine: true, mood: ok[n] ? 'happy' : '', dim: ok[n] ? 1 : 0.42 })
            })
        })
    }
    // Which sample is under a point of the scene; the price belongs to it too.
    function find(g, p) {
        var hit = null
        g.market.forEach(function(m, i) { if (m && Math.abs(p.x - PLACES[i][0]) < 1.15 && p.z - PLACES[i][1] > -1.0 && p.z - PLACES[i][1] < 1.9) hit = m.id })
        return hit
    }

    // What my mutations look like on a fighter. q is his pose with the place and the scale.
    function dress(strains, q) {
        var o = { yaw: q.yaw, roll: q.roll, lean: q.lean }, m = petriGL.turn(o), s = q.scale
        function put(mesh, x, y, z, k) { gl.body(mesh, { pos: [q.x + (m[0] * x + m[3] * y + m[6] * z) * s, q.y + (m[1] * x + m[4] * y + m[7] * z) * s, q.z + (m[2] * x + m[5] * y + m[8] * z) * s], scale: s * k, yaw: o.yaw, roll: o.roll, lean: o.lean }) }
        if (strains.spike) put(gear.spike, 0, q.cap || 0, 0, 1 + Math.min(3, strains.spike) * 0.06)
        if (strains.spring) { put(gear.spring, -0.19, -0.24, 0.10, 1); put(gear.spring, 0.19, -0.24, 0.10, 1) }
    }
    window.petriBar = { init: init, reset: reset, draw: draw, find: find, dress: dress, refuse: function(id, now) { shy[id] = now }, place: function(g, id) { var i = -1; g.market.forEach(function(m, n) { if (m && m.id === id) i = n }); return i < 0 ? null : PLACES[i] }, PLACES: PLACES }
})()
