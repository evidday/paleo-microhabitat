// Draws the laboratory. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, N = C.dishSize, PAD = 1.7, CELL = 1.36, ROW = 1.72, DISH_R = 4.35, FIELD_R = 7.35, LEAN = 0.5
    var INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, cache = {}, kit = {}, now = 0, before = 0
    var tiles = {}, units = {}, dishes = [{}, {}], ghosts = [], fx = [], seen = 0, seenStart = null
    var layout = null, select = null, targets = [], shake = -9999, cue = null, carry = null, pulse = {}, late = {}, ready = [], pools = {}, tick = 0, waiting = null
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
            layout = { wide: true, mine: { x: -9.1, z: -1.3, k: 0.84 }, field: { x: 2.2, z: 0 }, other: { x: 10, z: -5.9, k: 0.28 }, roll: { x: -9.1, z: 4.6 } }
            box = { w: 24.9, h: FIELD_R * 2 * sin + 1, cx: -0.85, cz: -0.1 }
        } else {
            layout = { wide: false, mine: { x: 0, z: 14, k: 1.42 }, field: { x: 0, z: 0 }, other: { x: 6.1, z: -7.3, k: 0.34 }, roll: { x: 0, z: 23 } }
            box = { w: 15.8, h: 35 * sin, cx: 0, cz: 9.4 }
        }
        var px = Math.min(w / box.w, (h - top - bottom) / box.h)
        gl.camera.zoom = w / px / 2
        gl.camera.target = [box.cx, 0, box.cz + ((bottom - top) / 2) / px / sin]
    }
    // Table coordinates belong to the first player; the second one sees the table turned around.
    function hexAt(x, z) { var s = viewer ? -1 : 1; return { x: layout.field.x + x * s, z: layout.field.z + z * s } }
    function group(p) { return p === viewer ? layout.mine : layout.other }
    function cellAt(p, col, row) {
        var g = group(p)
        return { x: g.x + (col - (N - 1) / 2) * CELL * g.k, z: g.z + (row - (N - 1) / 2) * ROW * g.k + 0.12 * g.k }
    }

    // ---------- liquid ----------
    // The solver works in field coordinates of the first player; meshes rotate it into view.
    function fieldUv(x, z) { return [x / FIELD_R * 0.5 + 0.5, z / FIELD_R * 0.5 + 0.5] }
    function cellUv(col, row) { return [(col - (N - 1) / 2) * CELL / DISH_R * 0.5 + 0.5, ((row - (N - 1) / 2) * ROW + 0.12) / DISH_R * 0.5 + 0.5] }
    function feedField() {
        var spots = game.tiles.map(function(t) { var c = M.tileTint(t.owner, t.tint); return { uv: fieldUv(t.x, t.z), t: t, a: c[0], b: c[1] } })
        pools.field.sim.target(function(x, y) {
            var best = null, bd = 9
            spots.forEach(function(s) { var d = (s.uv[0] - x) * (s.uv[0] - x) + (s.uv[1] - y) * (s.uv[1] - y); if (d < bd) { bd = d; best = s } })
            var far = Math.sqrt(bd) * 2 * FIELD_R / PAD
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
        var big = M.dish(FIELD_R), small = M.dish(DISH_R)
        ;[['field', 112], ['dish0', 64], ['dish1', 64]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() } })
        kit = {
            well: gl.mesh(M.well(0)), frame: gl.mesh(M.well(0.93)), disc: gl.mesh(M.disc()), ball: gl.mesh(M.sphere()), plus: gl.mesh(M.plus()), ring: gl.mesh(M.ring(0.8, 1, 40)), rim: gl.mesh(M.ring(0.93, 1, 48)),
            fieldGlass: gl.mesh(big.glass), fieldAgar: gl.mesh(big.agar), dishGlass: gl.mesh(small.glass), dishAgar: gl.mesh(small.agar),
            mother0: gl.mesh(M.mother(0)), mother1: gl.mesh(M.mother(1)), mold: gl.mesh(M.mold())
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

    // Payment leaves its place and flies to the dish.
    var FLIGHT = 1000, owed = [null, null]
    function fly(e, count, end) {
        var t = game.tiles[e.tile]
        for (var i = 0; i < count; i++) fx.push({ kind: 'gift', what: e.what, from: [t.x, t.z], end: end, to: e.owner, t: now + 200 + i * 70, life: FLIGHT - 200 })
    }
    function paid(e) {
        var t = game.tiles[e.tile], home = group(e.owner), mother = game.tiles[game.bases[1 - e.owner]]
        pulse[e.tile] = now
        if (e.what !== 'bite') fx.push({ kind: 'text', zone: 'hex', at: [t.x, t.z], t: now, life: 1500, text: petriAdvice.prize(t), colour: INK, big: true })
        if (e.what === 'beads') {
            owed[e.owner] = { n: e.amount, t: now }
            fly(e, e.amount, { x: home.x, z: home.z - DISH_R * home.k })
            if (e.owner === viewer) petriSound.play('coin', e.amount)
        }
        if (e.what === 'gift' && e.cell >= 0) { late[e.item] = FLIGHT; fly(e, 1, cellAt(e.owner, e.cell % N, Math.floor(e.cell / N))) }
        if (e.what !== 'bite') return
        // The holder jumps at the rival mother and comes back.
        if (units[e.unit]) units[e.unit].lunge = { q: mother.x, r: mother.z, t: now, far: 0.82, ms: 700 }
        later(reduced ? 0 : 330, function() {
            burst('hex', [mother.x, mother.z], tint(1 - e.owner, 0), 24, 2.6)
            fx.push({ kind: 'text', zone: 'hex', at: [mother.x, mother.z], t: now, life: 1700, text: '−' + e.amount, colour: '#a11529', big: true })
            shake = now
            petriSound.play('ram', e.id)
            if (units[mother.unit.id]) units[mother.unit.id].pop = now
        })
    }
    function unitAt(tile) { var id = Object.keys(units).find(function(k) { return units[k].tile === tile }); return id && units[id] }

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
        if (e.kind === 'roll') {
            e.list.forEach(function(x, i) { later(60 + i * 90, function() { burst('dish' + e.owner, [x.cell % N, Math.floor(x.cell / N)], [0.8, 0.82, 0.8], 4, 1) }) })
            if (e.owner === viewer) petriSound.play('flail', e.id)
        }
        if (e.kind === 'pay') paid(e)
        if (e.kind === 'plant') spill('hex', [t.x, t.z], M.tileTint(t.owner, t.tint)[0], 1, 0.07, 1.6)
        if (e.kind === 'death') spill('hex', [t.x, t.z], tint(e.owner, e.mask), 1, 0.11, 3)
        if (e.kind === 'plant') burst('hex', [t.x, t.z], tint(e.owner, t.unit ? t.unit.mask : 0), 14, 1.8)
        if (e.kind === 'death') burst('hex', [t.x, t.z], tint(e.owner, e.mask), 22, 2.4)
    }

    // ---------- state to sprites ----------
    function sync(g, who) {
        if (petriArena.busy()) { waiting = { g: g, who: who }; return }
        game = g
        viewer = who
        if (!g.players) return
        if (seenStart !== g.players || g.eventId < seen) {
            if (g.eventId < seen || seenStart === null) { tiles = {}; units = {}; dishes = [{}, {}]; ghosts = []; fx = []; seen = 0; owed = [null, null]; queue = []; late = {} }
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
                var s = dishes[i][t.id] || (dishes[i][t.id] = { col: c % N, row: Math.floor(c / N), born: now + (late[t.id] || 110) })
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
            var u = units[t.unit.id] || (units[t.unit.id] = { q: t.x, r: t.z, born: now })
            if (u.mass !== undefined && u.mass !== t.unit.mass) u.pop = now
            u.tq = t.x; u.tr = t.z; u.u = t.unit; u.mass = t.unit.mass; u.tile = t.id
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
        if (own && active && canAct()) pairs(p).forEach(function(pair) {
            var a = cellAt(p, pair[0] % N, Math.floor(pair[0] / N)), b = cellAt(p, pair[1] % N, Math.floor(pair[1] / N)), along = a.z === b.z
            var glow = reduced ? 0.9 : 0.65 + Math.sin(now / 280) * 0.3
            gl.draw(kit.well, { pos: [(a.x + b.x) / 2, -0.205 * g.k, (a.z + b.z) / 2 + 0.12 * g.k], stretch: along ? [(b.x - a.x) / 2, 1, 0.13 * g.k] : [0.13 * g.k, 1, (b.z - a.z) / 2], mode: 4, mul: [1, 0.72, 0.08], alpha: glow })
        })
        // Beads along the rim buy rolls.
        var left = game.players[p].beads
        // Beads that are still in the air are not on the rim yet.
        if (owed[p] && now < owed[p].t + FLIGHT) left = Math.max(0, left - owed[p].n)
        left = Math.min(left, 26)
        for (var i = 0; i < left; i++) {
            var an = -Math.PI / 2 + (i - (left - 1) / 2) * 0.13
            gl.draw(kit.ball, { pos: [g.x + Math.cos(an) * (DISH_R + 0.09) * g.k, 0.4 * g.k, g.z + Math.sin(an) * (DISH_R + 0.09) * g.k], scale: 0.18 * g.k, mul: [1, 0.74, 0.16] })
        }
    }
    // Whatever the player has picked up hangs under the pointer.
    function drawCarry() {
        if (!carry) return
        var at = gl.ground(carry.x, carry.y, 1), g = layout.mine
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
        gl.draw(kit.disc, { pos: [at.x + 0.06, -0.21 * g.k, at.z + 0.08], scale: scale * 0.78, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.5 })
        var mask = s.wet && now < s.wet ? s.was : s.c
        var o = { pos: [at.x, -0.2 * g.k + hop, at.z], scale: scale * (1 + pop * 0.22), lean: LEAN, flash: flash, stretch: [1 + pop * 0.1, 0.84 - pop * 0.1, 1 + pop * 0.1] }
        gl.draw(figure(p, mask, s.v), o)
    }
    function unitSprite(s, k) {
        var u = s.u, q = s.q, r = s.r, lunge = s.lunge ? (now - s.lunge.t) / s.lunge.ms : 1, hop = 0
        if (lunge < 1) { var d = Math.sin(lunge * Math.PI); q += (s.lunge.q - q) * d * s.lunge.far; r += (s.lunge.r - r) * d * s.lunge.far; if (!reduced) hop = d * 1.1 }
        var at = hexAt(q, r), born = back((now - s.born) / 320), pop = s.pop ? Math.max(0, 1 - (now - s.pop) / 260) : 0, scale
        scale = u.core ? 1.05 : size(u.mass) * 1.5
        scale *= k * born * (1 + pop * 0.16)
        if (scale <= 0.01) return
        gl.draw(kit.disc, { pos: [at.x + 0.08, 0.02, at.z + 0.1], scale: scale * (u.core ? 1.1 : 0.82), mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.55 })
        gl.draw(u.owner === 2 ? kit.mold : u.core ? kit['mother' + u.owner] : figure(u.owner, u.mask, u.mass), {
            pos: [at.x, 0.02 + hop, at.z], scale: scale, lean: u.owner === 2 ? 0.2 : LEAN, flash: pop * 0.4
        })
        s.sx = at.x; s.sz = at.z
    }
    // The colour that beats an equal number of this one.
    function hunter(mask) {
        var list = C.classes.filter(function(c) { return petriRules.hunts(c, mask) })
        return list.find(function(c) { return !petriRules.hunts(mask, c) }) || list[0]
    }
    var canAct = function() { return true }

    function mix3(a, b, k) { return a.map(function(v, i) { return v + (b[i] - v) * k }) }
    var SIGN = 2.25, NEED = 3.25
    function colony(x, y, z, scale, spread, seed, look, alpha) {
        gl.draw(kit.disc, { pos: [x, y, z], scale: scale, mode: 6, from: [look.fuzz, look.fuzz], to: [look.heart, look.skin], spread: spread, seed: seed, radius: 1, veins: 0, alpha: alpha })
    }

    function drawField() {
        var at = layout.field, turn = viewer ? Math.PI : 0
        gl.draw(kit.disc, { pos: [at.x + 0.4, -0.5, at.z + 0.6], scale: FIELD_R + 1.1, mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.42 })
        gl.draw(kit.fieldAgar, { pos: [at.x, -0.05, at.z] })
        gl.draw(kit.disc, { pos: [at.x, -0.03, at.z], stretch: [FIELD_R, 1, FIELD_R], yaw: turn, mode: 5, tex: pools.field.tex, radius: 1 })
        game.tiles.forEach(function(t) {
            var v = tiles[t.id], p = hexAt(t.x, t.z), spread = reduced ? 1 : Math.min(1, (now - v.t) / 900), place = t.kind !== 'mother'
            if (!place) return
            var mark = targets.find(function(m) { return m.tile === t.id }), can = !mark && ready.indexOf(t.id) >= 0 && canAct()
            gl.draw(kit.disc, { pos: [p.x, 0.004, p.z], scale: PAD, mode: 4, mul: [1, 1, 1], alpha: t.owner < 0 ? 0.75 : 0.25 })
            if (t.unit) colony(p.x, 0.012, p.z, PAD * 0.86, 0.25 + ease(spread) * 0.75, noise(t.id * 3 + 2), { heart: mix3(v.to[0], [0.13, 0.13, 0.16], 0.42), skin: mix3(v.to[0], [0.75, 0.76, 0.74], 0.3), fuzz: mix3(v.to[1], [1, 1, 1], 0.8) }, 0.94)
            var colour = mark ? (mark.what ? [0.06, 0.42, 0.22] : [0.72, 0.75, 0.76]) : t.owner < 0 ? [0.6, 0.65, 0.67] : t.owner ? [0.14, 0.19, 0.5] : [0.75, 0.17, 0.08]
            var wave = reduced ? 0 : Math.sin(now / 260) * 0.03
            gl.draw(kit.rim, { pos: [p.x, 0.03, p.z], scale: PAD * (can || mark && mark.what ? 1.03 + wave : 1), mode: 4, mul: colour, alpha: 1 })
            var glow = pulse[t.id] && now >= pulse[t.id] ? 1 - (now - pulse[t.id]) / 1300 : 0
            if (glow > 0) gl.draw(kit.rim, { pos: [p.x, 0.04, p.z], scale: PAD * (1 + (1 - glow) * 0.3), mode: 4, mul: [1, 0.7, 0.05], alpha: glow })
            if (t.kind === 'bite') {
                var aim = t.owner < 0 ? 1 - viewer : 1 - t.owner, end = game.tiles[game.bases[aim]], b = hexAt(end.x, end.z)
                for (var n = 0; n < 4; n++) { var far = 0.4 + n * 0.1 + (reduced ? 0 : (now / 1400 % 1) * 0.1); gl.draw(kit.disc, { pos: [p.x + (b.x - p.x) * far, 0.02, p.z + (b.z - p.z) * far], scale: 0.1, mode: 4, mul: [0.65, 0.08, 0.16], alpha: 0.8 }) }
            }
            // The reward stands on the sign under the place.
            var sign = [p.x - 1.05, 0.02, p.z + SIGN]
            if (t.kind === 'beads') gl.draw(kit.ball, { pos: [sign[0], 0.2, sign[2]], scale: 0.27, mul: [1, 0.74, 0.16] })
            if (t.kind === 'gift') gl.draw(figure(t.owner < 0 ? viewer : t.owner, C.classes[reduced ? 0 : Math.floor(now / 800) % 3], 16), { pos: [sign[0], 0, sign[2] + 0.28], scale: 0.42, lean: LEAN })
            if (t.kind === 'bite') gl.draw(kit['mother' + (t.owner < 0 ? 1 - viewer : 1 - t.owner)], { pos: [sign[0], 0, sign[2] + 0.28], scale: 0.36, lean: LEAN })
            // Under a rival stand the two mushrooms that can throw it out.
            if (t.unit && t.unit.owner !== viewer) gl.draw(figure(viewer, hunter(t.unit.mask), t.unit.mass), { pos: [p.x - 1.55, 0, p.z + NEED + 0.28], scale: 0.46, lean: LEAN })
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
                gl.draw(kit.ball, { pos: spot, scale: (f.what === 'gift' ? 0.42 : 0.24) * mine, mul: f.what === 'gift' ? tint(f.to, 4) : [1, 0.74, 0.16] })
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
    function write(text, x, y, px, ink) {
        ctx.textAlign = 'left'
        ctx.font = '400 ' + px + 'px Russo, sans-serif'
        ctx.lineWidth = px * 0.3; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'
        ctx.strokeText(text, x, y)
        ctx.fillStyle = ink
        ctx.fillText(text, x, y)
        ctx.textAlign = 'center'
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
                var q = gl.project([at.x, 0, at.z + 0.5 * k])
                pill(String(s.v), q.x, q.y, px * (s.v >= 100 ? 0.95 : 1), INK, '#fff')
            })
        })
        var mass = Math.max(12, 0.33 * unit)
        petriRules.places(game).forEach(function(t) {
            var p = hexAt(t.x, t.z), a = gl.project([p.x - 0.66, 0, p.z + SIGN]), px = Math.max(13, 0.4 * unit)
            write(petriAdvice.prize(t), a.x, a.y, px, INK)
            if (!t.unit || t.unit.owner === viewer) return
            var b = gl.project([p.x - 0.85, 0, p.z + NEED]), c = gl.project([p.x - 0.2, 0, p.z + NEED]), m = Math.max(11.5, 0.34 * unit)
            pill(String(t.unit.mass), b.x, b.y, m, INK, '#fff')
            write('или ' + t.unit.mass * 2, c.x, c.y, m, '#39434a')
        })
        targets.forEach(function(m) {
            var t = game.tiles[m.tile], h = hexAt(t.x, t.z), at = gl.project([h.x, 0.1, h.z])
            if (!t.unit) pill(m.text, at.x, at.y, mass, '#0f6b39', '#fff')
        })
        Object.keys(units).forEach(function(id) {
            var s = units[id], mark = targets.find(function(m) { return m.tile === s.tile }), q = gl.project([s.sx || 0, 0, (s.sz || 0) + (s.u.core ? 0.7 : 0.95)])
            pill(String(s.u.mass), q.x, q.y, mass * (s.u.core ? 1.2 : 1), s.u.owner === 2 ? '#000' : s.u.owner === 0 ? '#8c1f12' : '#23307f', '#fff', s.u.core ? s.u.mass / s.u.max : 1)
            if (!mark || !mark.text) return
            var top = gl.project([s.sx, 1.9, s.sz])
            pill(mark.text, top.x, top.y, mass * 0.95, mark.what ? '#0f6b39' : '#5b6569', '#fff')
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
        if (c.zone === 'roll') return gl.project([layout.roll.x, 0, layout.roll.z])
        var at = c.zone === 'dish' ? cellAt(viewer, c.id % N, Math.floor(c.id / N)) : hexAt(game.tiles[c.id].x, game.tiles[c.id].z)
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
        var box = canvas.clientWidth + 'x' + canvas.clientHeight
        if (shape !== box) { shape = box; onShape() }
        drawField()
        drawDish(0)
        drawDish(1)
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
            var h = hexAt(t.x, t.z), dist = Math.hypot(p.x - h.x, p.z - h.z)
            if (dist < PAD * 1.25 && (!best || dist < best.d)) best = { zone: 'field', tile: t.id, d: dist }
        })
        return best
    }

    var shape = '', onShape = function() {}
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
        onShape: function(fn) { onShape = fn },
        hunter: hunter,
        ready: function() { return !!layout },
        carry: function(c) { carry = c },
        open: function(list) { ready = list },
        pairs: function() { return pairs(viewer) },
        setCanAct: function(fn) { canAct = fn },
        point: function(zone, id) {
            if (zone === 'roll') { var w = gl.project([layout.roll.x, 0, layout.roll.z]), b = canvas.getBoundingClientRect(); return { x: w.x + b.left, y: w.y + b.top } }
            var at = zone === 'dish' ? cellAt(viewer, id % N, Math.floor(id / N)) : hexAt(game.tiles[id].x, game.tiles[id].z), q = gl.project([at.x, 0.2, at.z]), r = canvas.getBoundingClientRect()
            return { x: q.x + r.left, y: q.y + r.top }
        },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
