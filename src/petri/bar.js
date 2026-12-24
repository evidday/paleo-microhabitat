// The shop: five big samples by chance with their price in drops, or three flasks to choose a gift from. Also the gear that mutations
// put on the fighters. Drawing only.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, M = petriModels, H = petriHero, Clay = petriClay.Clay, TAU = Math.PI * 2, WHITE = [1, 1, 1]
    // Nutrient drops: the only money of the game.
    var DROP = [1, 0.22, 0.52]
    var gl = null, kit = null, items = {}, gear = {}, shy = { t: -9999, i: -1 }, born = {}
    var BIG = 1.28, GAP = 2.05, ROW = 3.30
    // Two rows of three; the sixth place is for the button of new ones. Gifts stand in one row.
    function place(i, gift) { return gift ? [(i - 1) * GAP, 0] : i < 3 ? [(i - 1) * GAP, -ROW / 2] : [(i - 4) * GAP, ROW / 2] }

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
        dew: function() { return new Clay().of(0, 1, 0.15).lathe([[0.001, 0], [0.24, 0.03], [0.40, 0.18], [0.42, 0.34], [0.32, 0.55], [0.16, 0.78], [0.05, 0.98], [0.001, 1.04]], [0.70, 0.92, 1], null, 28) }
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
    function reset() { born = {}; shy = { t: -9999, i: -1 } }

    // The thing a flask gives. `k` is its scale.
    function item(strain, x, y, z, k, now, calm, dim) {
        var sway = calm ? 0 : Math.sin(now / 700 + z) * 0.22
        if (strain === 'twin') { [-1, 1].forEach(function(s) { H.draw({ side: 0, c: 1, v: 2, x: x + s * 0.32 * k, y: y, z: z + 0.10, scale: 0.42 * k, roll: s * 0.12 + sway * 0.3, lean: 0.62, bare: true, mood: 'happy', fine: true, dim: dim }) }); return }
        gl.body(items[strain], { pos: [x, y + (strain === 'fist' ? 0.36 : 0), z + 0.12], scale: ({ fist: 2.1, coat: 0.62, bang: 0.66, dew: 0.66 }[strain] || 0.64) * k, yaw: strain === 'coat' ? 0 : sway * 2, lean: 0.72, roll: sway * 0.5, fur: 0.03, dim: dim })
    }
    // One little dish with something to take. `ok` is whether I can afford it, `lit` the colour of the light under it.
    function stand(x, z, k, ok, lit, calm, now) {
        gl.mark(kit.disc, { pos: [x + 0.1, -0.35, z + 0.12], scale: k, mul: [0.03, 0.03, 0.04], alpha: 0.75, soft: true })
        if (lit) gl.mark(kit.disc, { pos: [x, -0.02, z], scale: (0.92 + (calm ? 0 : Math.sin(now / 200) * 0.04)) * k, mul: lit, alpha: 0.95, soft: true })
        gl.body(kit.disc, { pos: [x, 0.0, z], scale: 0.62 * k, mul: [1, 0.98, 0.94], ghost: true, dim: ok ? 1 : 0.8 })
        gl.glass(kit.clean, { pos: [x, 0.04, z], scale: 0.345 * k, mul: [0.85, 0.94, 0.97] })
    }
    function grow(key, now, wait, calm) { var t = born[key] || (born[key] = now + wait), k = calm ? 1 : Math.max(0.001, Math.min(1, (now - t) / 300)); return k * (2 - k) * BIG }
    // What I cannot afford is dim; a sold place is an empty little dish.
    function draw(pl, now, calm) {
        if (pl.step === 'gift') {
            pl.gifts.forEach(function(name, i) { var at = place(i, true), k = grow('gift' + name + i, now, i * 120, calm); stand(at[0], at[1], k, true, [1, 0.90, 0.45], calm, now); item(name, at[0], 0.12 + (calm ? 0 : Math.sin(now / 520 + i * 2) * 0.05), at[1] - 0.05, 1.05 * k, now, calm) })
            return
        }
        pl.shelf.forEach(function(m, i) {
            var at = place(i), k = grow(m ? m.id : 'none' + i, now, i * 60, calm), no = shy.i === i ? Math.max(0, 1 - (now - shy.t) / 420) : 0, x = at[0] + Math.sin(now / 20) * no * 0.12, z = at[1], ok = m && !R.no(pl, m), twin = ok && pl.cells.some(function(w) { return petriDish.alike(w, m) }), asleep, wide
            stand(x, z, m ? k : k * 0.92, ok, ok ? twin ? M.tint(m.c) : [1, 0.94, 0.70] : null, calm, now)
            if (!m) return
            asleep = !R.fights(m)
            H.draw({ side: 0, c: m.c, v: m.v, x: x, y: 0.06 + (calm || !ok ? 0 : Math.abs(Math.sin(now / 420 + i)) * 0.05), z: z + 0.10, scale: Math.min(1.25, H.size(m.v)) * 0.80 * k, lean: 0.50, roll: calm ? 0 : Math.sin(now / 480 + i) * 0.07, mood: asleep ? 'sleep' : ok ? 'happy' : '', fine: true, dim: ok ? 1 : 0.42 })
            if (asleep && ok) H.bubble(x + 0.08, 0.50 * k, z + 0.55 * k, k * 0.8, now, calm)
            // The price is the number itself: so many drops.
            wide = m.v > 9 ? 0.40 : 0.31
            petriBowl.number(m.v, m.c, x + 0.13, 0.12, z + 0.66 * k, 0.46, 16)
            gl.body(kit.drop, { pos: [x + 0.13 - wide, 0.30, z + 0.66 * k], scale: 0.17 * (1 + no * 0.8), stretch: [0.9, 1.1, 0.9], mul: DROP, ghost: true, over: true })
        })
    }

    // What my mutations look like on a fighter. q is his pose with the place and the scale.
    function dress(strains, q) {
        var o = { yaw: q.yaw, roll: q.roll, lean: q.lean }, m = petriGL.turn(o), s = q.scale
        function put(mesh, x, y, z, k) { gl.body(mesh, { pos: [q.x + (m[0] * x + m[3] * y + m[6] * z) * s, q.y + (m[1] * x + m[4] * y + m[7] * z) * s, q.z + (m[2] * x + m[5] * y + m[8] * z) * s], scale: s * k, yaw: o.yaw, roll: o.roll, lean: o.lean }) }
        if (strains.spike) put(gear.spike, 0, q.cap || 0, 0, 1 + Math.min(3, strains.spike) * 0.06)
        if (strains.spring) { put(gear.spring, -0.19, -0.24, 0.10, 1); put(gear.spring, 0.19, -0.24, 0.10, 1) }
    }
    // Gloves grow with every mutation, springs lift their owner.
    function gloves(strains, q) {
        if (strains.fist && q.left && q.right) { var k = 1 + 0.35 * Math.min(3, strains.fist); q.left = q.left.slice(); q.right = q.right.slice(); q.left[3] *= k; q.right[3] *= k }
        if (strains.spring) q.y += 0.20 * q.scale
    }
    window.petriBar = { init: init, reset: reset, draw: draw, item: item, dress: dress, gloves: gloves, place: place, DROP: DROP, GAP: GAP, ROW: ROW, refuse: function(i, now) { shy = { t: now, i: i } } }
})()
