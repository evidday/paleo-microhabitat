// Three samples to choose from under my dish, the tray with a gift, and the gear that mutations put on the fighters. Drawing only.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, H = petriHero, Clay = petriClay.Clay, TAU = Math.PI * 2, WHITE = [1, 1, 1]
    var gl = null, kit = null, items = {}, gear = {}, shy = -9999, born = {}
    var BIG = 1.30
    // A row under the dish, where thumbs are; on a phone lying on its side a column to the right of the dish.
    function place(i, side) { return side ? [5.35, (i - 1) * 2.62 + 0.8] : [(i - 1) * 2.60, 4.98] }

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
        var arrow = new Clay().of(0, 0.5).tube([[-0.20, 0, 0], [0.04, 0, 0]], 0.055, WHITE, 8)
        cone(arrow, [0.02, 0, 0], [1, 0, 0], 0.26, 0.15, WHITE)
        items.arrow = gl.mesh(arrow)
        // A crown of thorns for the cap and a pair of springs for the feet.
        var g = new Clay(0.7).of(0, 0.9)
        for (var i = 0; i < 9; i++) { var a = i / 9 * TAU + 0.2, d = [Math.cos(a) * 0.80, 0.60, Math.sin(a) * 0.80]; cone(g, [d[0] * 0.62, M.NECK + 0.22, d[2] * 0.62], d, 0.30, 0.085, [0.97, 0.94, 0.84]) }
        gear.spike = gl.mesh(g); gear.spring = gl.mesh(coil(3, 0.11, 0.26, 0.030, [0.72, 0.76, 0.80]))
    }
    function reset() { born = {}; shy = -9999; up = 0; last = 0 }

    // ---------- the tray with a gift ----------
    // A gift comes once a round and is not one more mushroom to pick, so it does not look like one: a tray slides in next to my dish.
    // Two mutations lie close together, the exchange lies apart on a card of its own colour. The same colour marks those in the dish who would leave.
    var TEAL = [0.02, 0.62, 0.60], CREAM = [1, 0.95, 0.84], MINT = [0.70, 0.93, 0.89], plan = null, meshes = {}, up = 0, last = 0
    function shape(kind, w, d) { var key = kind + w.toFixed(1) + 'x' + d.toFixed(1); return meshes[key] || (meshes[key] = gl.mesh(petriLab[kind](w, d))) }
    // The tray is w by h pixels on the screen, `px` is one unit and `flat` how much the slope of the camera flattens it.
    // In a row a card has its picture above the words, in a column to the left of them.
    function fit(w, h, px, flat, side) {
        var pad = 0.18, close = 0.14, apart = 0.36, W = w / px, D = h / px / flat, head = Math.max(0.50, 25 / px / flat), one = ((side ? D - head : W - pad) - pad - close - apart) / 3
        // Three narrow lines of words or two wide ones.
        var words = one * px < 150 ? 70 : 50, tall = side ? one : D - head - pad - words / px / flat, s = Math.min(1.35, tall / 1.75, (side ? 2.3 : one) / 2.45)
        plan = { w: W, d: D, scale: s, cards: [0, 1, 2].map(function(i) {
            var from = i * (one + close) + (i > 1 ? apart - close : 0), c = side ? { x: 0, z: -D / 2 + head + from + one / 2, w: W - pad * 2, d: one } : { x: -W / 2 + pad + from + one / 2, z: (head - pad) / 2, w: one, d: D - head - pad }
            c.px = side ? c.x - c.w / 2 + 1.28 * s : c.x
            c.pz = (side ? c.z : c.z - c.d / 2 + tall / 2) + 0.20 * s
            // The same card in pixels from the middle of the tray, and how much of it belongs to the picture.
            c.box = { x: c.x * px, y: (c.z - c.d / 2) * px * flat, w: c.w * px, h: c.d * px * flat, cover: side ? 2.56 * s * px : tall * px * flat }
            return c
        }) }
    }
    // Who pays for the exchange: cells of my dish in the order of the price, or nobody.
    function payers(pl) { return pl.gifts && petriBreed.pay(pl.cells, pl.gifts[2].price) || [] }
    // One jump for the same mushroom in the dish and on the card.
    function hop(n, now) { return Math.abs(Math.sin(now / 190 + n * 0.8)) * 0.16 }
    function swap(pl, m, x, z, s, now, calm) {
        var cells = payers(pl), ok = petriBreed.covered(pl.cells, m.price), n = m.price.length
        m.price.forEach(function(colour, i) {
            var who = cells.length ? pl.cells[cells[i]] : { c: colour, v: C.grown }, there = !!cells.length || ok[i], at = x + (n > 2 && i < 2 ? i ? -0.40 : -0.90 : -0.65) * s, az = z + (i === n - 1 ? 0.40 : -0.42) * s
            H.draw({ side: 0, c: who.c, v: who.v, x: at, y: 0.06 + (calm || !cells.length ? 0 : hop(i, now)), z: az, scale: 0.38 * s, lean: 0.75, bare: true, fine: true, mood: there ? 'happy' : '', dim: there ? 1 : 0.38 })
            if (cells.length) gl.plate(who.v, at, 0.10, az + 0.20 * s, 0.24, 11, 0.97, 0.10)
        })
        gl.body(items.arrow, { pos: [x - 0.10 * s, 0.14, z + (n > 2 ? 0.22 : -0.05) * s], scale: s, mul: cells.length ? TEAL : [0.55, 0.60, 0.60], ghost: true })
        H.draw({ side: 0, c: m.give.c, v: m.give.v, x: x + 0.60 * s, y: 0.06, z: z - 0.05 * s, scale: 0.66 * s, roll: calm ? 0 : Math.sin(now / 700) * 0.08, lean: 0.78, mood: 'happy', fine: true, dim: cells.length ? 1 : 0.55 })
        gl.plate(m.give.v, x + 0.60 * s, 0.10, z + 0.36 * s, 0.36, 13, 0.97, 0.10)
    }
    // It slides in when my dish has come back and everybody is home (`still`). Returns how much of the way is done.
    function open(pl, now, calm, still) {
        var dt = Math.min(100, now - last)
        last = now
        up = calm ? Number(!!pl.gifts && still) : Math.max(0, Math.min(1, up + (pl.gifts && still ? dt / 340 : -dt / 240)))
        return up
    }
    // Drawn in a scene of its own, the middle of the tray is its zero.
    function tray(pl, now, calm) {
        var no = calm ? 0 : Math.max(0, 1 - (now - shy) / 420), dx = Math.sin(now / 20) * no * 0.10
        gl.mark(kit.disc, { pos: [0.1, -0.45, 0.3], scale: 1, stretch: [plan.w * 0.64, 1, plan.d * 0.72], mul: [0.02, 0.02, 0.03], alpha: 0.8 * up, soft: true })
        gl.body(shape('tray', plan.w, plan.d), { pos: [dx, 0, 0], mul: [0.96, 0.98, 0.99], ghost: true })
        plan.cards.forEach(function(c, i) {
            var m = pl.gifts && pl.gifts[i]
            gl.body(shape('card', c.w, c.d), { pos: [c.x + dx, 0, c.z], mul: i > 1 ? MINT : CREAM, ghost: true })
            if (m && m.give) swap(pl, m, c.px + dx, c.pz, plan.scale, now, calm)
            else if (m) gift(m, c.px + dx, c.pz, plan.scale * 1.25, now, calm)
        })
    }

    function gift(m, x, z, k, now, calm) {
        var y = 0.10 + (calm ? 0 : Math.sin(now / 520 + x) * 0.03), sway = calm ? 0 : Math.sin(now / 700 + z) * 0.22
        if (m.strain === 'twin') { [-1, 1].forEach(function(s) { H.draw({ side: 0, c: 1, v: 2, x: x + s * 0.32, y: y, z: z + 0.10, scale: 0.42 * k, roll: s * 0.12 + sway * 0.3, lean: 0.62, bare: true, mood: 'happy', fine: true }) }); return }
        var big = { fist: 2.1, coat: 0.62, bang: 0.66, dew: 0.66 }[m.strain] || 0.64
        gl.body(items[m.strain], { pos: [x, y + (m.strain === 'fist' ? 0.36 : 0), z + 0.12], scale: big * k, yaw: m.strain === 'coat' ? 0 : sway * 2, lean: 0.72, roll: sway * 0.5, fur: 0.03 })
    }
    // Spores of an offer: one or two of a kind, in the cold still inside a lump of ice.
    function spore(m, n, icy, x, z, k, now, calm) {
        for (var i = 0; i < n; i++) {
            var off = n > 1 ? (i ? 0.36 : -0.36) : 0, hop = calm || icy ? 0 : Math.abs(Math.sin(now / 260 + x + i * 1.3)) * 0.09
            H.draw({ side: 0, c: m.c, v: m.v, x: x + off, y: 0.06 + hop, z: z + 0.18 - i * 0.12, scale: H.size(m.v) * (n > 1 ? 0.60 : 0.74) * k, lean: 0.58, roll: calm ? 0 : Math.sin(now / 480 + x + i) * 0.07, mood: icy ? '' : 'happy', fine: true })
            gl.plate(m.v, x + off, 0.12, z + 0.80, 0.42, 14, 0.97, 0.10)
        }
        if (icy) gl.glass(kit.ball, { pos: [x, 0.45, z], scale: 0.80 * k, stretch: [1, 1.05, 1], mul: [0.6, 0.85, 1], frost: 0.7 })
    }
    // Everything stands in the scene of my dish.
    function draw(pl, now, calm, side) {
        if (pl.gifts) return
        var list = pl.offer && pl.offer.list || [], icy = pl.offer && pl.offer.wait > 0, no = Math.max(0, 1 - (now - shy) / 420)
        list.forEach(function(m, i) {
            var at = place(i, side), key = pl.offer.id + ':' + i, t = born[key] || (born[key] = now + i * 70), k = calm ? 1 : Math.max(0.001, Math.min(1, (now - t) / 320)), x = at[0] + Math.sin(now / 20) * no * 0.12, z = at[1]
            k = k * (2 - k) * BIG
            gl.mark(kit.disc, { pos: [x + 0.1, -0.35, z + 0.12], scale: 1.0 * k, mul: [0.03, 0.03, 0.04], alpha: 0.75, soft: true })
            if (!icy) gl.mark(kit.disc, { pos: [x, -0.02, z], scale: (0.92 + (calm ? 0 : Math.sin(now / 160 + i) * 0.05)) * k, mul: [1, 0.86, 0.25], alpha: 0.9, soft: true })
            gl.body(kit.disc, { pos: [x, 0.0, z], scale: 0.62 * k, mul: icy ? [0.80, 0.91, 1] : [1, 0.98, 0.94], ghost: true })
            gl.glass(kit.clean, { pos: [x, 0.04, z], scale: 0.345 * k, mul: [0.85, 0.94, 0.97] })
            spore(m, pl.offer.count, icy, x, z - 0.05, k, now, calm)
        })
    }

    // What my mutations look like on a fighter. q is his pose with the place and the scale.
    function dress(strains, q) {
        var o = { yaw: q.yaw, roll: q.roll, lean: q.lean }, m = petriGL.turn(o), s = q.scale
        function put(mesh, x, y, z, k) { gl.body(mesh, { pos: [q.x + (m[0] * x + m[3] * y + m[6] * z) * s, q.y + (m[1] * x + m[4] * y + m[7] * z) * s, q.z + (m[2] * x + m[5] * y + m[8] * z) * s], scale: s * k, yaw: o.yaw, roll: o.roll, lean: o.lean }) }
        if (strains.spike) put(gear.spike, 0, q.cap || 0, 0, 1 + Math.min(3, strains.spike) * 0.06)
        if (strains.spring) { put(gear.spring, -0.19, -0.24, 0.10, 1); put(gear.spring, 0.19, -0.24, 0.10, 1) }
    }
    window.petriBar = { init: init, reset: reset, draw: draw, dress: dress, place: place, fit: fit, open: open, tray: tray, payers: payers, hop: hop, TEAL: TEAL, plan: function() { return plan }, up: function() { return up }, refuse: function(now) { shy = now } }
})()
