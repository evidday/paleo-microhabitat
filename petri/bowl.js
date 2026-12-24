// My dish: mushrooms that hop on their twins, the thermometer on the rim, mold in a crowd, dragging.
// Reads state and events, never changes the game. A ring means only one thing: tap here and the two become one.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, M = petriModels, H = petriHero, N = C.dishSize, CELL = 1.34, MINE = 3.72, BIG = 0.80, HOP = 380, SPOIL = 900
    var GOLD = [1, 0.80, 0.20], env = null, gl = null, kit = null, gauge = null, reduced = false, game = null, viewer = 0, now = 0, clock = 16
    var team = {}, jumps = [], lost = [], grown = [], muck = 0, warm = 0, held = null, chosen = -1, mercury = 0

    // The scale of the thermometer lies on the left side of the rim: sixteen steps from the bulb in front to the far end.
    var FROM = 2.42, STEP = 0.098, RIM = MINE + 0.14
    function onRim(k, y) { var a = FROM + k * STEP; return [Math.cos(a) * RIM, y, Math.sin(a) * RIM] }
    function init(e) {
        env = e; gl = e.gl; kit = e.kit; reduced = e.reduced
        var path = [], good = [0.88, 0.97, 0.93], bad = [1, 0.58, 0.48]
        for (var i = 0; i <= 48; i++) path.push(onRim(i / 48 * (D.ALL + 0.4), 0.86))
        gauge = gl.mesh(new petriClay.Clay().of(0, 0.8).tube(path, 0.19, function(k) { return k * (D.ALL + 0.4) <= C.cozy + 0.2 ? good : bad }, 12))
    }
    function reset() { team = {}; jumps = []; lost = []; grown = []; muck = 0; warm = 0; held = null; chosen = -1; mercury = 0 }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    function cellAt(col, row) { return { x: (col - (N - 1) / 2) * CELL, z: (row - (N - 1) / 2) * CELL } }
    function at(cell) { return cellAt(cell % N, Math.floor(cell / N)) }
    function uv(cell) { var c = at(cell); return [c.x / MINE * 0.5 + 0.5, c.z / MINE * 0.5 + 0.5] }
    // The cell of my dish under a place of its scene, or -1.
    function cellOf(x, z) { var c = Math.round(x / CELL + (N - 1) / 2), r = Math.round(z / CELL + (N - 1) / 2); return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1 }
    function outside(x, z) { return Math.hypot(x, z) > MINE + 0.25 }

    // ---------- events ----------
    // Somebody jumps to a place of the dish and lands there; until then the place shows what was there before.
    function jump(from, e, v, gone) {
        var s = team[e.unit] || (team[e.unit] = { col: e.cell % N, row: Math.floor(e.cell / N), a: H.actor(), waits: [] })
        jumps.push({ c: e.c, v: v, from: from, to: e.cell, id: e.unit, t: now, fused: e.fused, star: e.star, a: gone && gone.a || H.actor() })
        s.waits.push({ t: now + (reduced ? 0 : HOP), v: e.fused ? v : 0 })
        petriSound.play('fly', e.id)
    }
    function play(e) {
        if (e.kind === 'stage') { held = null; chosen = -1; if (e.key === 'grow') Object.keys(team).forEach(function(id, i) { team[id].born = now + 250 + i * 40 }) }
        if (e.o !== viewer) return
        if (e.kind === 'buy') jump(env.from(e.i), e, e.v)
        if (e.kind === 'fuse') { var s = team[e.gone]; jump(s ? cellAt(s.col, s.row) : at(e.from), { unit: e.unit, cell: e.to, c: e.c, fused: true, star: e.star, id: e.id }, e.v / 2, s) }
        // A gift bursts over everybody.
        if (e.kind === 'gift') { Object.keys(team).forEach(function(id) { team[id].a.cheer = now + 200 }); C.primaries.forEach(function(c) { env.burst(0, 0, M.tint(c), 10, 2.6) }); petriSound.play('cheer', 1) }
        if (e.kind === 'sell') { var q = at(e.cell), gone = team[e.unit]; if (gone) q = cellAt(gone.col, gone.row); env.pour(q.x, q.z, e.v); env.burst(q.x, q.z, M.tint(e.c), 8, 1.6); petriSound.play('spit', e.id) }
        if (e.kind === 'spoil') { e.lost.forEach(function(m) { lost.push({ cell: m.cell, v: m.v, c: m.c, t: now + SPOIL }) }); muck = now + SPOIL; petriSound.play('burp', e.id) }
        if (e.kind === 'clean') e.cells.forEach(function(i) { var q = at(i); env.burst(q.x, q.z, [0.62, 0.90, 1], 12, 1.8) })
    }
    function land(j) {
        var q = at(j.to), colour = M.tint(j.c), s = team[j.id], v = j.fused ? j.v * 2 : j.v, step = Math.log2(v)
        if (s) { s.pop = now; s.a.capV = 3.2; if (j.star) s.a.cheer = now }
        env.paint(uv(j.to), colour, j.fused ? 0.10 : 0.06)
        // From this number on the species shows its trick: a shower of gold.
        env.burst(q.x, q.z, j.star ? GOLD : colour, j.star ? 34 : j.fused ? 8 + step * 3 : 5, (j.star ? 2.4 : 1.3) + step * 0.15)
        petriSound.play(j.star ? 'cheer' : j.fused ? 'coin' : 'slap', j.fused ? step * 3 : v)
    }

    // ---------- state to sprites ----------
    function sync(g, who, t) {
        clock = Math.min(100, Math.max(1, t - now)); game = g; viewer = who; now = t
        var alive = {}, pl = g.players[who], soft = Math.min(1, clock * 0.005)
        pl.cells.forEach(function(m, c) {
            if (!m) return
            alive[m.id] = true
            var s = team[m.id] || (team[m.id] = { col: c % N, row: Math.floor(c / N), born: now, waits: [], a: H.actor() })
            s.waits = s.waits.filter(function(w) { return now < w.t })
            s.tc = c % N; s.tr = Math.floor(c / N); s.id = m.id; s.c = m.c; s.v = s.waits.length ? s.waits[0].v : m.v; s.cell = c
        })
        Object.keys(team).forEach(function(id) { if (!alive[id]) delete team[id] })
        for (var k = 0; k < D.ALL; k++) grown[k] = (grown[k] || 0) + ((pl.rot[k] && now >= muck ? 1 : 0) - (grown[k] || 0)) * soft
        warm += (Math.min(1, D.heat(pl.cells) * 0.24) - warm) * soft
        mercury += (D.count(pl.cells) - mercury) * Math.min(1, clock * 0.007)
        jumps = jumps.filter(function(j) { if (now < j.t + (reduced ? 0 : HOP)) return true; land(j); return false })
        lost = lost.filter(function(s) { return now < s.t + 1100 })
    }
    function glide(step) { Object.keys(team).forEach(function(id) { var s = team[id]; if (held && held.id === s.id) return; s.col += (s.tc - s.col) * step; s.row += (s.tr - s.row) * step }) }

    // ---------- drawing ----------
    function figure(c, v, x, y, z, a, id, dt, more) {
        var asleep = !R.fights({ c: c, v: v }), calm = reduced || asleep, scale = Math.min(1.16, H.size(v)) * BIG * (more.k || 1), q = H.pose(a, { v: v, n: v, c: c, id: id }, now, dt, { yaw: 0 }, calm), pop = more.pop || 0, breath = asleep && !reduced ? Math.sin(now / 620 + id) : 0
        gl.mark(kit.disc, { pos: [x + 0.06, 0.01, z + 0.06], scale: scale * 0.82 / (1 + y * 0.3), mul: [0.03, 0.02, 0.02], alpha: 0.6 / (1 + y), soft: true })
        Object.assign(q, { side: 0, c: c, v: v, x: x, y: y + q.y * scale, z: z, scale: scale * (1 + pop * 0.22), roll: q.roll + (more.roll || 0) + (asleep ? 0.16 : 0), lean: 0.42, sx: q.sx * (1 + pop * 0.12 + breath * 0.02), sy: q.sy * (1 - pop * 0.12 - breath * 0.03), flash: Math.max(pop * 0.35, more.flash || 0), mood: more.mood || (pop > 0.2 ? 'happy' : asleep ? 'sleep' : q.mood), fine: true })
        petriBar.gloves(game.players[viewer].strains, q)
        H.draw(q)
        petriBar.dress(game.players[viewer].strains, q)
        if (asleep) H.bubble(x + 0.10 * scale, y + 0.42 * scale, z + 0.50 * scale, scale, now + id * 300, reduced)
        if (!more.bare) number(v, c, x, 0.13 + y, z + 0.56, 0.48, 14)
    }
    // A golden plate says that this mushroom shows its trick.
    function number(v, c, x, y, z, high, px) { gl.plate(v, x, y, z, high, px, R.star({ c: c, v: v }) ? GOLD : 0.97, 0.10) }
    function mat(x, z, r, high, seed) { gl.colony({ kind: 3, pos: [x, 0.01, z], grow: [r, high, 0.34 * r, seed * 1.9], heart: [0.12, 0.16, 0.07], body: [0.38, 0.47, 0.25], pale: [0.80, 0.83, 0.70], alpha: 1, coat: 11, flash: 0 }) }

    // In the shop the dish is only a picture: no rings, no thermometer. At its own step it is the whole screen.
    function draw(dt) {
        var pl = game.players[viewer], act = R.at(game, viewer, 'dish'), doomed = act ? D.doomed(pl.cells, pl.rot) : [], beat = reduced ? 0.5 : Math.sin(now / 240) * 0.5 + 0.5, hot = act ? warm : warm * 0.35, k, q, i
        gl.mark(kit.disc, { pos: [0.4, -0.5, 0.45], scale: MINE + 1.35, mul: [0.03, 0.03, 0.04], alpha: 0.85, soft: true, under: true })
        gl.agar({ pos: [0, 0, 0], ink: env.ink(), own: env.own(), set: { uSize: MINE + 0.03, uDish: 1, uFlip: 1, uHex: C.hex, uStep: CELL, uAlarm: hot * (0.55 + beat * 0.25), uJelly: [0.98, 0.88, 0.62], uGlow: [hot * 0.9, hot * 0.10, 0] } })
        gl.glass(kit.myDish, { pos: [0, 0, 0], mul: [0.86, 0.92, 0.92], wet: 0.35, lip: 0.85 })
        for (i = 0; i < D.ALL; i++) if ((k = grown[i]) > 0.03) {
            q = at(i)
            mat(q.x, q.z, CELL * 0.62 * k, 0.42 * k, i + 1)
            if (k > 0.6) petriField.eyes(q.x, 0.42, q.z + 0.22, 0.72, k, reduced ? 0.5 : 0.35 + Math.sin(now / 900 + i * 2) * 0.2, reduced ? 0 : Math.sin(now / 1300 + i) * 0.05)
        }
        if (act) thermometer(beat)
        // Places that mold is going to take: it peeps out already.
        doomed.forEach(function(i, n) { var s = at(i); gl.mark(kit.disc, { pos: [s.x, 0.012, s.z], scale: 0.70, mul: [1, 0.20, 0.05], alpha: 0.35 + beat * 0.4, soft: true }); if (!pl.cells[i]) mat(s.x, s.z, CELL * (0.26 + beat * 0.07), 0.16, i + n) })
        Object.keys(team).forEach(function(id) {
            var s = team[id], a = cellAt(s.col, s.row), up = 0, more
            // Whoever fights is on the field now; sleepers stay at home.
            if (!s.v || game.stage !== 'grow' && R.fights(s)) return
            more = { pop: s.pop ? Math.max(0, 1 - (now - s.pop) / 300) : 0, k: s.born ? Math.max(0.01, back((now - s.born) / 260)) : 1, roll: Math.max(-0.4, Math.min(0.4, (s.col - s.tc) * 0.5)) }
            if (held && held.id === s.id) { a = held; up = 0.75; more.mood = 'scared' }
            else if (act && !s.waits.length && D.twin(pl.cells, s.cell) >= 0) {
                gl.mark(kit.disc, { pos: [a.x, 0.015, a.z], scale: 0.68, mul: [1, 1, 0.94], alpha: 0.75, soft: true })
                gl.mark(kit.hoop, { pos: [a.x, 0.02, a.z], scale: 0.66 + beat * 0.03, mul: M.tint(s.c), alpha: 1 })
                up = reduced ? 0 : Math.abs(Math.sin(now / 230 + s.c * 0.8)) * 0.15
                more.mood = 'happy'
            } else if (doomed.indexOf(s.cell) >= 0) more.mood = 'scared'
            if (act && s.cell === chosen && !held) { up = 0.32; gl.mark(kit.disc, { pos: [a.x, 0.015, a.z], scale: 0.80, mul: [1, 1, 1], alpha: 0.95, soft: true }) }
            figure(s.c, s.v, a.x, up, a.z, s.a, s.id, dt, more)
        })
        if (held) target(pl)
        jumps.forEach(function(j) {
            var k = Math.min(1, (now - j.t) / HOP), b = at(j.to)
            figure(j.c, j.v, j.from.x + (b.x - j.from.x) * k, Math.sin(k * Math.PI) * (j.fused ? 1.5 : 1.9), j.from.z + (b.z - j.from.z) * k, j.a, j.id + 1, dt, { mood: 'happy', k: 1 + ((j.from.k || 1) - 1) * (1 - k), bare: !j.fused, flash: j.fused ? 0.2 : 0 })
        })
        lost.forEach(function(s) { var k = Math.max(0, (now - s.t) / 1100), q = at(s.cell); figure(s.c, s.v, q.x, -k * 0.7, q.z, H.actor(), s.cell, 0, { mood: k ? 'ouch' : 'scared', k: 1 - k * 0.6, bare: true }) })
        // The jelly steams when it is too warm.
        if (act && warm > 0.05 && !reduced) for (i = 0; i < 7; i++) { k = (now / 1700 + i / 7) % 1; q = i * 2.4 + Math.floor(now / 1700 + i / 7); gl.body(kit.puff, { pos: [Math.cos(q) * 2.6 + Math.sin(now / 500 + i) * 0.2, 0.3 + k * 2.2, Math.sin(q) * 2.4], scale: 0.002 + 0.20 * Math.sin(k * Math.PI) * warm, mul: [1, 0.97, 0.95], ghost: true, alpha: 0.55 }) }
    }
    // The twin under the hand gets a ring: let go here.
    function target(pl) {
        var to = cellOf(held.x, held.z)
        if (to < 0 || to === held.from || !D.alike(pl.cells[to], held)) return
        gl.mark(kit.hoop, { pos: [at(to).x, 0.03, at(to).z], scale: 0.76, mul: M.tint(held.c), alpha: 1 })
    }
    // A glass scale on the rim: every mushroom is one step. In the red part mold takes places.
    function thermometer(beat) {
        var hot = Math.max(0, mercury - C.cozy), k = Math.min(1, hot / 2), c = M.mix(M.mix([0.10, 0.45, 0.95], [1, 0.55, 0.08], Math.min(1, mercury / C.cozy)), [0.95, 0.06, 0.03], k), n = Math.round(mercury * 4), i, b = onRim(-0.7, 0.92)
        gl.body(gauge, { pos: [0, 0, 0], scale: 1 })
        for (i = 0; i <= n; i++) gl.body(kit.drop, { pos: onRim(i / 4, 0.98), scale: 0.135, mul: c, ghost: true })
        gl.body(kit.drop, { pos: b, scale: 0.36 * (1 + k * beat * 0.18), mul: c })
    }
    // ---------- the hand ----------
    function lift(cell) {
        var m = game && game.players[viewer].cells[cell], q = at(cell)
        if (!m) return false
        held = { id: m.id, from: cell, c: m.c, v: m.v, x: q.x, z: q.z }
        chosen = -1
        return true
    }
    function carry(x, z) { if (held) { held.x = x; held.z = z } }
    // Lets it go: { from, to: the place under it or -1, out: whether it is outside the dish }, or null.
    function drop() {
        if (!held) return null
        var h = held, s = team[h.id]
        held = null
        if (s) { s.col = h.x / CELL + (N - 1) / 2; s.row = h.z / CELL + (N - 1) / 2; s.pop = now }
        return { from: h.from, to: cellOf(h.x, h.z), out: outside(h.x, h.z) }
    }

    window.petriBowl = {
        init: init, reset: reset, play: play, sync: sync, glide: glide, draw: draw, uv: uv, at: at, cellOf: cellOf, lift: lift, carry: carry, drop: drop,
        choose: function(cell) { chosen = cell }, held: function() { return held }, outside: outside, number: number, CELL: CELL, MINE: MINE
    }
})()
