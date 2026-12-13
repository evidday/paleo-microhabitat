// Draws the laboratory. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, N = C.dishSize, HEX = 1.15, CELL = 1.36, ROW = 1.72, DISH_R = 4.35, FIELD_R = 7.35, LEAN = 0.5
    var SQ3 = Math.sqrt(3), INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, cache = {}, kit = {}, now = 0, before = 0
    var tiles = {}, units = {}, dishes = [{}, {}], ghosts = [], fx = [], seen = 0, seenStart = null
    var layout = null, select = null, targets = [], shake = -9999, cue = null, carry = null, pulse = {}, signs = [], pools = {}, tick = 0, waiting = null
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    var SIZE = { 2: 0.78, 4: 0.88, 8: 0.98, 16: 1.04, 32: 1.1, 64: 1.16, 128: 1.22, 256: 1.28 }

    function size(v) { var k = 2; while (k * 2 <= v && k < 256) k *= 2; return SIZE[k] }
    function rank(v) { return v < 4 ? 2 : v < 8 ? 4 : v < 32 ? 8 : v < 64 ? 32 : 64 }
    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }

    // ---------- layout ----------
    function arrange() {
        var rect = canvas.getBoundingClientRect(), w = rect.width || 1, h = rect.height || 1, wide = w / h > 1.12
        var top = 14, bottom = 14, sin = Math.sin(gl.camera.pitch), box
        if (wide) {
            layout = { wide: true, mine: { x: -9.1, z: -1.5, k: 0.86 }, field: { x: 2.2, z: 0 }, other: { x: 10, z: -5.9, k: 0.28 }, flasks: { x: -9.1, z: 4.75, k: 0.95, gap: 1.8 } }
            box = { w: 24.9, h: FIELD_R * 2 * sin + 1, cx: -0.85, cz: -0.1 }
        } else {
            layout = { wide: false, mine: { x: 0, z: 14, k: 1.42 }, field: { x: 0, z: 0 }, other: { x: 6.1, z: -7.3, k: 0.34 }, flasks: { x: -1.7, z: 22.8, k: 1.5, gap: 2.95 } }
            box = { w: 15.8, h: 32 * sin, cx: 0, cz: 7.8 }
        }
        var px = Math.min(w / box.w, (h - top - bottom) / box.h)
        gl.camera.zoom = w / px / 2
        gl.camera.target = [box.cx, 0, box.cz + ((bottom - top) / 2) / px / sin]
    }
    function hexAt(q, r) {
        var x = SQ3 * (q + r / 2) * HEX, z = 1.5 * r * HEX, s = viewer ? -1 : 1
        return layout.wide ? { x: layout.field.x + x * s, z: layout.field.z + z * s } : { x: layout.field.x + z * s, z: layout.field.z - x * s }
    }
    function group(p) { return p === viewer ? layout.mine : layout.other }
    function cellAt(p, col, row) {
        var g = group(p)
        return { x: g.x + (col - (N - 1) / 2) * CELL * g.k, z: g.z + (row - (N - 1) / 2) * ROW * g.k + 0.12 * g.k }
    }

    function flaskAt(i) { var f = layout.flasks; return { x: f.x + (i - 1.5) * f.gap, z: f.z, k: f.k } }

    // ---------- liquid ----------
    // The solver works in field coordinates of the first player; meshes rotate it into view.
    function fieldUv(q, r) { return [SQ3 * (q + r / 2) * HEX / FIELD_R * 0.5 + 0.5, 1.5 * r * HEX / FIELD_R * 0.5 + 0.5] }
    function cellUv(col, row) { return [(col - (N - 1) / 2) * CELL / DISH_R * 0.5 + 0.5, ((row - (N - 1) / 2) * ROW + 0.12) / DISH_R * 0.5 + 0.5] }
    function feedField() {
        var spots = game.tiles.map(function(t) { var c = M.tileTint(t.owner, t.tint); return { uv: fieldUv(t.q, t.r), t: t, a: c[0], b: c[1] } })
        pools.field.sim.target(function(x, y) {
            var best = null, bd = 9
            spots.forEach(function(s) { var d = (s.uv[0] - x) * (s.uv[0] - x) + (s.uv[1] - y) * (s.uv[1] - y); if (d < bd) { bd = d; best = s } })
            var far = Math.sqrt(bd) * 2 * FIELD_R / HEX
            if (far > 1.02 || best.t.owner < 0) return [0.9, 0.9, 0.9, 0, 0.022]
            var k = Math.min(1, far), c = best.a
            return [c[0] + (best.b[0] - c[0]) * k, c[1] + (best.b[1] - c[1]) * k, c[2] + (best.b[2] - c[2]) * k, 1, 0.045 * (1.15 - far * 0.7)]
        })
    }
    function feedDish(p) {
        var drops = []
        game.players[p].cells.forEach(function(t, i) { if (t && t.c) drops.push({ uv: cellUv(i % N, Math.floor(i / N)), c: M.stops(p, t.c)[0], r: 0.1 + Math.log2(t.v) * 0.011 }) })
        pools['dish' + p].sim.target(function(x, y) {
            var out = [0.9, 0.9, 0.9, 0, 0.005]
            drops.forEach(function(d) { var far = Math.hypot(d.uv[0] - x, d.uv[1] - y); if (far < d.r) out = [d.c[0], d.c[1], d.c[2], 0.95, 0.05] })
            return out
        })
    }
    function spill(zone, at, colour, amount, radius, burst) {
        var field = zone === 'hex', uv = field ? fieldUv(at[0], at[1]) : cellUv(at[0], at[1])
        pools[field ? 'field' : zone].sim.splat(uv[0], uv[1], colour, amount, radius, reduced ? 0 : burst)
    }
    function flow() {
        // Field and dishes take turns, so phones solve only one of them per frame.
        var turn = tick++ % 2 ? ['field'] : ['dish0', 'dish1']
        turn.forEach(function(key) { pools[key].sim.step(reduced); gl.upload(pools[key].tex, pools[key].sim.n, pools[key].sim.pixels) })
    }

    // ---------- meshes ----------
    function figure(side, mask, value, mood) {
        var key = side + ':' + mask + ':' + rank(value) + ':' + (mood || '')
        return cache[key] || (cache[key] = gl.mesh(M.mushroom(side, mask, rank(value), mood)))
    }
    function build() {
        var big = M.dish(FIELD_R), small = M.dish(DISH_R), cup = M.beaker()
        ;[['field', 112], ['dish0', 64], ['dish1', 64]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() } })
        kit = {
            hexLine: gl.mesh(M.ring(0.972, 1, 6)), cup: gl.mesh(cup.glass), ink: gl.mesh(cup.liquid), well: gl.mesh(M.well(0)), frame: gl.mesh(M.well(0.93)), disc: gl.mesh(M.disc()), ball: gl.mesh(M.sphere()), plus: gl.mesh(M.plus()), ring: gl.mesh(M.ring(0.8, 1, 40)), hexRing: gl.mesh(M.ring(0.86, 1, 6)),
            fieldGlass: gl.mesh(big.glass), fieldAgar: gl.mesh(big.agar), dishGlass: gl.mesh(small.glass), dishAgar: gl.mesh(small.agar),
            mother0: gl.mesh(M.mother(0)), mother1: gl.mesh(M.mother(1)), mold: gl.mesh(M.mold()),
            sugar: gl.mesh(M.nutrient('sugar')), water: gl.mesh(M.nutrient('water')), yeast: gl.mesh(M.nutrient('yeast'))
        }
    }

    // ---------- effects ----------
    function burst(zone, at, colour, count, power) {
        if (reduced) count = Math.min(3, count)
        for (var i = 0; i < count; i++) {
            var a = noise(seen + i * 3.1) * 6.28, v = (0.5 + noise(i * 7 + seen)) * power
            fx.push({ kind: 'dot', zone: zone, at: at, t: now, life: 520 + noise(i) * 350, vx: Math.cos(a) * v, vz: Math.sin(a) * v, up: 1.2 + noise(i * 5) * 1.4, colour: colour, size: 0.07 + noise(i * 9) * 0.08 })
        }
    }
    function say(zone, at, text, colour, delay) { fx.push({ kind: 'text', zone: zone, at: at, t: now + (delay || 0), life: 1150, text: text, colour: colour || INK }) }
    function tint(owner, mask) { return owner === 2 ? [0.12, 0.12, 0.14] : M.stops(owner, mask)[0] }

    var queue = []
    function later(ms, fn) { queue.push({ t: now + ms, fn: fn }) }

    // The path of a gift: a bead flies to the dish rim, a drop to the flasks, strength to every mushroom.
    var FLIGHT = 1000, owed = [null, null]
    function landing(p, what) {
        var home = group(p), fl = flaskAt(1.5)
        if (what === 'sugar') return { x: home.x, z: home.z - DISH_R * home.k }
        return p === viewer ? { x: fl.x, z: fl.z } : home
    }
    function reward(tile, p, what, amount, delay) {
        var from = game.tiles[tile], at = [from.q, from.r]
        pulse[tile] = now + delay
        fx.push({ kind: 'text', zone: 'hex', at: at, t: now + delay, life: 1300, text: petriRules.gainText(what, amount), colour: INK })
        if (p === viewer && !delay) petriSound.play('coin', amount)
        if (what !== 'yeast') { fx.push({ kind: 'gift', from: at, end: landing(p, what), to: p, what: what, t: now + 200 + delay, life: FLIGHT - 200 }); return }
        game.tiles.forEach(function(t) {
            if (t.unit && t.unit.owner === p && t.id !== tile) fx.push({ kind: 'gift', from: at, end: hexAt(t.q, t.r), to: p, what: what, t: now + 200 + delay, life: FLIGHT - 200 })
        })
    }

    function play(e) {
        var t = e.tile !== undefined ? game.tiles[e.tile] : null
        if (e.kind === 'slide') {
            var map = dishes[e.owner]
            e.moves.forEach(function(m) {
                var a = cellUv(m.from % N, Math.floor(m.from / N)), b = cellUv(m.to % N, Math.floor(m.to / N))
                if (!reduced) pools['dish' + e.owner].sim.push((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) * 3.2, (b[1] - a[1]) * 3.2, 0.08)
                if (m.eaten && map[m.id]) ghosts.push({ dish: e.owner, s: map[m.id], col: m.to % N, row: Math.floor(m.to / N), t: now, life: 130 })
                if (m.eaten) delete map[m.id]
            })
            e.merges.forEach(function(m) {
                var s = map[m.id]
                if (s) { s.pop = now + 90; s.flash = now + 90 }
                burst('dish' + e.owner, [m.cell % N, Math.floor(m.cell / N)], m.c ? M.stops(e.owner, m.c)[0] : [0.7, 0.72, 0.71], m.hybrid ? 26 : m.v >= 16 ? 10 : 5, m.hybrid ? 2.6 : 1.3)
                if (m.c) spill('dish' + e.owner, [m.cell % N, Math.floor(m.cell / N)], M.stops(e.owner, m.c)[0], 0.9, m.hybrid ? 0.13 : 0.07, m.hybrid ? 2.2 : 0.8)
                if (m.hybrid) say('dish' + e.owner, [m.cell % N, Math.floor(m.cell / N)], petriDish.name(m.c), INK, 80)
            })
        }
        if (e.kind === 'blocked' || e.kind === 'slide' && e.blocked.length) (e.pairs || e.blocked).slice(0, 2).forEach(function(pair) {
            if (e.owner !== viewer || fx.some(function(f) { return f.lock })) return
            var a = pair[0], b = pair[1]
            say('dish' + e.owner, [(a % N + b % N) / 2, (Math.floor(a / N) + Math.floor(b / N)) / 2], 'разные цвета: с ' + C.hybridAt, '#8b1e2d')
            fx[fx.length - 1].lock = true
        })
        if (e.kind === 'paint') {
            var s = dishes[e.owner][e.tile]
            if (s) { s.was = e.was; s.wet = now + 330; s.pop = s.flash = now + 330 }
            var spot = [e.cell % N, Math.floor(e.cell / N)]
            fx.push({ kind: 'pour', zone: 'dish' + e.owner, at: spot, t: now, life: 720, colour: M.stops(e.owner, e.color)[0] })
            later(330, function() { spill('dish' + e.owner, spot, M.stops(e.owner, e.color)[0], 1, 0.1, 1.9) })
        }
        if (e.kind === 'bin') burst('dish' + e.owner, [e.cell % N, Math.floor(e.cell / N)], [0.55, 0.57, 0.56], 9, 1.4)
        if (e.kind === 'move' && !reduced) {
            var m0 = game.tiles[e.from], m1 = game.tiles[e.to], ua = fieldUv(m0.q, m0.r), ub = fieldUv(m1.q, m1.r)
            pools.field.sim.push((ua[0] + ub[0]) / 2, (ua[1] + ub[1]) / 2, (ub[0] - ua[0]) * 14, (ub[1] - ua[1]) * 14, 0.07)
            if (e.fresh) spill('hex', [m1.q, m1.r], M.tileTint(m1.owner, m1.tint)[0], 0.9, 0.06, 1.6)
        }
        if (e.kind === 'income') {
            // Every turn each own hex visibly sends its gift home.
            owed[e.owner] = { n: e.sugar, t: now + 100 }
            later(100, function() { e.from.forEach(function(x, i) { reward(x.tile, e.owner, x.kind, x.amount, i * 45) }) })
        }
        if (e.kind === 'grab') {
            owed[e.owner] = { n: e.what === 'sugar' ? e.amount : 0, t: now + 150 }
            later(150, function() { reward(e.tile, e.owner, e.what, e.amount, 0) })
        }
        if (e.kind === 'plant') spill('hex', [t.q, t.r], M.tileTint(t.owner, t.tint)[0], 1, 0.07, 1.6)
        if (e.kind === 'death') spill('hex', [t.q, t.r], tint(e.owner, e.mask), 1, 0.11, 3)
        if (e.kind === 'mold') spill('hex', [t.q, t.r], [0.06, 0.06, 0.08], 1, 0.09, 2.6)
        if (e.kind === 'plant') burst('hex', [t.q, t.r], tint(e.owner, t.unit ? t.unit.mask : 0), 14, 1.8)
        if (e.kind === 'attack') {
            var u = units[e.unit], to = game.tiles[e.to]
            if (u) u.lunge = { q: to.q, r: to.r, t: now }
            burst('hex', [to.q, to.r], tint(e.target, e.tmask), 10, 2)
            shake = now
        }
        if (e.kind === 'death') burst('hex', [t.q, t.r], tint(e.owner, e.mask), 22, 2.4)
        if (e.kind === 'hurt') say('hex', [t.q, t.r], '−' + e.amount, '#8b1e2d')
        if (e.kind === 'heal') {
            var doc = game.tiles[e.from]
            fx.push({ kind: 'cure', from: [doc.q, doc.r], to: [t.q, t.r], t: now + 250, life: 750 })
            fx.push({ kind: 'text', zone: 'hex', at: [t.q, t.r], t: now + 950, life: 1300, text: '+' + e.amount, colour: '#0b7a3c', big: true })
        }
        if (e.kind === 'mold') burst('hex', [t.q, t.r], [0.1, 0.1, 0.12], 16, 1.7)
        if (e.kind === 'wave') shake = now
    }

    // ---------- state to sprites ----------
    function sync(g, who) {
        if (petriArena.busy()) { waiting = { g: g, who: who }; return }
        game = g
        viewer = who
        if (!g.players) return
        if (seenStart !== g.players || g.eventId < seen) {
            if (g.eventId < seen || seenStart === null) { tiles = {}; units = {}; dishes = [{}, {}]; ghosts = []; fx = []; seen = 0; owed = [null, null]; queue = [] }
            seenStart = g.players
        }
        for (var n = 0; n < g.events.length; n++) {
            var e = g.events[n]
            if (e.id <= seen) continue
            seen = e.id
            if (e.kind === 'battle') { petriArena.begin(e.list, e.force, now + petriArena.FADE); waiting = { g: g, who: who }; return }
            play(e)
        }
        g.players.forEach(function(p, i) {
            var alive = {}
            p.cells.forEach(function(t, c) {
                if (!t) return
                alive[t.id] = true
                var s = dishes[i][t.id] || (dishes[i][t.id] = { col: c % N, row: Math.floor(c / N), born: now + 110 })
                s.tc = c % N; s.tr = Math.floor(c / N); s.v = t.v; s.c = t.c; s.cell = c
            })
            Object.keys(dishes[i]).forEach(function(id) { if (!alive[id]) delete dishes[i][id] })
        })
        feedField()
        feedDish(0)
        feedDish(1)
        var present = {}
        g.tiles.forEach(function(t) {
            var key = t.owner + ':' + t.tint, v = tiles[t.id]
            if (!v) { var c0 = M.tileTint(t.owner, t.tint); v = tiles[t.id] = { key: key, from: c0, to: c0, t: -9999 } }
            if (v.key !== key) { v.from = v.to; v.to = M.tileTint(t.owner, t.tint); v.key = key; v.t = now }
            if (!t.unit) return
            present[t.unit.id] = true
            var u = units[t.unit.id] || (units[t.unit.id] = { q: t.q, r: t.r, born: now })
            if (u.mass !== undefined && u.mass !== t.unit.mass) u.pop = now
            u.tq = t.q; u.tr = t.r; u.u = t.unit; u.mass = t.unit.mass; u.tile = t.id
        })
        Object.keys(units).forEach(function(id) {
            if (present[id]) return
            ghosts.push({ unit: units[id], t: now, life: units[id].lunge && now - units[id].lunge.t < 50 ? 300 : 200 })
            delete units[id]
        })
    }

    // ---------- drawing ----------
    function zoneAt(f, at) {
        at = at || f.at
        if (f.zone === 'point') return { x: at.x, z: at.z, k: 1 }
        if (f.zone === 'hex' || !f.zone) { var h = hexAt(at[0], at[1]); h.k = 1; return h }
        var p = f.zone === 'dish1' ? 1 : 0, c = cellAt(p, at[0], at[1])
        c.k = group(p).k
        return c
    }
    // Pairs that fuse if the dish is pushed right now: the golden bridges.
    function pairs(p) {
        var cells = game.players[p].cells, out = []
        for (var i = 0; i < N * N; i++) [1, N].forEach(function(step) {
            if (!cells[i] || step === 1 && i % N === N - 1) return
            for (var j = i + step; j < N * N && (step === N || Math.floor(j / N) === Math.floor(i / N)); j += step) {
                if (!cells[j]) continue
                if (petriDish.canMerge(cells[i], cells[j])) out.push([i, j])
                break
            }
        })
        return out
    }
    function drawDish(p) {
        var g = group(p), pos = [g.x, 0, g.z], active = game.active === p && game.phase === 'play', own = p === viewer
        gl.draw(kit.disc, { pos: [g.x + 0.2, -0.36 * g.k, g.z + 0.35], scale: (DISH_R + 0.9) * g.k, mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.4 })
        gl.draw(kit.dishAgar, { pos: pos, scale: g.k })
        gl.draw(kit.disc, { pos: [g.x, -0.23 * g.k, g.z], scale: 1, stretch: [DISH_R * g.k, 1, DISH_R * g.k], mode: 5, tex: pools['dish' + p].tex, radius: 1 })
        for (var c = 0; c < N * N; c++) {
            var at = cellAt(p, c % N, Math.floor(c / N)), shape = [0.63 * g.k, 1, 0.8 * g.k], hot = own && select && select.zone === 'dish' && select.cell === c
            gl.draw(kit.well, { pos: [at.x, -0.222 * g.k, at.z], stretch: shape, mode: 4, mul: [0.8, 0.83, 0.84], alpha: hot ? 0.1 : 0.42 })
            gl.draw(kit.frame, { pos: [at.x, -0.215 * g.k, at.z], stretch: shape, mode: 4, mul: hot ? [0.13, 0.15, 0.17] : [0.5, 0.55, 0.57], alpha: hot ? 1 : 0.6 })
        }
        if (own && active && canAct() && game.players[p].moves) pairs(p).forEach(function(pair) {
            var a = cellAt(p, pair[0] % N, Math.floor(pair[0] / N)), b = cellAt(p, pair[1] % N, Math.floor(pair[1] / N)), along = a.z === b.z
            var glow = reduced ? 0.9 : 0.65 + Math.sin(now / 280) * 0.3
            gl.draw(kit.well, { pos: [(a.x + b.x) / 2, -0.205 * g.k, (a.z + b.z) / 2 + 0.12 * g.k], stretch: along ? [(b.x - a.x) / 2, 1, 0.13 * g.k] : [0.13 * g.k, 1, (b.z - a.z) / 2], mode: 4, mul: [1, 0.72, 0.08], alpha: glow })
        })
        // Moves left are beads of broth along the rim. They vanish one by one.
        var left = active ? game.players[p].moves : 0
        // Beads that are still in the air are not on the rim yet.
        if (owed[p] && now < owed[p].t + FLIGHT) left = Math.max(0, left - owed[p].n)
        for (var i = 0; i < left; i++) {
            var an = -Math.PI / 2 + (i - (left - 1) / 2) * 0.15
            gl.draw(kit.ball, { pos: [g.x + Math.cos(an) * (DISH_R + 0.09) * g.k, 0.4 * g.k, g.z + Math.sin(an) * (DISH_R + 0.09) * g.k], scale: 0.18 * g.k, mul: [1, 0.74, 0.16] })
        }
    }
    // Pigment flasks stand on the bench; the level is what is left, the little mushroom is what it makes.
    function drawFlasks() {
        var pl = game.players[viewer], level = pl.paint / C.maxPaint
        C.classes.forEach(function(c, i) {
            var f = flaskAt(i), colour = M.rgb(C.palette[viewer][c]), on = select && select.zone === 'flask' && select.color === c
            if (carry && carry.zone === 'flask' && carry.color === c) return
            var lift = on ? 0.3 + (reduced ? 0 : Math.sin(now / 220) * 0.05) : 0
            gl.draw(kit.disc, { pos: [f.x + 0.12, -0.35, f.z + 0.14], scale: 0.8 * f.k, mode: 2, mul: [0.07, 0.09, 0.1], alpha: 0.6 })
            if (level) gl.draw(kit.ink, { pos: [f.x, -0.32 + lift, f.z], scale: f.k, stretch: [1, 0.12 + level * 0.78, 1], mul: colour })
            gl.draw(figure(viewer, c, 8), { pos: [f.x + 0.5 * f.k, -0.34 + lift, f.z + 0.42 * f.k], scale: 0.58 * f.k, lean: LEAN, sat: level ? 1 : 0.1 })
        })
        C.classes.forEach(function(c, i) {
            if (carry && carry.zone === 'flask' && carry.color === c) return
            var f = flaskAt(i), on = select && select.zone === 'flask' && select.color === c
            gl.draw(kit.cup, { pos: [f.x, -0.34 + (on ? 0.3 : 0), f.z], scale: f.k, mode: 3, mul: [0.8, 0.87, 0.9], alpha: 0.8 })
        })
    }
    // Whatever the player has picked up hangs under the pointer.
    function drawCarry() {
        if (!carry) return
        var at = gl.ground(carry.x, carry.y, 1), g = layout.mine
        if (carry.zone === 'flask') {
            var cup = { pos: [at.x, 1, at.z], scale: layout.flasks.k, roll: 0.5 }
            gl.draw(kit.ink, Object.assign({ stretch: [1, 0.12 + game.players[viewer].paint / C.maxPaint * 0.78, 1], mul: M.rgb(C.palette[viewer][carry.color]) }, cup))
            gl.draw(kit.cup, Object.assign({ mode: 3, mul: [0.75, 0.84, 0.88], alpha: 0.9 }, cup))
            return
        }
        gl.draw(kit.disc, { pos: [at.x, 0.06, at.z + 0.2], scale: 0.8, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.45 })
        gl.draw(figure(viewer, carry.mask, carry.value), { pos: [at.x, 0.75, at.z + 0.35], scale: size(carry.value) * Math.max(1, g.k) * 1.1, lean: LEAN, roll: reduced ? 0 : Math.sin(now / 130) * 0.08 })
    }
    function dishSprite(p, s, k) {
        if (carry && carry.zone === 'dish' && p === viewer && carry.cell === s.cell) return
        var g = group(p), at = cellAt(p, s.col, s.row), born = s.born ? back((now - s.born) / 220) : 1, scale = size(s.v) * 0.95 * g.k * k * Math.max(0, born)
        if (scale <= 0.01) return
        var pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 260) : 0, flash = s.flash && now > s.flash ? Math.max(0, 1 - (now - s.flash) / 200) * 0.55 : 0
        var chosen = p === viewer && select && select.zone === 'dish' && select.cell === s.cell
        var hop = chosen && !reduced ? Math.abs(Math.sin(now / 210)) * 0.16 : 0
        var brushable = p === viewer && select && select.zone === 'flask' && !petriRules.paintReason(game, p, s.cell)
        if (brushable && !reduced) hop = Math.abs(Math.sin(now / 240 + s.cell)) * 0.12
        gl.draw(kit.disc, { pos: [at.x + 0.06, -0.21 * g.k, at.z + 0.08], scale: scale * 0.78, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.5 })
        var mask = s.wet && now < s.wet ? s.was : s.c
        var o = { pos: [at.x, -0.2 * g.k + hop, at.z], scale: scale * (1 + pop * 0.22), lean: LEAN, flash: flash, stretch: [1 + pop * 0.1, 0.84 - pop * 0.1, 1 + pop * 0.1] }
        gl.draw(figure(p, mask, s.v), o)
    }
    function unitSprite(s, k) {
        if (carry && carry.zone === 'field' && carry.tile === s.tile) k *= 0.6
        var u = s.u, q = s.q, r = s.r, lunge = s.lunge ? (now - s.lunge.t) / 300 : 1
        if (lunge < 1) { var d = Math.sin(lunge * Math.PI) * 0.6; q += (s.lunge.q - q) * d; r += (s.lunge.r - r) * d }
        var at = hexAt(q, r), born = back((now - s.born) / 320), pop = s.pop ? Math.max(0, 1 - (now - s.pop) / 260) : 0, scale
        var ready = game.active === viewer && u.owner === viewer && !u.acted && !u.core && game.phase === 'play' && canAct()
        var chosen = select && select.zone === 'field' && select.tile === s.tile
        var hop = reduced ? 0 : chosen ? Math.abs(Math.sin(now / 200)) * 0.2 : ready ? Math.max(0, Math.sin(now / 330 + u.id)) * 0.07 : 0
        var moving = Math.abs(s.tq - s.q) + Math.abs(s.tr - s.r) > 0.05
        if (moving && !reduced) hop += Math.abs(Math.sin(now / 70)) * 0.14
        if (u.owner === 2) scale = (0.85 + Math.min(0.6, u.mass / 90)) * (1 + (reduced ? 0 : Math.sin(now / 420 + u.id) * 0.025))
        else scale = u.core ? 0.98 : size(u.mass) * 1.06
        scale *= k * born * (1 + pop * 0.16)
        if (scale <= 0.01) return
        gl.draw(kit.disc, { pos: [at.x + 0.08, 0.02, at.z + 0.1], scale: scale * (u.core ? 1.1 : 0.82), mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.55 })
        if (ready) gl.draw(kit.ring, { pos: [at.x, 0.03, at.z], scale: 0.74 + (reduced ? 0 : Math.sin(now / 260) * 0.02), mode: 4, mul: [1, 1, 1], alpha: 0.95 })
        gl.draw(u.owner === 2 ? kit.mold : u.core ? kit['mother' + u.owner] : figure(u.owner, u.mask, Math.max(8, u.mass)), {
            pos: [at.x, 0.02 + hop, at.z], scale: scale, lean: u.owner === 2 ? 0.2 : LEAN, flash: pop * 0.4
        })
        s.sx = at.x; s.sz = at.z
    }
    var canAct = function() { return true }

    var MOLD = { heart: [0.03, 0.03, 0.04], skin: [0.13, 0.14, 0.15], fuzz: [0.46, 0.47, 0.46] }
    function mix3(a, b, k) { return a.map(function(v, i) { return v + (b[i] - v) * k }) }
    function colony(x, y, z, scale, spread, seed, look, alpha) {
        gl.draw(kit.disc, { pos: [x, y, z], scale: scale, mode: 6, from: [look.fuzz, look.fuzz], to: [look.heart, look.skin], spread: spread, seed: seed, radius: 1, veins: 0, alpha: alpha })
    }

    function drawField() {
        var at = layout.field, yaw = layout.wide ? 0 : Math.PI / 6, i
        var turn = (layout.wide ? 0 : Math.PI / 2) + (viewer ? Math.PI : 0)
        gl.draw(kit.disc, { pos: [at.x + 0.4, -0.5, at.z + 0.6], scale: FIELD_R + 1.1, mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.42 })
        gl.draw(kit.fieldAgar, { pos: [at.x, -0.05, at.z] })
        gl.draw(kit.disc, { pos: [at.x, -0.03, at.z], stretch: [FIELD_R, 1, FIELD_R], yaw: turn, mode: 5, tex: pools.field.tex, radius: 1 })
        // Contamination is visible before it is born: black bloom gathers along the glass.
        var dirt = Math.min(1, game.contamination / 100), blobs = 40
        for (i = 0; i < blobs; i++) {
            var grow = Math.max(0, Math.min(1, dirt * 1.3 - noise(i * 3) * 1.3)), a = i / blobs * 6.283 + noise(i) * 0.5, deep = FIELD_R * (0.97 - noise(i * 11) * 0.1)
            if (grow > 0.02) colony(at.x + Math.cos(a) * deep, -0.02 + i * 0.0006, at.z + Math.sin(a) * deep, 0.1 + grow * (0.2 + noise(i * 7) * 0.4), 1, noise(i + 5), MOLD, 0.92)
        }
        game.tiles.forEach(function(t) {
            var v = tiles[t.id], p = hexAt(t.q, t.r), spread = reduced ? 1 : Math.min(1, (now - v.t) / 900)
            gl.draw(kit.hexLine, { pos: [p.x, 0.005, p.z], yaw: yaw, scale: HEX, mode: 4, mul: t.owner < 0 ? [0.72, 0.76, 0.77] : [1, 1, 1], alpha: t.owner < 0 ? 0.9 : 0.7 })
            var glow = pulse[t.id] && now >= pulse[t.id] ? 1 - (now - pulse[t.id]) / 1300 : 0
            if (glow > 0) gl.draw(kit.hexRing, { pos: [p.x, 0.04, p.z], yaw: yaw, scale: HEX * (1 + (1 - glow) * 0.15), mode: 4, mul: [1, 0.7, 0.05], alpha: glow })
            // Wool grows only where somebody stands; the rest of the colony stays a clean stain.
            if (t.owner === 2 || t.owner >= 0 && t.unit) {
                var look = t.owner === 2 ? MOLD : { heart: mix3(v.to[0], [0.13, 0.13, 0.16], 0.42), skin: mix3(v.to[0], [0.75, 0.76, 0.74], 0.3), fuzz: mix3(v.to[1], [1, 1, 1], 0.8) }
                colony(p.x, 0.012, p.z, HEX * 0.9, 0.25 + ease(spread) * 0.75, noise(t.id * 3 + 2), look, t.owner === 2 ? 1 : 0.94)
            }
            if (kit[t.kind] && (t.kind === 'sugar' || t.kind === 'water' || t.kind === 'yeast')) {
                var small = t.unit ? 0.62 : 1, off = t.unit ? 0.66 : 0
                gl.draw(kit[t.kind], { pos: [p.x - off, 0.01, p.z + (t.unit ? -0.5 : 0.22)], scale: small * 1.1, lean: 0.25, sat: t.owner === 2 ? 0 : t.owner < 0 ? 0.6 : 1, mul: t.owner === 2 ? [0.35, 0.35, 0.37] : [1, 1, 1] })
            }
        })
        targets.forEach(function(m) {
            var t = game.tiles[m.tile], p = hexAt(t.q, t.r), bad = m.kind === 'attack'
            gl.draw(kit.hexRing, { pos: [p.x, 0.05, p.z], yaw: yaw, scale: HEX * (0.95 + (reduced ? 0 : Math.sin(now / 200) * 0.02)), mode: 4, mul: bad ? [0.76, 0.1, 0.2] : [1, 1, 1], alpha: 1 })
            if (!bad && !t.unit && !m.text) gl.draw(kit.disc, { pos: [p.x, 0.045, p.z], scale: 0.24, mode: 4, mul: [1, 1, 1], alpha: 0.95 })
        })
    }

    function drawFx() {
        fx = fx.filter(function(f) { return now < f.t + f.life })
        fx.forEach(function(f) {
            var k = (now - f.t) / f.life, p
            if (k < 0 || f.kind === 'text') return
            if (f.kind === 'dot') {
                p = zoneAt(f)
                gl.draw(kit.ball, { pos: [p.x + f.vx * k * p.k, (0.35 + f.up * k * (1 - k) * 2.4) * p.k, p.z + f.vz * k * p.k], scale: f.size * (1 - k) * p.k * 1.4, mul: f.colour })
            } else if (f.kind === 'gift') {
                var h0 = hexAt(f.from[0], f.from[1]), q0 = ease(k), spot = [h0.x + (f.end.x - h0.x) * q0, 0.5 + Math.sin(q0 * Math.PI) * 2.6, h0.z + (f.end.z - h0.z) * q0]
                var mine = f.to === viewer ? 1 : 0.5
                if (f.what === 'yeast') gl.draw(kit.yeast, { pos: spot, scale: 0.42, lean: LEAN, roll: q0 * 6.28 })
                else gl.draw(kit.ball, { pos: spot, scale: 0.24 * mine, mul: f.what === 'sugar' ? [1, 0.74, 0.16] : [0.15, 0.55, 0.95] })
            } else if (f.kind === 'cure') {
                var c0 = hexAt(f.from[0], f.from[1]), c1 = hexAt(f.to[0], f.to[1]), q1 = ease(k)
                gl.draw(kit.plus, { pos: [c0.x + (c1.x - c0.x) * q1, 1.1 + Math.sin(q1 * Math.PI) * 1.2, c0.z + (c1.z - c0.z) * q1], scale: 0.34, lean: LEAN, roll: q1 * 6.28, mode: 4, mul: [0.07, 0.66, 0.32] })
            } else if (f.kind === 'pour') {            } else if (f.kind === 'pour') {
                p = zoneAt(f)
                var tip = ease(k * 3.2) - ease((k - 0.75) * 4), lip = [p.x + 0.08 * p.k, 2.05 * p.k, p.z - 0.1]
                if (k > 0.22 && k < 0.85) gl.draw(kit.ball, { pos: [lip[0], (2.05 + 0.75) / 2 * p.k, p.z], stretch: [0.09 * p.k, 0.72 * p.k * Math.min(1, (k - 0.22) * 8), 0.09 * p.k], mul: f.colour })
                var cup = { pos: [lip[0] + 0.5 * p.k, lip[1] - 0.15 * p.k, lip[2]], scale: 0.85 * p.k, roll: tip * 1.35 }
                gl.draw(kit.ink, Object.assign({ stretch: [0.96, Math.max(0.1, 0.62 - k * 0.5), 0.96], mul: f.colour }, cup))
                gl.draw(kit.cup, Object.assign({ mode: 3, mul: [0.8, 0.87, 0.9], alpha: 0.9 }, cup))
            } else {
                var a = zoneAt(f, f.from), b = zoneAt(f, f.to)
                for (var n = 0; n < 4; n++) {
                    var q = Math.max(0, k - n * 0.07)
                    gl.draw(kit.ball, { pos: [a.x + (b.x - a.x) * q, 0.6 + Math.sin(q * Math.PI) * 1.4, a.z + (b.z - a.z) * q], scale: 0.17 - n * 0.03, mul: f.colour })
                }
            }
        })
    }

    // ---------- numbers ----------
    function pill(text, x, y, px, back, ink, full) {
        ctx.font = '400 ' + px + 'px Russo, sans-serif'
        var w = Math.max(px * 1.5, ctx.measureText(text).width + px * 0.8), h = px * 1.36
        ctx.fillStyle = back
        ctx.beginPath()
        if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else ctx.rect(x - w / 2, y - h / 2, w, h)
        ctx.fill()
        if (full < 1) {
            ctx.save(); ctx.clip()
            ctx.fillStyle = '#9aa3a6'
            ctx.fillRect(x - w / 2 + w * full, y - h / 2, w, h)
            ctx.restore()
        }
        ctx.fillStyle = ink
        ctx.fillText(text, x, y + px * 0.04)
        return w
    }
    function drawLabels() {
        var ratio = canvas.width / (canvas.getBoundingClientRect().width || 1), unit = gl.unit()
        if (labels.width !== canvas.width || labels.height !== canvas.height) { labels.width = canvas.width; labels.height = canvas.height }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        ctx.clearRect(0, 0, labels.width, labels.height)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ;[0, 1].forEach(function(p) {
            var k = group(p).k, px = Math.max(p === viewer ? 15 : 0, 0.4 * unit * k)
            if (px < 7) return
            Object.keys(dishes[p]).forEach(function(id) {
                var s = dishes[p][id], at = cellAt(p, s.col, s.row)
                if (carry && carry.zone === 'dish' && p === viewer && carry.cell === s.cell) return
                if (s.born && now < s.born + 90) return
                var q = gl.project([at.x, 0, at.z + 0.5 * k]), dull = s.v < C.minPaint
                pill(String(s.v), q.x, q.y, px * (s.v >= 100 ? 0.95 : 1), dull ? '#7d8685' : INK, '#fff')
            })
        })
        var mass = Math.max(12, 0.33 * unit)
        targets.forEach(function(m) {
            var t = game.tiles[m.tile], h = hexAt(t.q, t.r), at = gl.project([h.x, 0.9, h.z])
            if (!t.unit && m.text) pill(m.text, at.x, at.y, mass * 0.82, INK, '#fff')
        })
        // Over each rival in reach: the number that eats it.
        signs.forEach(function(m) {
            var s = Object.keys(units).map(function(id) { return units[id] }).find(function(x) { return x.tile === m.tile }), at = s && gl.project([s.sx || 0, 1.35, s.sz || 0])
            if (at) pill(m.text, at.x, at.y, mass * 0.82, m.good ? '#0f6b39' : INK, '#fff')
        })
        // A green number beside a wounded mushroom: that much its healer will give back next turn.
        var cures = {}, lands = [petriRules.land(game, 0), petriRules.land(game, 1)]
        ;[0, 1].forEach(function(p) { petriRules.heals(game, p).forEach(function(c) { cures[c.to] = (cures[c.to] || 0) + c.amount }) })
        Object.keys(units).forEach(function(id) {
            var s = units[id], mark = targets.find(function(m) { return m.tile === s.tile }), q = gl.project([s.sx || 0, 0, (s.sz || 0) + 0.66])
            // 16+4: own number plus the strength of the land. A wounded mushroom has a part of the pill washed out.
            var plus = s.u.owner === 2 ? 0 : lands[s.u.owner]
            var w = pill(s.u.mass + (plus ? '+' + plus : ''), q.x, q.y, mass, s.u.owner === 2 ? '#000' : s.u.owner === 0 ? '#8c1f12' : '#23307f', '#fff', s.u.owner === 2 ? 1 : s.u.mass / s.u.max)
            if (cures[s.tile]) pill('+' + cures[s.tile], q.x + w / 2 + mass * 0.75, q.y, mass * 0.85, '#0b7a3c', '#fff')
            if (!mark || !mark.text) return
            var top = gl.project([s.sx, 1.35, s.sz])
            pill(mark.text, top.x, top.y, mass * 0.92, mark.good ? '#0f6b39' : mark.good === false ? '#a11529' : INK, '#fff')
        })
        fx.forEach(function(f) {
            if (f.kind !== 'text' || now < f.t) return
            var p = zoneAt(f), k = (now - f.t) / f.life, q = gl.project([p.x, 1.1 * p.k, p.z])
            if (p.k < 0.6 && f.zone !== 'hex') return
            ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
            ctx.font = '400 ' + Math.max(f.big ? 18 : 15, (f.big ? 0.5 : 0.38) * unit) + 'px Russo, sans-serif'
            var half = ctx.measureText(f.text).width / 2 + 8, x = Math.max(half, Math.min(canvas.clientWidth - half, q.x))
            ctx.lineWidth = 5
            ctx.lineJoin = 'round'
            ctx.strokeStyle = '#fff'
            ctx.strokeText(f.text, x, q.y - (reduced ? 0 : ease(k * 1.6) * 34))
            ctx.fillStyle = f.colour
            ctx.fillText(f.text, x, q.y - (reduced ? 0 : ease(k * 1.6) * 34))
            ctx.globalAlpha = 1
        })
    }

    // Wordless lesson: a ghost finger repeats the gesture until the player has done it once.
    function spot(c) {
        if (c.zone === 'flask') { var f = flaskAt(c.id); return gl.project([f.x, 0.4, f.z]) }
        var at = c.zone === 'dish' ? cellAt(viewer, c.id % N, Math.floor(c.id / N)) : hexAt(game.tiles[c.id].q, game.tiles[c.id].r)
        return gl.project([at.x, 0.3, at.z])
    }
    function drawCue() {
        if (!cue) return
        var a = spot(cue.from), b = spot(cue.to), k = reduced ? 0.5 : (now % 1700) / 1700, go = ease((k - 0.2) / 0.5)
        var x = a.x + (b.x - a.x) * go, y = a.y + (b.y - a.y) * go, r = Math.max(13, 0.34 * gl.unit())
        if (cue.tap) { x = b.x; y = b.y; r *= 1 + Math.sin(k * Math.PI * 4) * 0.12 }
        ctx.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.82 ? (1 - k) / 0.18 : 1
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y)
        ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(32,38,42,.22)'; ctx.stroke()
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill()
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke()
        ctx.globalAlpha = 1
    }

    // Scenes change through a soft fade, never through a flash.
    var shown = 1
    function curtain(k) {
        shown = Math.max(0, k)
        canvas.style.opacity = labels.style.opacity = shown
    }

    function animate(t) {
        before = now
        now = Math.max(now, t)
        if (!gl || !game || !game.players || !gl.glOn()) return
        if (petriArena.busy()) {
            if (petriArena.waiting(now)) { curtain(Math.min(shown, petriArena.fade(now))); return }
            if (petriArena.draw(now, canvas, ctx)) { curtain(petriArena.fade(now)); return }
            curtain(0)
            var next = waiting
            waiting = null
            sync(next.g, next.who)
            whenDone()
            if (petriArena.busy()) return
        }
        if (shown < 1) curtain(Math.min(1, shown + Math.min(60, now - before) / petriArena.FADE))
        var step = reduced ? 1 : 1 - Math.pow(0.5, Math.min(60, now - before) / 32), slow = reduced ? 1 : 1 - Math.pow(0.5, Math.min(60, now - before) / 65)
        arrange()
        queue = queue.filter(function(j) { if (now < j.t) return true; j.fn(); return false })
        flow()
        var jolt = reduced ? 0 : Math.max(0, 1 - (now - shake) / 220) * 0.09
        gl.camera.target[0] += Math.sin(now / 17) * jolt
        gl.begin()
        drawField()
        drawDish(0)
        drawDish(1)
        drawFlasks()
        ;[0, 1].forEach(function(p) {
            Object.keys(dishes[p]).forEach(function(id) {
                var s = dishes[p][id]
                s.col += (s.tc - s.col) * step
                s.row += (s.tr - s.row) * step
                dishSprite(p, s, 1)
            })
        })
        Object.keys(units).forEach(function(id) {
            var s = units[id]
            s.q += (s.tq - s.q) * slow
            s.r += (s.tr - s.r) * slow
            unitSprite(s, 1)
        })
        ghosts = ghosts.filter(function(g) { return now < g.t + g.life })
        ghosts.forEach(function(g) {
            var k = 1 - (now - g.t) / g.life
            if (g.unit) unitSprite(g.unit, 0.5 + k * 0.5)
            else { g.s.col += (g.col - g.s.col) * step; g.s.row += (g.row - g.s.row) * step; dishSprite(g.dish, g.s, 0.6 + k * 0.4) }
        })
        drawFx()
        drawCarry()
        ;[0, 1].forEach(function(p) { var g = group(p); gl.draw(kit.dishGlass, { pos: [g.x, 0, g.z], scale: g.k, mode: 3, mul: [0.72, 0.82, 0.86], alpha: 0.8 }) })
        gl.draw(kit.fieldGlass, { pos: [layout.field.x, 0, layout.field.z], mode: 3, mul: [0.72, 0.82, 0.86], alpha: 0.8 })
        drawLabels()
        drawCue()
    }

    // ---------- picking ----------
    function pick(clientX, clientY) {
        if (!gl || !layout || !game || !game.players) return null
        var rect = canvas.getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top, best = null
        for (var i = 0; i < C.classes.length; i++) {
            var f = flaskAt(i), a = gl.project([f.x, 1.1 * f.k, f.z]), b = gl.project([f.x, -0.3, f.z]), half = layout.flasks.gap * 0.5 * gl.unit()
            if (Math.abs(x - a.x) < half && y > a.y - 14 && y < b.y + 18) return { zone: 'flask', color: C.classes[i] }
        }
        var p = gl.ground(x, y, 0.3), g = layout.mine, reach = ROW * g.k * 0.6
        if (Math.hypot(p.x - g.x, p.z - g.z) < (DISH_R + 0.5) * g.k) {
            for (var c = 0; c < N * N; c++) {
                var at = cellAt(viewer, c % N, Math.floor(c / N)), d = Math.hypot(p.x - at.x, p.z - at.z)
                if (d < reach && (!best || d < best.d)) best = { zone: 'dish', cell: c, d: d }
            }
            return best || { zone: 'dish', cell: -1 }
        }
        p = gl.ground(x, y, 0.15)
        game.tiles.forEach(function(t) {
            var h = hexAt(t.q, t.r), dist = Math.hypot(p.x - h.x, p.z - h.z)
            if (dist < HEX && (!best || dist < best.d)) best = { zone: 'field', tile: t.id, d: dist }
        })
        return best
    }

    var whenDone = function() {}
    function init(base, over) {
        canvas = base
        labels = over
        ctx = over.getContext('2d')
        gl = petriGL.create(canvas)
        build()
        petriArena.init({ gl: gl, kit: kit, figure: figure, reduced: reduced })
    }

    window.petriView = {
        init: init, sync: sync, animate: animate, pick: pick,
        mark: function(s, list, lesson) { select = s; targets = list || []; cue = lesson },
        busy: petriArena.busy,
        hurry: petriArena.hurry,
        onDone: function(fn) { whenDone = fn },
        carry: function(c) { carry = c },
        signs: function(list) { signs = list },
        pairs: function() { return pairs(viewer) },
        setCanAct: function(fn) { canAct = fn },
        point: function(zone, id) {
            if (zone === 'flask') { var f = flaskAt(id), w = gl.project([f.x, 0.4, f.z]), b = canvas.getBoundingClientRect(); return { x: w.x + b.left, y: w.y + b.top } }
            var at = zone === 'dish' ? cellAt(viewer, id % N, Math.floor(id / N)) : hexAt(game.tiles[id].q, game.tiles[id].r), q = gl.project([at.x, 0.2, at.z]), r = canvas.getBoundingClientRect()
            return { x: q.x + r.left, y: q.y + r.top }
        },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
