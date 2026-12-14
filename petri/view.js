// Draws the laboratory. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, T = petriTable, N = C.dishSize, CELL = 1.36, ROW = 1.72, DISH_R = 4.35, FIELD_R = 7.35, LEAN = 0.5
    var INK = '#20262a', MOLD = [0.4, 0.56, 0.16], HEAT_INK = ['#1b4fd1', '#8a6400', '#c7240f'], HUES = ['синие', 'жёлтые', 'красные']
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, cache = {}, kit = {}, now = 0, before = 0
    var dishes = [{}, {}], hatch = [{}, {}], sick = [[], []], ghosts = [], fx = [], seen = 0, seenStart = null
    var layout = null, chosen = [], targets = [], shake = -9999, cue = null, carry = null, ready = [], pools = {}, tick = 0, waiting = null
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
        var top = wide ? 14 : 58, bottom = 14, sin = Math.sin(gl.camera.pitch), box
        if (wide) {
            layout = { wide: true, mine: { x: -8.9, z: -1.1, k: 0.9 }, field: { x: 2.2, z: 0 }, other: { x: 10.1, z: -5.9, k: 0.3 }, own: { x: -8.9, z: 5.2 }, shared: { x: 9.2, z: 6.5 } }
            box = { w: 24.9, h: FIELD_R * 2 * sin + 1, cx: -0.85, cz: -0.1 }
        } else {
            layout = { wide: false, mine: { x: 0, z: 18, k: 1.42 }, field: { x: 0, z: 0 }, other: { x: 6.3, z: -6.9, k: 0.31 }, own: { x: 0, z: 26.4 }, shared: { x: 0, z: 9.6 } }
            box = { w: 15.8, h: 36 * sin, cx: 0, cz: 9.9 }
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
        var spots = game.tiles.map(function(t) { return { uv: fieldUv(t.x, t.z), p: T.paint(t) } })
        pools.field.sim.target(function(x, y) {
            var best = null, bd = 9
            spots.forEach(function(s) { var d = (s.uv[0] - x) * (s.uv[0] - x) + (s.uv[1] - y) * (s.uv[1] - y); if (d < bd) { bd = d; best = s } })
            var far = Math.sqrt(bd) * 2 * FIELD_R / C.hex, p = best.p
            if (far > (p && p.small ? 0.72 : 1) || !p) return [0.95, 0.95, 0.95, 0, 0.03]
            return [p.c[0], p.c[1], p.c[2], p.a, 0.05 * (1.15 - far * 0.7)]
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
            well: gl.mesh(M.well(0)), frame: gl.mesh(M.well(0.93)), hex: gl.mesh(M.hex(1)), hexRim: gl.mesh(M.ring(0.95, 1, 6)), hexBold: gl.mesh(M.ring(0.88, 1, 6)), disc: gl.mesh(M.disc()), ball: gl.mesh(M.sphere()), plus: gl.mesh(M.plus()), 
            fieldGlass: gl.mesh(big.glass), fieldAgar: gl.mesh(big.agar), dishGlass: gl.mesh(small.glass), dishAgar: gl.mesh(small.agar),
            mother0: gl.mesh(M.mother(0)), mother1: gl.mesh(M.mother(1)), mold: gl.mesh(M.mold())
        }
        kit.drop = gl.mesh(M.drop())
        T.init({ gl: gl, kit: kit, figure: figure, size: size, reduced: reduced })
    }

    // ---------- effects ----------
    function burst(zone, at, colour, count, power) {
        if (reduced) count = Math.min(3, count)
        for (var i = 0; i < count; i++) {
            var a = noise(seen + i * 3.1) * 6.28, v = (0.5 + noise(i * 7 + seen)) * power
            fx.push({ kind: 'dot', zone: zone, at: at, t: now, life: 520 + noise(i) * 350, vx: Math.cos(a) * v, vz: Math.sin(a) * v, up: 1.2 + noise(i * 5) * 1.4, colour: colour, size: 0.07 + noise(i * 9) * 0.08 })
        }
    }
    function tint(owner, mask) { return owner === 2 ? MOLD : M.stops(owner, mask)[0] }

    var queue = []
    function later(ms, fn) { queue.push({ t: now + ms, fn: fn }) }

    // Mothers are never silent. One phrase at a time each; `turn` walks through the list, so nothing repeats in a row.
    var LINES = {
        hungry: ['Хочу восемь клеток!', 'Тесно! Расширяемся!', 'За агар!'],
        eat: ['Ням!', 'Моё!', 'Расту!', 'М-м-м…', 'Ещё клетку!'],
        exact: ['Ровно! Обожаю!', 'Как в аптеке!', 'Пять с плюсом!', 'Вот это счёт!'],
        fight: ['Брысь!', 'Подвинься!', 'Тут теперь я!'],
        hurt: ['Эй! Моё!', 'Верни клетку!', 'Ах так?!'],
        hot: ['Уф, жарища!', 'Кто включил печку?'],
        cold: ['Бр-р-р!', 'Закройте холодильник!'],
        rotten: ['Мои большие!', 'Душно им, видите ли', 'Надо было сажать!'],
        mold: ['Фу, протухло!', 'Чем воняет?', 'Ой, плесень!'],
        clean: ['Кисленько!', 'Бывшая плесень', 'Чистая чашка!']
    }
    var said = 0, quiet = [0, 0]
    function talk(p, key, delay, force) {
        if (!force && now < quiet[p]) return
        quiet[p] = now + (delay || 0) + 2300
        var home = game.tiles[game.bases[p]]
        fx = fx.filter(function(f) { return f.kind !== 'talk' || f.who !== p })
        fx.push({ kind: 'talk', who: p, zone: 'hex', at: [home.x, home.z], t: now + (delay || 0), life: 2100, text: LINES[key][said++ % LINES[key].length] })
    }

    // The first fight of a turn goes to the arena, the rest are settled on the spot.
    var turnId = 0, staged = 0, shownFight = 0
    function onStage(e) {
        if (e.what !== 'attack' || staged === turnId) return false
        staged = turnId
        shownFight = e.id
        return true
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
                var s = map[m.id], at = [m.cell % N, Math.floor(m.cell / N)], colour = M.stops(e.owner, m.c)[0]
                if (s) { s.pop = now + 90; s.flash = now + 90 }
                burst('dish' + e.owner, at, colour, m.v >= 16 ? 12 : 6, 1.4)
                spill('dish' + e.owner, at, colour, 0.9, 0.08, 1)
            })
            // Spores: newborns fly out of the mushroom that has just fused; the first one grows by itself.
            e.born.slice(C.grow[e.mark][0]).forEach(function(cell, i) { var m = e.merges[Math.floor(i / C.grow[e.mark][1])]; if (m) hatch[e.owner][cell] = { col: m.cell % N, row: Math.floor(m.cell / N) } })
            if (e.owner === viewer) petriSound.play(e.merges.length ? 'plop' : 'flail', e.id)
        }
        if (e.kind === 'turn') {
            turnId = e.id
            if (e.round === 1) talk(e.owner, 'hungry', 1500)
            if (e.round > 1 && e.owner === 0) fx.push({ kind: 'text', zone: 'hex', at: [0, 0], t: now + 900, life: 1700, text: e.round === C.maxRounds ? 'Последний раунд!' : 'Раунд ' + e.round + ' из ' + C.maxRounds, colour: INK, big: true })
            // A new match: nutrients rain on the dish.
            if (e.round === 1 && e.owner === 0) game.tiles.filter(function(x) { return x.food }).forEach(function(x, i) {
                var delay = 150 + i * 70
                T.fall(x.food.id, now + delay)
                later(delay + 330, function() { burst('hex', [x.x, x.z], M.rgb(C.broth), 5, 1); petriSound.play('plop', i) })
            })
        }
        if (e.kind === 'warm') {
            burst('dish' + e.owner, [1.5, 1.5], M.stops(e.owner, C.strains[e.mark])[0], 22, 3.4)
            if (e.owner === viewer) petriSound.play('coin', e.id)
        }
        if (e.kind === 'heat') {
            fx.push({ kind: 'text', zone: 'hex', at: [0, 0], t: now, life: 1900, text: C.degrees[e.mark] + '°: ' + HUES[e.mark] + ' ×' + C.double, colour: HEAT_INK[e.mark], big: true })
            petriSound.play('belly', e.id)
            talk(1 - e.owner, e.mark > e.was ? 'hot' : 'cold', 300, true)
        }
        // The biggest mushrooms of a hot crowd go off with a green puff.
        if (e.kind === 'spoil') {
            e.list.forEach(function(m, i) {
                var at = [m.cell % N, Math.floor(m.cell / N)]
                burst('dish' + e.owner, at, MOLD, 18, 2.2)
                spill('dish' + e.owner, at, MOLD, 1, 0.1, 1)
                if (!i) fx.push({ kind: 'text', zone: 'dish' + e.owner, at: at, t: now, life: 1700, text: ['ФУУУ!', 'ПШШШ…', 'ПРОТУХЛИ!'][said % 3], colour: '#3d6114', big: true })
            })
            petriSound.play('belly', e.id)
            talk(e.owner, 'rotten', 400, true)
        }
        if (e.kind === 'mold') {
            e.list.forEach(function(id) { var m = game.tiles[id]; burst('hex', [m.x, m.z], MOLD, 16, 1.8) })
            var first = game.tiles[e.list[0]]
            fx.push({ kind: 'text', zone: 'hex', at: [first.x, first.z], t: now, life: 1500, text: said % 2 ? 'ХЕ-ХЕ' : 'ЧАВК!', colour: '#3d6114', big: true })
            petriSound.play('giggle', e.id)
            talk(viewer, 'mold', 500)
        }
        if (e.kind === 'death') {
            burst('hex', [t.x, t.z], tint(e.owner, e.mask), 22, 2.4)
            // The arena has already shown how this one left.
            if (e.owner < 2 && e.id !== shownFight + 1) { T.kick(e.unit, now); petriSound.play('fly', e.id) }
            if (e.owner < 2) talk(e.owner, 'hurt', 300, true)
        }
        if (e.kind === 'plant') {
            var home = game.tiles[game.bases[e.owner]].unit
            burst('hex', [t.x, t.z], tint(e.owner, t.unit ? t.unit.items[0].c : 0), 10, 1.6)
            if (!reduced && e.id !== shownFight + 2) T.launch(e.unit, e.cells.map(function(c) { var at = cellAt(e.owner, c % N, Math.floor(c / N)); at.k = group(e.owner).k; return at }), now)
            if (e.what !== 'add') { T.glow(t.id, now + 300); T.pop(home.id, now + 400) }
            if (e.exact) fx.push({ kind: 'text', zone: 'hex', at: [t.x, t.z], t: now + 250, life: 1700, text: 'РОВНО!', colour: INK, big: true })
            petriSound.play(e.exact ? 'cheer' : 'munch', e.id)
            talk(e.owner, e.exact ? 'exact' : e.what === 'clean' ? 'clean' : e.what === 'attack' ? 'fight' : 'eat', e.exact ? 1500 : 450)
        }
    }

    // ---------- state to sprites ----------
    function sync(g, who) {
        if (petriArena.busy()) { waiting = { g: g, who: who }; return }
        game = g
        viewer = who
        if (!g.players) return
        // A tab in the background has not drawn anything yet, but events already need places.
        if (!layout) arrange()
        if (seenStart !== g.players || g.eventId < seen) {
            if (g.eventId < seen || seenStart === null) { T.reset(); dishes = [{}, {}]; ghosts = []; fx = []; seen = 0; quiet = [0, 0]; queue = []; turnId = staged = shownFight = 0 }
            seenStart = g.players
        }
        for (var n = 0; n < g.events.length; n++) {
            var e = g.events[n]
            if (e.id <= seen) continue
            seen = e.id
            if (e.kind === 'battle' && onStage(e)) { petriArena.begin(e.list, e.force, now + petriArena.FADE); waiting = { g: g, who: who }; return }
            play(e)
        }
        g.players.forEach(function(p, i) {
            var alive = {}
            p.cells.forEach(function(t, c) {
                if (!t) return
                alive[t.id] = true
                var from = hatch[i][c] || { col: c % N, row: Math.floor(c / N) }, s = dishes[i][t.id] || (dishes[i][t.id] = { col: from.col, row: from.row, born: now + (hatch[i][c] ? 60 : 110) })
                s.tc = c % N; s.tr = Math.floor(c / N); s.v = t.v; s.c = t.c; s.cell = c
            })
            Object.keys(dishes[i]).forEach(function(id) { if (!alive[id]) delete dishes[i][id] })
        })
        hatch = [{}, {}]
        sick = g.players.map(function(p, i) { return i === g.active && g.phase === 'play' ? petriRules.spoiling(p) : [] })
        feedField()
        feedDish(0)
        feedDish(1)
        T.sync(g, now)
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
    // Pairs that fuse if the dish is pushed right now: bridges in the colour they will take.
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
            var at = cellAt(p, c % N, Math.floor(c / N)), shape = [0.63 * g.k, 1, 0.8 * g.k], hot = own && chosen.indexOf(c) >= 0
            gl.draw(kit.well, { pos: [at.x, -0.222 * g.k, at.z], stretch: shape, mode: 4, mul: [0.8, 0.83, 0.84], alpha: hot ? 0.1 : 0.42 })
            gl.draw(kit.frame, { pos: [at.x, -0.215 * g.k, at.z], stretch: shape, mode: 4, mul: hot ? [0.13, 0.15, 0.17] : [0.5, 0.55, 0.57], alpha: hot ? 1 : 0.6 })
        }
        if (own && active && canAct()) pairs(p).forEach(function(pair) {
            var a = cellAt(p, pair[0] % N, Math.floor(pair[0] / N)), b = cellAt(p, pair[1] % N, Math.floor(pair[1] / N)), along = a.z === b.z
            var glow = reduced ? 0.9 : 0.65 + Math.sin(now / 280) * 0.3, dye = M.stops(p, C.strains[game.players[p].heat])[0]
            gl.draw(kit.well, { pos: [(a.x + b.x) / 2, -0.205 * g.k, (a.z + b.z) / 2 + 0.12 * g.k], stretch: along ? [(b.x - a.x) / 2, 1, 0.13 * g.k] : [0.13 * g.k, 1, (b.z - a.z) / 2], mode: 4, mul: dye, alpha: glow })
        })
        // Beads on the near rim are the moves of this turn; the spent ones fade.
        var left = game.players[p].moves, all = Math.max(C.moves, left)
        for (var i = 0; i < all; i++) {
            var an = Math.PI / 2 - (i - (all - 1) / 2) * 0.17, on = i < left
            gl.draw(kit.ball, { pos: [g.x + Math.cos(an) * (DISH_R + 0.1) * g.k, 0.42 * g.k, g.z + Math.sin(an) * (DISH_R + 0.1) * g.k], scale: (on ? 0.25 : 0.14) * g.k, mul: on ? [0.16, 0.18, 0.2] : [0.78, 0.82, 0.83] })
        }
    }
    // Whatever the player has picked up hangs under the pointer.
    function drawCarry() {
        if (!carry) return
        var at = gl.ground(carry.x, carry.y, 1), g = layout.mine
        carry.items.forEach(function(m, i) {
            var side = (i - (carry.items.length - 1) / 2) * 0.95 * Math.max(0.85, g.k)
            gl.draw(kit.disc, { pos: [at.x + side, 0.06, at.z + 0.2], scale: 0.8, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.45 })
            gl.draw(figure(viewer, m.c, m.v), { pos: [at.x + side, 0.75, at.z + 0.35], scale: size(m.v) * Math.max(0.9, g.k), lean: LEAN, roll: reduced ? 0 : Math.sin(now / 130 + i) * 0.08 })
        })
    }
    function dishSprite(p, s, k) {
        if (carry && p === viewer && carry.cells.indexOf(s.cell) >= 0) return
        var g = group(p), at = cellAt(p, s.col, s.row), born = s.born ? back((now - s.born) / 220) : 1, scale = size(s.v) * 0.95 * g.k * k * Math.max(0, born)
        if (scale <= 0.01) return
        var pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 260) : 0, flash = s.flash && now > s.flash ? Math.max(0, 1 - (now - s.flash) / 200) * 0.55 : 0
        var picked = p === viewer && chosen.indexOf(s.cell) >= 0
        // Heat is a dance floor. Whoever is about to go bad turns green and shakes.
        var hot = game.players[p].heat > 1, ill = hot && sick[p].indexOf(s.cell) >= 0, hop = reduced ? 0 : picked ? Math.abs(Math.sin(now / 210)) * 0.16 : hot ? Math.abs(Math.sin(now / 170 + (s.col + s.row) * 1.6)) * 0.13 * g.k : 0
        gl.draw(kit.disc, { pos: [at.x + 0.06, -0.21 * g.k, at.z + 0.08], scale: scale * 0.78, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.5 })
        if (ill) gl.draw(kit.disc, { pos: [at.x, -0.2 * g.k, at.z], scale: g.k * (0.72 + (reduced ? 0 : Math.sin(now / 160) * 0.1)), mode: 2, mul: [0.3, 0.62, 0.04], alpha: 0.95 })
        var cold = reduced || game.players[p].heat && !ill ? 0 : Math.sin(now / 21 + (s.col * 3 + s.row) * 2) * 0.02
        var o = { pos: [at.x + cold * g.k, -0.2 * g.k + hop, at.z], scale: scale * (1 + pop * 0.22), lean: LEAN, flash: flash, stretch: [1 + pop * 0.1, 0.84 - pop * 0.1, 1 + pop * 0.1] }
        gl.draw(figure(p, s.c, s.v), o)
    }
    var canAct = function() { return true }

    // The glass takes the colour of the temperature.
    var GLASS = [[0.2, 0.45, 1], [1, 0.8, 0.14], [0.98, 0.24, 0.14]], warmth = { field: 1, 0: 1, 1: 1 }
    function glass(key, mark) {
        warmth[key] += (mark - warmth[key]) * (reduced ? 1 : 0.06)
        var w = warmth[key], a = GLASS[Math.floor(w)], b = GLASS[Math.min(2, Math.floor(w) + 1)], k = w - Math.floor(w)
        return a.map(function(x, i) { return x + (b[i] - x) * k })
    }
    // Warm agar bubbles.
    function simmer(at, radius, k, seed) {
        if (reduced) return
        for (var i = 0; i < 12; i++) {
            var t = now / 1500 + i / 12 + noise(i + seed), q = t % 1, n = Math.floor(t) * 12 + i + seed, an = noise(n) * 6.28, r = Math.sqrt(noise(n * 1.7)) * radius * 0.92
            gl.draw(kit.ball, { pos: [at.x + Math.cos(an) * r, 0.05 + q * 1.1 * k, at.z + Math.sin(an) * r], scale: 0.15 * k * Math.sin(q * Math.PI), mode: 4, mul: [1, 1, 1], alpha: 0.75 })
        }
    }
    // Cold dishes get a little snow.
    function snow(at, radius, k, seed) {
        if (reduced) return
        for (var i = 0; i < 14; i++) {
            var t = now / 3200 + i / 14 + noise(i + seed), q = t % 1, n = Math.floor(t) * 14 + i + seed, an = noise(n) * 6.28, r = Math.sqrt(noise(n * 1.7)) * radius * 0.9
            gl.draw(kit.ball, { pos: [at.x + Math.cos(an) * r + Math.sin(now / 500 + i) * 0.15 * k, (1 - q) * 2.6 * k, at.z + Math.sin(an) * r], scale: 0.16 * k * Math.min(1, (1 - q) * 6), mul: [0.72, 0.86, 1] })
        }
    }
    function scene() { return { game: game, viewer: viewer, now: now, hexAt: hexAt, targets: targets, ready: ready, act: canAct(), field: layout.field, radius: FIELD_R, open: function(t) { return petriRules.open(game, viewer, t) } } }
    function drawField() {
        var at = layout.field
        gl.draw(kit.disc, { pos: [at.x + 0.4, -0.5, at.z + 0.6], scale: FIELD_R + 1.1, mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.42 })
        gl.draw(kit.fieldAgar, { pos: [at.x, -0.05, at.z] })
        gl.draw(kit.disc, { pos: [at.x, -0.03, at.z], stretch: [FIELD_R, 1, FIELD_R], yaw: viewer ? Math.PI : 0, mode: 5, tex: pools.field.tex, radius: 1 })
        T.draw(scene())
        if (game.heat > 1) simmer(at, FIELD_R, 1, 3)
        if (!game.heat) snow(at, FIELD_R, 1, 7)
    }

    function drawFx() {
        fx = fx.filter(function(f) { return now < f.t + f.life })
        fx.forEach(function(f) {
            var k = (now - f.t) / f.life, p
            if (k < 0 || f.kind !== 'dot') return
            p = zoneAt(f)
            gl.draw(kit.ball, { pos: [p.x + f.vx * k * p.k, (0.35 + f.up * k * (1 - k) * 2.4) * p.k, p.z + f.vz * k * p.k], scale: f.size * (1 - k) * p.k * 1.4, mul: f.colour })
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
            ctx.fillStyle = '#6b7579'
            ctx.fillRect(x - w / 2 + w * full, y - h / 2, w, h)
            ctx.restore()
        }
        ctx.fillStyle = ink
        ctx.fillText(text, x, y + px * 0.04)
        return w
    }
    // A speech bubble with a tail that points at the mother.
    function bubble(f) {
        var p = zoneAt(f), k = (now - f.t) / f.life, at = gl.project([p.x, 1.75, p.z]), px = Math.max(14, 0.42 * gl.unit()), pop = reduced ? 1 : back(Math.min(1, k * 8))
        ctx.font = '400 ' + px + 'px Russo, sans-serif'
        var w = ctx.measureText(f.text).width + px * 1.3, h = px * 1.9, x = Math.max(w / 2 + 4, Math.min(canvas.clientWidth - w / 2 - 4, at.x + w * 0.42)), y = Math.max(h / 2 + 4, at.y - h * 0.55)
        ctx.save()
        ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1
        ctx.translate(x, y); ctx.scale(pop, pop); ctx.translate(-x, -y)
        function tail() { ctx.beginPath(); ctx.moveTo(x - w * 0.36, y); ctx.lineTo(at.x + 2, y + h * 0.95); ctx.lineTo(x - w * 0.18, y); ctx.closePath() }
        function body() { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.45); else ctx.rect(x - w / 2, y - h / 2, w, h) }
        ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#fff'
        tail(); ctx.stroke(); body(); ctx.stroke(); ctx.fill(); tail(); ctx.fill()
        ctx.fillStyle = INK; ctx.fillText(f.text, x, y + px * 0.05)
        ctx.restore()
    }
    // The sum in hand is the heart of the game: it is written large above the dish.
    function drawSum() {
        if (!chosen.length || !canAct()) return
        var list = chosen.map(function(c) { return game.players[viewer].cells[c] }).filter(Boolean), g = layout.mine
        if (!list.length) return
        var at = gl.project([g.x, 0, g.z - (DISH_R + 0.15) * g.k]), sum = petriRules.total(list, game.heat), spell = petriAdvice.spell(list, game.heat), text = spell + (spell === String(sum) ? '' : ' = ' + sum)
        var px = Math.max(21, 0.62 * gl.unit())
        pill(text, at.x, Math.max(24, at.y), px, INK, '#fff')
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
                if (carry && p === viewer && carry.cells.indexOf(s.cell) >= 0) return
                if (s.born && now < s.born + 90) return
                var q = gl.project([at.x, 0, at.z + 0.5 * k])
                pill(String(s.v), q.x, q.y, px * (s.v >= 100 ? 0.95 : 1), sick[p].indexOf(s.cell) >= 0 ? '#4d7a1c' : INK, '#fff')
            })
        })
        T.labels(ctx, scene(), pill)
        drawSum()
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
        fx.forEach(function(f) { if (f.kind === 'talk' && now >= f.t && !chosen.length) bubble(f) })
    }

    // Wordless lesson: a ghost finger repeats the gesture until the player has done it once.
    function spot(c) {
        if (layout[c.zone]) return gl.project([layout[c.zone].x, 0, layout[c.zone].z])
        var at = c.zone === 'dish' ? cellAt(viewer, c.id % N, Math.floor(c.id / N)) : hexAt(game.tiles[c.id].x, game.tiles[c.id].z)
        return gl.project([at.x, 0.3, at.z])
    }
    // The finger visits every stop of the path and taps it.
    function drawCue() {
        if (!cue) return
        var stops = cue.path.map(spot), n = stops.length, r = Math.max(13, 0.34 * gl.unit()), length = 650 * n + 500, t = reduced ? length * 0.6 : now % length
        var i = Math.min(n - 1, Math.floor(t / 650)), part = Math.min(1, t / 650 - i), a = stops[Math.max(0, i - 1)], b = stops[i], go = cue.drag && i ? ease(part) : i ? ease(part * 1.7) : 1
        var x = a.x + (b.x - a.x) * go, y = a.y + (b.y - a.y) * go, press = part > 0.6 ? Math.sin((part - 0.6) / 0.4 * Math.PI) : 0
        if (cue.drag && i) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(32,38,42,.22)'; ctx.stroke() }
        ctx.globalAlpha = t > length - 300 ? Math.max(0, (length - t) / 300) : 1
        if (press) { ctx.beginPath(); ctx.arc(x, y, r * (1 + press * 0.7), 0, 6.283); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(32,38,42,.4)'; ctx.stroke() }
        ctx.beginPath(); ctx.arc(x, y, r * (1 - press * 0.18), 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill()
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
        var step = reduced ? 1 : 1 - Math.pow(0.5, Math.min(60, now - before) / 32)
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
        ghosts = ghosts.filter(function(g) { return now < g.t + g.life })
        ghosts.forEach(function(g) {
            var k = 1 - (now - g.t) / g.life
            g.s.col += (g.col - g.s.col) * step; g.s.row += (g.row - g.s.row) * step; dishSprite(g.dish, g.s, 0.6 + k * 0.4)
        })
        drawFx()
        drawCarry()
        ;[0, 1].forEach(function(p) { var g = group(p); if (game.players[p].heat > 1) simmer(g, DISH_R * g.k, g.k, 40 + p); if (!game.players[p].heat) snow(g, DISH_R * g.k, g.k, 60 + p); gl.draw(kit.dishGlass, { pos: [g.x, 0, g.z], scale: g.k, mode: 3, mul: glass(p, game.players[p].heat), alpha: 0.9 }) })
        gl.draw(kit.fieldGlass, { pos: [layout.field.x, 0, layout.field.z], mode: 3, mul: glass('field', game.heat), alpha: 0.9 })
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
            if (dist < C.hex * 0.98 && (!best || dist < best.d)) best = { zone: 'field', tile: t.id, d: dist }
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
        mark: function(cells, list, lesson) { chosen = cells; targets = list || []; cue = lesson },
        busy: petriArena.busy,
        hurry: petriArena.hurry,
        onDone: function(fn) { whenDone = fn },
        onShape: function(fn) { onShape = fn },
        ready: function() { return !!layout },
        carry: function(c) { carry = c },
        open: function(list) { ready = list },
        pairs: function() { return pairs(viewer) },
        setCanAct: function(fn) { canAct = fn },
        point: function(zone, id) {
            if (zone === 'own' || zone === 'shared') { var w = gl.project([layout[zone].x, 0, layout[zone].z]), b = canvas.getBoundingClientRect(); return { x: w.x + b.left, y: w.y + b.top } }
            var at = zone === 'dish' ? cellAt(viewer, id % N, Math.floor(id / N)) : hexAt(game.tiles[id].x, game.tiles[id].z), q = gl.project([at.x, 0.2, at.z]), r = canvas.getBoundingClientRect()
            return { x: q.x + r.left, y: q.y + r.top }
        },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
