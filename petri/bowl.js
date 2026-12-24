// Private dishes on screen, mine near the eyes and the rival's in the corner: mushrooms that hop on their twins, drops on the rim, dragging.
// Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, H = petriHero, N = C.dishSize, CELL = 1.74, MINE = 3.72, BIG = 0.98, TAU = Math.PI * 2
    var env = null, gl = null, kit = null, reduced = false, game = null, viewer = 0, now = 0, dishes = [{}, {}], chains = [], thrown = [], gifts = [], beads = {}, held = null, dry = { t: -9999, mask: 0 }

    function init(e) { env = e; gl = e.gl; kit = e.kit; reduced = e.reduced }
    function reset() { dishes = [{}, {}]; chains = []; thrown = []; gifts = []; beads = {}; held = null; dry.t = -9999 }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    function cellAt(col, row) { return { x: (col - (N - 1) / 2) * CELL, z: (row - (N - 1) / 2) * CELL } }
    function at(cell) { return cellAt(cell % N, Math.floor(cell / N)) }
    function uv(cell) { var c = at(cell); return [c.x / MINE * 0.5 + 0.5, c.z / MINE * 0.5 + 0.5] }
    // The cell of my dish under a place of its scene, or -1.
    function cellOf(x, z) { var c = Math.round(x / CELL + (N - 1) / 2), r = Math.round(z / CELL + (N - 1) / 2); return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1 }

    // ---------- events ----------
    var FIRST = 400, NEXT = 270
    // A newcomer hops from its sample to the place, or from twin to twin, growing with every hop.
    function arrive(e) {
        if (e.i < 0) return
        var stops = e.path.length ? e.path : [{ cell: e.cell, id: e.unit, v: e.v }], from = e.o === viewer ? env.from(e.i) : [0, 6], end = now + (reduced ? 0 : FIRST + (stops.length - 1) * NEXT), last = stops[stops.length - 1]
        chains.push({ p: e.o, c: e.c, v: e.v, fuse: e.path.length > 0, from: { x: from[0], z: from[1] }, stops: stops, t: now, done: 0, kicked: e.kicked, a: H.actor() })
        // Until it lands, its place shows what was there before.
        var s = dishes[e.o][last.id] || (dishes[e.o][last.id] = { col: last.cell % N, row: Math.floor(last.cell / N), a: H.actor(), waits: [] })
        s.waits.push({ t: end, v: e.path.length ? last.v / 2 : 0 })
        if (e.o === viewer) petriSound.play('fly', e.id)
    }
    function play(e) {
        if (e.kind === 'sprout') arrive(e)
        if (e.kind === 'potion') {
            gifts.push({ p: e.o, strain: e.strain, t: now, from: e.o === viewer ? env.from(e.i) : [0, 6] })
            if (e.o === viewer) petriSound.play('fly', e.id)
        }
        if (e.kind === 'move' && e.o === viewer) petriSound.play('plop', e.id)
        // The team goes home: winners from where they stood, the beaten ones from under their mother.
        if (e.kind === 'stage' && e.key === 'grow') [0, 1].forEach(function(p) { game.players[p].cells.forEach(function(m, i) { if (m) { var h = env.where(m.id, p); dishes[p][m.id] = { col: i % N, row: Math.floor(i / N), fly: { x: h.x, z: h.z, t: now + 250 + i * 45 }, waits: [], a: H.actor() } } }) })
        if (e.kind === 'stage') held = null
    }
    function landed(c, k) {
        var stop = c.stops[k], q = at(stop.cell), colour = M.tint(c.c), mine = c.p === viewer, s = dishes[c.p][stop.id]
        if (s && k === c.stops.length - 1) { s.pop = now; s.a.capV = 3.2 }
        env.paint(c.p, uv(stop.cell), colour, c.fuse ? 0.11 : 0.07)
        if (!k && c.kicked) thrown.push({ p: c.p, c: c.kicked.c, v: c.kicked.v, x: q.x, z: q.z, t: now, dir: q.x > 0 ? 1 : -1 })
        if (!mine) return
        env.burst(q.x, q.z, colour, c.fuse ? 10 + k * 6 : 5, 1.4 + k * 0.5)
        petriSound.play(c.fuse ? k ? 'coin' : 'plop' : 'slap', c.fuse ? k * 5 + 2 : c.v)
        if (k && k === c.stops.length - 1) { env.word(['ДВОЙНОЕ!', 'ТРОЙНОЕ!', 'ЧЕТВЕРНОЕ!', 'ВОТ ЭТО ДА!'][Math.min(3, k - 1)], q.x, q.z - 0.6, 1300); petriSound.play('cheer', k) }
    }

    // ---------- state to sprites ----------
    function sync(g, who, t) {
        game = g; viewer = who; now = t
        g.players.forEach(function(p, i) {
            var alive = {}
            p.cells.forEach(function(m, c) {
                if (!m) return
                alive[m.id] = true
                var s = dishes[i][m.id] || (dishes[i][m.id] = { col: c % N, row: Math.floor(c / N), born: now, waits: [], a: H.actor() })
                s.waits = s.waits.filter(function(w) { return now < w.t })
                s.tc = c % N; s.tr = Math.floor(c / N); s.id = m.id; s.c = m.c; s.v = s.waits.length ? s.waits[0].v : m.v; s.cell = c
            })
            Object.keys(dishes[i]).forEach(function(id) { if (!alive[id]) delete dishes[i][id] })
        })
        chains.forEach(function(c) { while (c.done < c.stops.length && now >= c.t + (reduced ? 0 : FIRST + c.done * NEXT)) landed(c, c.done++) })
        chains = chains.filter(function(c) { return c.done < c.stops.length })
        thrown = thrown.filter(function(s) { return now < s.t + 900 })
        gifts = gifts.filter(function(s) {
            if (now < s.t + 620) return true
            // The flask bursts over the dish: everybody gets a new thing.
            Object.keys(dishes[s.p]).forEach(function(id) { dishes[s.p][id].a.cheer = now })
            if (s.p !== viewer) return false
            C.primaries.forEach(function(c) { env.burst(0, 0, M.tint(c), 10, 2.6) })
            env.word(C.strains[s.strain].name.toUpperCase() + '!', 0, -0.8, 1700)
            petriSound.play('cheer', 1)
        })
    }
    function glide(step) {
        dishes.forEach(function(d) { Object.keys(d).forEach(function(id) { var s = d[id]; if (held && held.id === s.id) return; s.col += (s.tc - s.col) * step; s.row += (s.tr - s.row) * step }) })
    }

    // ---------- drawing ----------
    function strains(p) { return game.players[p].strains }
    function figure(p, c, v, x, y, z, a, id, dt, more) {
        var calm = reduced || p !== viewer, scale = Math.min(1.12, H.size(v)) * BIG * (more && more.k || 1), q = H.pose(a, { v: v, n: v, c: c, id: id }, now, dt, { yaw: 0 }, calm), pop = more && more.pop || 0
        gl.mark(kit.disc, { pos: [x + 0.06, 0.01, z + 0.06], scale: scale * 0.82 / (1 + y * 0.3), mul: [0.03, 0.02, 0.02], alpha: 0.6 / (1 + y), soft: true })
        Object.assign(q, { side: p === viewer ? 0 : 1, c: c, v: v, x: x, y: y + q.y * scale, z: z, scale: scale * (1 + pop * 0.22), roll: q.roll + (more && more.roll || 0), lean: 0.42, sx: q.sx * (1 + pop * 0.12), sy: q.sy * (1 - pop * 0.12), flash: Math.max(pop * 0.35, more && more.flash || 0), mood: more && more.mood || (pop > 0.2 ? 'happy' : q.mood), fine: p === viewer, bare: p !== viewer })
        if (p === viewer) petriBar.gloves(strains(p), q)
        H.draw(q)
        if (p === viewer) petriBar.dress(strains(p), q)
        if (p === viewer && !(more && more.bare)) gl.plate(v, x, 0.13 + y, z + 0.72, 0.58, 15, 0.97, 0.10)
    }
    // `twins` are the places whose mushroom has a twin among the samples; they hop together with it. `small` would have to leave a full dish.
    function draw(p, dt) {
        var full = game.players[p].cells.every(Boolean), twins = {}, small = full && game.stage === 'grow' ? petriDish.weakest(game.players[p].cells) : -1
        gl.mark(kit.disc, { pos: [0.4, -0.5, 0.45], scale: MINE + 1.35, mul: [0.03, 0.03, 0.04], alpha: 0.85, soft: true, under: true })
        gl.agar({ pos: [0, 0, 0], ink: env.ink(p), own: env.own(), set: { uSize: MINE + 0.03, uDish: 1, uFlip: 1, uHex: C.hex, uStep: CELL, uAlarm: 0, uJelly: [0.98, 0.88, 0.62], uGlow: [0, 0, 0] } })
        gl.glass(kit.myDish, { pos: [0, 0, 0], mul: [0.86, 0.92, 0.92], wet: 0.35, lip: 0.85 })
        if (game.stage !== 'grow') return
        if (p === viewer && petriRules.turn(game, p) === 'pick') game.players[p].offer.list.forEach(function(one) { if (!one.strain && petriRules.can(game.players[p], one)) { var t = petriDish.twin(game.players[p].cells, one.v, one.c); if (t >= 0) twins[t] = one } })
        Object.keys(dishes[p]).forEach(function(id) {
            var s = dishes[p][id], a = cellAt(s.col, s.row), up = 0, more
            if (s.fly || !s.v) return
            more = { pop: s.pop ? Math.max(0, 1 - (now - s.pop) / 300) : 0, k: s.born ? Math.max(0.01, back((now - s.born) / 260)) : 1, roll: Math.max(-0.4, Math.min(0.4, (s.col - s.tc) * 0.5)) }
            if (held && held.id === s.id) { a = held; up = 0.75; more.bare = true; more.mood = 'scared' }
            else if (twins[s.cell] && !s.waits.length) {
                gl.mark(kit.disc, { pos: [a.x, 0.015, a.z], scale: 0.86, mul: [1, 1, 0.94], alpha: 0.75, soft: true })
                gl.mark(kit.hoop, { pos: [a.x, 0.02, a.z], scale: 0.84, mul: M.tint(s.c), alpha: 1 })
                up = reduced ? 0 : petriBar.hop(s.c, now)
                more.mood = 'happy'
            } else if (s.cell === small && p === viewer) more.mood = 'scared'
            figure(p, s.c, s.v, a.x, up, a.z, s.a, s.id, dt, more)
        })
        if (held && p === viewer) { var over = cellOf(held.x, held.z); if (over >= 0) { var q = at(over); gl.mark(kit.hoop, { pos: [q.x, 0.03, q.z], scale: 0.84, mul: [1, 1, 1], alpha: 1 }) } }
        chains.forEach(function(c) { if (c.p === p) drawChain(c, dt) })
        thrown.forEach(function(s) {
            if (s.p !== p) return
            var k = (now - s.t) / 900
            H.draw({ side: p === viewer ? 0 : 1, c: s.c, v: s.v, x: s.x + s.dir * k * 6, y: Math.sin(Math.min(1, k * 1.15) * Math.PI) * 2.6, z: s.z - k * 1.5, scale: H.size(s.v) * BIG * (1 - k * 0.5), roll: reduced ? 0 : s.dir * k * 14, lean: 0.35, mood: 'ouch', cap: k * 0.8, left: [-0.66, 0.85, 0, 1], right: [0.66, 0.85, 0, 1], dangle: 0.05, fine: p === viewer })
        })
        gifts.forEach(function(s) { if (s.p === p && p === viewer) { var k = ease((now - s.t) / 620); petriBar.item(s.strain, s.from[0] * (1 - k), 0.2 + Math.sin(k * Math.PI) * 1.8, s.from[1] * (1 - k), 1 + k * 0.9, now, reduced) } })
    }
    function drawChain(c, dt) {
        var k = Math.max(0, now - c.t), leg = k < FIRST ? 0 : 1 + Math.floor((k - FIRST) / NEXT), part = leg ? (k - FIRST - (leg - 1) * NEXT) / NEXT : k / FIRST, a = leg ? at(c.stops[leg - 1].cell) : c.from, to = c.stops[Math.min(leg, c.stops.length - 1)], b = at(to.cell), v = leg ? c.stops[leg - 1].v : c.v
        // Twins on the way stand and wait; the last one is an ordinary sprite.
        c.stops.forEach(function(s, i) { if (i >= leg && i < c.stops.length - 1) { var q = at(s.cell); figure(c.p, c.c, s.v / 2, q.x, 0, q.z, c.a, s.id, 0, { mood: 'happy' }) } })
        if (c.kicked && !leg) figure(c.p, c.kicked.c, c.kicked.v, b.x, 0, b.z, c.a, c.kicked.id, 0, { mood: 'scared' })
        if (leg >= c.stops.length) return
        figure(c.p, c.c, v, a.x + (b.x - a.x) * part, Math.sin(part * Math.PI) * (leg ? 1.5 : 1.9), a.z + (b.z - a.z) * part, c.a, c.stops[0].id + 1, dt, { mood: 'happy', roll: leg ? 0 : (1 - part) * 6.283, flash: leg ? 0.25 : 0 })
    }
    // Drops of three colours lie on the rim: blue on the left, red in front, yellow on the right.
    function drawBeads(dt) {
        var max = C.drops.max, own = game.players[viewer].drops, r = MINE - 0.03, no = Math.max(0, 1 - (now - dry.t) / 900)
        ;[1, 2, 4].forEach(function(c, group) {
            var left = own[c] - env.flying(c), want = dry.mask & c ? no : 0
            for (var i = 0; i < max; i++) {
                // Every group grows from the front, the red one from the middle to both sides.
                var slot = group === 1 ? (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 0.5) : (group ? 1 : -1) * (max / 2 + 0.9 + i), a = Math.PI / 2 - slot * 0.176, key = c + ':' + i, k = beads[key] || 0, was = k, x = Math.cos(a) * r, z = Math.sin(a) * r
                k += ((i < left ? 1 : 0) - k) * Math.min(1, dt * 0.012); beads[key] = k
                if (was > 0.55 && k <= 0.55) env.burst(x, z, M.tint(c), 4, 0.8)
                gl.mark(kit.disc, { pos: [x, 0.89, z], scale: 0.14 + want * 0.10, mul: want ? [0.9, 0.05, 0.05] : M.mix(M.tint(c), [0.2, 0.2, 0.2], 0.7), alpha: 0.30 + want * 0.6, soft: true, over: true })
                if (k > 0.03) gl.body(kit.drop, { pos: [x, 0.98, z], scale: 0.25 * k, stretch: [1, 0.85, 1], mul: M.tint(c), over: true })
            }
        })
    }
    // Everybody flies home from the field, in the scene of the table.
    function drawHome() {
        ;[0, 1].forEach(function(p) {
            Object.keys(dishes[p]).forEach(function(id) {
                var s = dishes[p][id]
                if (!s.fly) return
                var k = Math.max(0, (now - s.fly.t) / 680), f = ease(k), end = env.over(p, cellAt(s.tc, s.tr)), v = s.v || 2, size = H.size(v)
                if (k >= 1) { s.fly = null; s.pop = now; return }
                H.draw({ side: p === viewer ? 0 : 1, c: s.c || 1, v: v, x: s.fly.x + (end.x - s.fly.x) * f, y: 0.3 + (end.y - 0.3) * f + (reduced ? 0 : Math.sin(f * Math.PI) * 2.4), z: s.fly.z + (end.z - s.fly.z) * f, scale: size * (1 + (end.k * BIG - 1) * f), roll: reduced ? 0 : (1 - f) * 12.57, lean: 0.4, mood: 'happy', left: [-0.46, 0.98, 0.1, 1], right: [0.46, 0.98, 0.1, 1], fine: p === viewer, over: true })
            })
        })
    }

    // ---------- dragging ----------
    function lift(cell, x, z) { var m = game && game.players[viewer].cells[cell]; if (!m) return false; held = { id: m.id, cell: cell, x: x, z: z }; return true }
    function carry(x, z) { if (held) { held.x = x; held.z = z } }
    // Lets the mushroom go and tells over which place: { from, to } or null.
    function drop() {
        if (!held) return null
        var h = held, to = cellOf(h.x, h.z), s = dishes[viewer][h.id]
        held = null
        if (s) { s.col = h.x / CELL + (N - 1) / 2; s.row = h.z / CELL + (N - 1) / 2; s.pop = now }
        return to >= 0 && to !== h.cell ? { from: h.cell, to: to } : null
    }

    window.petriBowl = {
        init: init, reset: reset, play: play, sync: sync, glide: glide, draw: draw, drawBeads: drawBeads, drawHome: drawHome, uv: uv, at: at, cellOf: cellOf, lift: lift, carry: carry, drop: drop,
        thirst: function(mask) { dry.t = now; dry.mask = mask }, CELL: CELL, MINE: MINE
    }
})()
