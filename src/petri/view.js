// Cameras and the laboratory table: my dish close to the eyes, the big shared dish behind it, paint, sparks, words.
// Reads state and events, never changes the game. The contents of the shared dish live in field.js.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, F = petriField, H = petriHero, L = petriLab, N = C.dishSize, CELL = 1.36, MINE = 3.72, FIELD = 11.1, INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, kit = {}, pools = {}, now = 0, before = 0, box = { w: 1, h: 1 }, wide = false
    var dishes = [{}, {}], ghosts = [], fx = [], seen = 0, clock = -1, shake = -9999, cue = null, tick = 0, dirty = [0, 0], shape = '', onShape = function() {}
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The camera over the shared dish: where it is, where it wants to be and until when a hand holds it.
    var eye = { x: 0, z: 0, zoom: 1, held: 0, touched: false }, cams = {}, table = null, front = null, mini = null, air = null, own = { n: 72, map: [], soft: null, pixels: null, tex: null }

    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }

    // Drops on the rim of my dish are the pushes that are left; `rain` are the ones on their way.
    var rain = [], beads = [], thirst = -9999, lamp = [1, 1, 1]
    var TONE = { grow: '#0f7a3c', fight: '#c7240f', mold: '#56652a' }, LAMP = { grow: [1.02, 1.01, 0.98], fight: [1.06, 0.99, 0.95], mold: [0.66, 0.74, 0.70] }

    // ---------- layout ----------
    // Two lenses look at the same table: one follows the battle, one is fixed on my dish. Pixels are CSS pixels.
    function arrange() {
        var w = box.w, h = box.h, top, bottom, px, r = MINE + 0.35, area
        wide = w / h > 1.12
        if (wide) {
            px = Math.min(w * 0.36 / (r * 2), (h - 150) / (r * 2 * 0.9))
            cams.mine = { target: [0, 0, 0], pitch: 1.02, px: px, x: Math.max(px * r + 16, w * 0.198), y: h * 0.47 + 4, lens: 1.9, clear: true }
            area = { x: w * 0.385, y: 0, w: w * 0.615, h: h }
            cams.other = { target: [0, 0, 0], pitch: 1.02, px: px * 0.27, x: w - px * 0.27 * r - 18, y: px * 0.27 * r + 14, lens: 1.9 }
        } else {
            top = h * (h < 700 ? 0.42 : 0.485); bottom = 78   // on a short screen the dish matters more
            px = Math.min((w - 6) / (r * 2), (h - top - bottom) / (r * 2 * 0.91))
            cams.mine = { target: [0, 0, 0], pitch: 1.06, px: px, x: w / 2, y: h - bottom - px * r * 0.93, lens: 1.9, clear: true }
            area = { x: 0, y: 46, w: w, h: cams.mine.y - px * r * 0.86 - 46 }
            cams.other = { target: [0, 0, 0], pitch: 1.02, px: 11, x: w - 11 * r - 8, y: 11 * r + 10, lens: 1.9 }
        }
        area.fit = Math.min(area.w / (FIELD * 2 + 1.2), area.h / ((FIELD * 2 + 1.2) * 0.80))
        layout.area = area
        layout.least = Math.min(1, area.h / ((FIELD * 2 + 1.2) * 0.80) / area.fit)
        // The camera works by itself: the whole field while there is peace, the fight from near.
        var ph = game && game.players ? petriRules.phase(game) : null
        if (ph && ph.key + ph.round !== eye.phase) { eye.phase = ph.key + ph.round; eye.touched = false }
        layout.home = ph && ph.key === 'fight' ? wide ? 1.32 : 1.75 : Math.min(wide ? 1.08 : 1.12, area.h / ((FIELD * 2 + 1.2) * 0.80) / area.fit * (!wide && h < 700 ? 1.2 : 1))
        if (!eye.touched) eye.zoom += (layout.home - eye.zoom) * (eye.fresh ? 0.022 : 1)
        eye.fresh = true
        var slack = FIELD * (1 - 0.92 / Math.max(1, eye.zoom)), zslack = Math.max(slack, FIELD - area.h / (area.fit * eye.zoom) / 2 / 0.80 + 0.6)
        eye.x = Math.max(-slack, Math.min(slack, eye.x)); eye.z = Math.max(-Math.max(0.01, zslack), Math.min(Math.max(0.01, zslack), eye.z))
        cams.table = { target: [eye.x, 0, eye.z], pitch: wide ? 0.88 : 0.94, px: area.fit * eye.zoom, x: area.x + area.w / 2, y: area.y + area.h * (wide ? 0.535 : 0.505), lens: 1.5 }
    }
    var layout = { area: null, home: 1, least: 1 }
    // Table coordinates belong to the first player; the second one sees the table turned around.
    function at(x, z) { var s = viewer ? -1 : 1; return { x: x * s, z: z * s } }
    function cellAt(col, row) { return { x: (col - (N - 1) / 2) * CELL, z: (row - (N - 1) / 2) * CELL } }
    function cellUv(col, row) { var c = cellAt(col, row); return [c.x / MINE * 0.5 + 0.5, c.z / MINE * 0.5 + 0.5] }
    // A place close to the eye that is seen at this pixel, and the scale that makes one unit `size` pixels there.
    function near(px, py, size) { var along = table.dist * 0.55, p = gl.ground(table, px, py, 0, along); p.k = size * along / table.f; return p }
    function overDish(p, col, row) { var c = cellAt(col, row), s = p === viewer ? front : mini, q = gl.project(s, [c.x, 0.3, c.z]); return near(q.x, q.y, s.cam.px) }

    // The camera drifts to the battle by itself. A drag or a pinch takes it over for a while.
    function follow(dt) {
        if (now < eye.held) return
        var f = F.front(game), soft = 1 - Math.exp(-dt * 0.0011), room = 1 - layout.least / eye.zoom
        if (!f) f = { x: 0, z: FIELD * 0.45 }
        eye.x += (f.x * Math.min(1, room * 2.2) - eye.x) * soft; eye.z += (f.z * Math.min(1, room * 2.2) - eye.z) * soft
    }
    function pan(x, y, dx, dy) {
        var a = gl.ground(table, x, y, 0), b = gl.ground(table, x + dx, y + dy, 0)
        eye.x += a.x - b.x; eye.z += a.z - b.z; eye.held = now + 5000
    }
    function zoom(x, y, k) {
        var a = gl.ground(table, x, y, 0), z = Math.max(layout.least * 0.92, Math.min(3.6, eye.zoom * k)), r = 1 - eye.zoom / z
        eye.x += (a.x - eye.x) * r; eye.z += (a.z - eye.z) * r; eye.zoom = z; eye.touched = true; eye.held = now + 5000
    }

    // ---------- paint and land ----------
    function feedDish(p) {
        var drops = []
        game.players[p].cells.forEach(function(t, i) { if (t) drops.push({ uv: cellUv(i % N, Math.floor(i / N)), c: M.tint(t.c), r: 0.075 + Math.log2(t.v) * 0.012 }) })
        pools['dish' + p].sim.target(function(x, y) {
            var out = [0.95, 0.95, 0.95, 0, 0.012]
            drops.forEach(function(d) { var dx = d.uv[0] - x, dy = d.uv[1] - y; if (dx * dx + dy * dy < d.r * d.r) out = [d.c[0], d.c[1], d.c[2], 0.85, 0.05] })
            return out
        })
    }
    function stain(x, z, colour, amount, radius, push) { var s = viewer ? -1 : 1; pools.field.sim.splat(x * s / FIELD * 0.5 + 0.5, z * s / FIELD * 0.5 + 0.5, colour, amount, radius, reduced ? 0 : push) }
    function flow() {
        // The table and the dishes take turns, so phones solve only one of them per frame.
        ;(tick++ % 2 ? ['field'] : ['dish0', 'dish1']).forEach(function(key) { pools[key].sim.step(reduced); gl.upload(pools[key].tex, pools[key].sim.n, pools[key].sim.pixels) })
        ;[0, 1].forEach(function(p) { if (dirty[p] && now > dirty[p]) { dirty[p] = 0; feedDish(p) } })
    }
    // Whose land it is: milk for me, ink for the rival. The border creeps like a stain.
    function survey() {
        own.soft = new Float32Array(own.n * own.n); own.rot = new Float32Array(own.n * own.n); own.pixels = new Uint8Array(own.n * own.n * 4); own.map = []
        for (var j = 0; j < own.n; j++) for (var i = 0; i < own.n; i++) {
            var x = ((i + 0.5) / own.n * 2 - 1) * FIELD, z = ((j + 0.5) / own.n * 2 - 1) * FIELD, best = -1, bd = C.hex * C.hex * 1.1
            petriRules.CELLS.forEach(function(c, id) { var d = (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z); if (d < bd) { bd = d; best = id } })
            own.map.push(best)
        }
    }
    function spread(dt) {
        var k = 1 - Math.exp(-dt * 0.004)
        for (var i = 0; i < own.map.length; i++) {
            var t = own.map[i] < 0 ? null : game.tiles[own.map[i]], want = !t || t.owner < 0 ? 0 : t.owner === viewer ? 1 : -1
            own.soft[i] += (want - own.soft[i]) * k
            own.rot[i] += ((t ? t.mold : 0) - own.rot[i]) * k
            own.pixels[i * 4] = (own.soft[i] * 0.5 + 0.5) * 255; own.pixels[i * 4 + 1] = own.rot[i] * 255; own.pixels[i * 4 + 3] = 255
        }
        gl.upload(own.tex, own.n, own.pixels)
    }

    function build() {
        ;[['field', 112], ['dish0', 56], ['dish1', 32]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() }; pools[x[0]].sim.target(function() { return [0.95, 0.95, 0.95, 0, 0.0042] }) })
        kit = L.init(gl, FIELD, MINE)
        kit.mother0 = gl.mesh(M.mother(0)); kit.mother1 = gl.mesh(M.mother(1))
        own.tex = gl.texture()
        H.init(gl)
        petriBar.init(gl, kit)
        survey()
        petriTitle.init({ gl: gl, kit: kit, reduced: reduced, burst: function(x, z, colour, count, power) { burst(x, z, colour, count, power, 'title') }, stain: function(x, z, colour, amount, radius, push) { pools.field.sim.splat(x * 0.5 + 0.5, z * 0.5 + 0.5, colour, amount, radius, push) } })
        var fists = {}
        F.init({
            gl: gl, kit: kit, reduced: reduced, at: at, burst: burst, word: word, stain: stain, toss: toss, near: near,
            jolt: function() { shake = now }, viewer: function() { return viewer }, scale: function() { return cams.table.px * gl.size().ratio }, pitch: function() { return cams.table.pitch },
            fist: function(side, c) { return fists[side + ':' + c] || (fists[side + ':' + c] = gl.mesh(M.fist(side, c, 0.6))) },
            pane: function(dir) { var a = layout.area; return { x: a.x + a.w * (0.5 + dir * 0.2), y: a.y + a.h * 0.46, size: Math.min(a.w, a.h) * 0.21, fall: a.h * 0.34 } }
        })
    }

    // ---------- sparks and words ----------
    // Coordinates of the shared dish, unless `s` names another scene.
    function burst(x, z, colour, count, power, s, k) {
        if (reduced) count = Math.min(3, count)
        for (var i = 0; i < count; i++) {
            var a = noise(fx.length + i * 3.1 + now) * 6.28, v = (0.5 + noise(i * 7 + now)) * power
            fx.push({ x: x, z: z, k: k || 1, s: s || 'table', t: now, life: 520 + noise(i + now) * 380, vx: Math.cos(a) * v, vz: Math.sin(a) * v, up: 1.2 + noise(i * 5 + now) * 1.5, colour: colour, size: 0.07 + noise(i * 9 + now) * 0.10, kind: 'drop' })
        }
    }
    // Cartoon debris: stars and an odd tooth.
    function toss(kind, x, z, count) {
        if (reduced) return
        for (var i = 0; i < count; i++) { var a = noise(i * 5.3 + now) * 6.28; fx.push({ kind: kind, s: 'table', x: x, z: z, k: 1, t: now, life: kind === 'tooth' ? 900 : 700, vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.1, up: 2.2 + noise(i + now), size: kind === 'tooth' ? 0.085 : 0.15, turn: noise(i * 3 + now) * 14 - 7, colour: [1, 1, 1] }) }
    }
    // Words over the table; only a few at once, so numbers stay readable.
    function word(text, x, z, colour, life, big) { if (big || fx.filter(function(f) { return f.text }).length < 5) fx.push({ text: text, x: x, z: z, t: now, life: life, colour: colour, big: big }) }

    function play(e) {
        if (e.kind === 'slide') {
            var map = dishes[e.o]
            e.moves.forEach(function(m) {
                var a = cellUv(m.from % N, Math.floor(m.from / N)), b = cellUv(m.to % N, Math.floor(m.to / N))
                if (!reduced) pools['dish' + e.o].sim.push((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) * 3, (b[1] - a[1]) * 3, 0.08)
                if (m.eaten && map[m.id]) ghosts.push({ p: e.o, s: map[m.id], col: m.to % N, row: Math.floor(m.to / N), t: now, life: 120 })
                if (m.eaten) delete map[m.id]
            })
            e.merges.forEach(function(m) {
                var s = map[m.id], c = cellAt(m.cell % N, Math.floor(m.cell / N)), colour = M.tint(m.c), uv = cellUv(m.cell % N, Math.floor(m.cell / N))
                if (s) { s.pop = now + 80; s.a.capV = 3.2 }
                if (e.o === viewer) burst(c.x, c.z, colour, m.mixed ? 14 : 7, m.mixed ? 2 : 1.3, 'mine')
                pools['dish' + e.o].sim.splat(uv[0], uv[1], colour, 0.95, m.mixed ? 0.13 : 0.08, reduced ? 0 : 1.4)
            })
            if (e.o === viewer) petriSound.play(e.merges.length ? e.merges.some(function(m) { return m.mixed }) ? 'coin' : 'plop' : 'flail', e.merges.length ? e.merges[0].v : e.id)
        }
        if (e.kind === 'sprout' && e.how === 'bloom') {
            // A bloom flies from its hex into the dish.
            var t = game.tiles[e.tile], from = at(t.x, t.z), cell = game.players[e.o].cells[e.cell]
            if (cell) dishes[e.o][cell.id] = { col: e.cell % N, row: Math.floor(e.cell / N), fly: { x: from.x, z: from.z, t: now }, born: now, a: H.actor() }
        }
        if (e.kind === 'send') {
            F.launch(e.unit, overDish(e.o, e.cell % N, Math.floor(e.cell / N)), now)
            if (e.o === viewer) petriSound.play('fly', e.id)
        }
        if (e.kind === 'phase') {
            word({ grow: e.round === C.siege ? 'КОЛПАКИ ДОЛОЙ!' : e.round === C.rounds - 1 ? 'ПОСЛЕДНИЙ КРУГ! РОСТ' : 'РОСТ', fight: 'ДРАКА!', mold: 'ПЛЕСЕНЬ!' }[e.key], eye.x, eye.z, TONE[e.key], 1700, true)
            petriSound.play({ grow: 'cheer', fight: 'fly', mold: 'burp' }[e.key], e.id)
        }
        // Drops fly to my dish: one from every hex that pays, or from the hex just taken.
        if (e.kind === 'harvest' && e.o === viewer) {
            var paid = game.tiles.filter(function(t) { return t.owner === viewer })
            for (var i = 0; i < e.gain; i++) { var h = paid.length ? paid[(i * 7) % paid.length] : game.tiles[game.bases[viewer]], q = at(h.x, h.z); rain.push({ x: q.x, z: q.z, t: now + i * 55 }) }
        }
        if (e.kind === 'take' && e.drop && e.o === viewer) { var spot = at(game.tiles[e.tile].x, game.tiles[e.tile].z); rain.push({ x: spot.x, z: spot.z, t: now + 120 }) }
        // Barter: the mushrooms that pay jump over to the sample, the sample goes to its new owner.
        if (e.kind === 'buy') {
            var label = e.strain ? C.strains[e.strain].name : 'Обмен', nest = at(game.tiles[game.bases[e.o]].x, game.tiles[game.bases[e.o]].z)
            word(label.toUpperCase() + '!', nest.x, nest.z + (e.o === viewer ? -2.2 : 2), e.o === viewer ? '#0b5fc4' : INK, 1700, e.o === viewer)
            if (e.o === viewer) {
                e.paid.forEach(function(m) { var c = cellAt(m.cell % N, Math.floor(m.cell / N)); burst(c.x, c.z, M.tint(m.c), 9, 1.6, 'mine') })
                petriSound.play('cheer', e.id)
            } else petriSound.play('giggle', e.id)
        }
        if (e.kind === 'dry' && e.o === viewer) { thirst = now; petriSound.play('flail', e.id) }
        F.play(e, game, now)
    }

    // ---------- state to sprites ----------
    function sync(g, who, dt) {
        // A new match starts its clock again.
        if (g.time < clock || who !== viewer || !game) { F.reset(); dishes = [{}, {}]; ghosts = []; fx = []; rain = []; beads = []; petriBar.reset(); seen = g.time < 1 ? 0 : g.eventId; dirty = [1, 1]; eye.x = 0; eye.z = FIELD * 0.5; eye.held = 0 }
        game = g; viewer = who; clock = g.time
        g.events.forEach(function(e) {
            if (e.id <= seen) return
            seen = e.id
            if (e.o !== undefined && (e.kind === 'slide' || e.kind === 'sprout' || e.kind === 'send' || e.kind === 'crack' || e.kind === 'buy')) dirty[e.o] = dirty[e.o] || now + 60
            play(e)
        })
        g.players.forEach(function(p, i) {
            var alive = {}
            p.cells.forEach(function(t, c) {
                if (!t) return
                alive[t.id] = true
                var s = dishes[i][t.id] || (dishes[i][t.id] = { col: c % N, row: Math.floor(c / N), born: now, a: H.actor() })
                if (s.v && s.v !== t.v && !(s.pop > now - 300)) s.pop = now
                s.tc = c % N; s.tr = Math.floor(c / N); s.v = t.v; s.c = t.c; s.id = t.id
            })
            Object.keys(dishes[i]).forEach(function(id) { if (!alive[id]) delete dishes[i][id] })
        })
        F.sync(g, now, dt)
    }

    // ---------- my dish and the rival's ----------
    var ICE = [0.70, 0.86, 0.97], HONEY = [0.98, 0.86, 0.55], BLOOD = [0.93, 0.26, 0.17]
    function jelly(heat) { return heat < 0.5 ? M.mix(ICE, HONEY, heat * 2) : M.mix(HONEY, BLOOD, heat * 2 - 1) }
    function drawDish(p, dt) {
        var heat = game.players[p].heat, full = game.players[p].cells.every(Boolean), beat = full ? reduced ? 0.6 : Math.sin(now / 110) * 0.5 + 0.5 : 0, hot = Math.max(0, heat - 0.6) * 2.5, cold = Math.max(0, 0.4 - heat) * 2.5, c = jelly(heat), i, t, q, n
        gl.mark(kit.disc, { pos: [0.4, -0.5, 0.45], scale: MINE + 1.35, mul: [0.03, 0.03, 0.04], alpha: 0.85, soft: true, under: true })
        gl.agar({ pos: [0, 0, 0], ink: pools['dish' + p].tex, own: own.tex, set: { uSize: MINE + 0.03, uDish: 1, uFlip: 1, uHex: C.hex, uStep: CELL, uAlarm: beat, uJelly: c, uGlow: M.mix([0, 0, 0], [1.1, 0.22, 0.04], hot) } })
        gl.glass(kit.myDish, { pos: [0, 0, 0], mul: M.mix([0.84, 0.93, 0.96], c, 0.35), wet: 0.35 + hot * 0.6, frost: cold, lip: 0.85 })
        Object.keys(dishes[p]).forEach(function(id) { var s = dishes[p][id]; if (!s.fly) dishSprite(p, s, 1, dt) })
        ghosts.forEach(function(s) { if (s.p === p) dishSprite(p, s.s, 0.6 + (1 - (now - s.t) / s.life) * 0.4, dt) })
        // Bubbles rise in a hot dish, snow falls into a cold one: the stronger, the thicker.
        if (!reduced) for (i = 0; i < Math.round(Math.max(hot, cold) * 15); i++) {
            t = now / (hot ? 1300 : 3400) + i / 15 + noise(i + p * 40); q = t % 1; n = Math.floor(t) * 17 + i + p * 60
            var a = noise(n) * 6.283, r = Math.sqrt(noise(n * 1.7)) * MINE * 0.92, x = Math.cos(a) * r, z = Math.sin(a) * r
            if (hot) gl.glass(kit.ball, { pos: [x, 0.02 + q * q * 1.3, z], scale: 0.17 * Math.sin(Math.min(1, q * 1.15) * Math.PI) + 0.001, mul: [1, 0.75, 0.6] })
            else gl.body(kit.puff, { pos: [x + Math.sin(now / 600 + i) * 0.2, (1 - q) * 2.8, z], scale: 0.075 * Math.min(1, (1 - q) * 8), mul: [0.94, 0.97, 1], ghost: true })
        }
    }
    function drawBeads(dt) {
        var max = C.food.max, left = Math.floor(game.players[viewer].food + 1e-6) - rain.length, low = left < 4, i, a, r = MINE + 0.13
        for (i = 0; i < max; i++) {
            // They stand from the front of the rim to both sides, so the arc shrinks towards the player.
            var side = i % 2 ? 1 : -1, k = beads[i] || 0, was = k
            k += ((i < left ? 1 : 0) - k) * Math.min(1, dt * 0.012); beads[i] = k
            a = Math.PI / 2 + side * (Math.floor(i / 2) + 0.5) / max * Math.PI * 2
            var x = Math.cos(a) * r, z = Math.sin(a) * r, dry = Math.max(0, 1 - (now - thirst) / 500), wet = low ? Math.sin(now / 120) * 0.12 + 1 : 1
            if (was > 0.55 && k <= 0.55) burst(x, z, [1, 0.66, 0.08], 4, 0.8, 'mine')
            gl.mark(kit.disc, { pos: [x, 0.89, z], scale: 0.12 + dry * 0.05, mul: dry ? [0.9, 0.1, 0.05] : [0.25, 0.27, 0.28], alpha: 0.30 + dry * 0.6, soft: true, over: true })
            if (k > 0.03) gl.body(kit.drop, { pos: [x, 0.97, z], scale: 0.205 * k * (reduced ? 1 : wet), stretch: [1, 0.85, 1], mul: low ? [1, 0.30, 0.10] : [1, 0.66, 0.08], over: true })
        }
    }
    function drawRain() {
        var end = null
        rain = rain.filter(function(s) { return now < s.t + 700 })
        rain.forEach(function(s, i) {
            var k = Math.max(0, (now - s.t) / 700), f = ease(k)
            if (!k) return
            if (!end) { var q = gl.project(front, [0, 0.95, MINE]); end = near(q.x, q.y, front.cam.px) }
            gl.body(kit.drop, { pos: [s.x + (end.x - s.x) * f, 0.4 + (end.y - 0.4) * f + Math.sin(f * Math.PI) * 2.2, s.z + (end.z - s.z) * f], scale: 0.26 * (1 + (end.k * 0.8 - 1) * f), stretch: [0.9, 1.15, 0.9], mul: [1, 0.66, 0.08], over: true })
        })
    }
    function dishSprite(p, s, k, dt) {
        var a = cellAt(s.col, s.row), v = s.v || 2, scale = H.size(v) * 0.98 * k * Math.max(0, s.born ? back((now - s.born) / 240) : 1)
        if (scale <= 0.01) return
        var pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 280) : 0, heat = game.players[p].heat, calm = reduced || p !== viewer
        // Mushrooms dance in the heat and shiver in the cold.
        var hop = reduced || heat < 0.7 ? 0 : Math.abs(Math.sin(now / 150 + (s.col + s.row) * 1.6)) * (heat - 0.65) * 0.42, cold = reduced || heat > 0.25 ? 0 : Math.sin(now / 21 + (s.col * 3 + s.row) * 2) * 0.09 * (0.3 - heat)
        var q = H.pose(s.a, { v: v, n: v, c: s.c, id: s.id }, now, dt, { yaw: 0 }, calm), slide = Math.max(-0.5, Math.min(0.5, (s.tc - s.col) * 0.5))
        gl.mark(kit.disc, { pos: [a.x + 0.06, 0.01, a.z + 0.06], scale: scale * 0.82, mul: [0.03, 0.02, 0.02], alpha: 0.6, soft: true })
        H.draw(Object.assign(q, { side: p === viewer ? 0 : 1, c: s.c, v: v, x: a.x + cold, y: hop, z: a.z, scale: scale * (1 + pop * 0.22), roll: q.roll - slide, lean: 0.42, sx: q.sx * (1 + pop * 0.12), sy: q.sy * (1 - pop * 0.12), flash: pop * 0.35, mood: pop > 0.2 ? 'happy' : q.mood, fine: p === viewer, bare: p !== viewer }))
    }
    function drawGifts() {
        ;[0, 1].forEach(function(p) {
            Object.keys(dishes[p]).forEach(function(id) {
                var s = dishes[p][id]
                if (!s.fly) return
                var k = (now - s.fly.t) / 680, f = ease(k), end = overDish(p, s.tc === undefined ? s.col : s.tc, s.tr === undefined ? s.row : s.tr), v = s.v || 2, size = H.size(v)
                if (k >= 1) { s.fly = null; s.pop = now; s.born = 0; return }
                H.draw({ side: p === viewer ? 0 : 1, c: s.c || 1, v: v, x: s.fly.x + (end.x - s.fly.x) * f, y: 0.3 + (end.y - 0.3) * f + (reduced ? 0 : Math.sin(f * Math.PI) * 2.4), z: s.fly.z + (end.z - s.fly.z) * f, scale: size * (1 + (end.k * 0.98 - 1) * f), roll: reduced ? 0 : (1 - f) * 12.57, lean: 0.4, mood: 'happy', left: [-0.46, 0.98, 0.1, 1], right: [0.46, 0.98, 0.1, 1], fine: p === viewer, over: true })
            })
        })
    }

    function drawFx(name) {
        fx.forEach(function(f) {
            if (f.text || f.s !== name) return
            var k = (now - f.t) / f.life, y = 0.35 + f.up * k * (1 - k) * 2.6, pos = [f.x + f.vx * k, y, f.z + f.vz * k]
            if (f.kind === 'drop') gl.body(kit.drop, { pos: pos, scale: f.size * (1 - k) * 1.4 + 0.001, mul: f.colour })
            else gl.body(kit[f.kind], { pos: pos, scale: f.size * Math.min(1, (1 - k) * 4) + 0.001, roll: f.turn * k * 2, lean: 0.7, ghost: f.kind === 'star' })
        })
    }

    // ---------- words over the picture ----------
    function drawLabels() {
        var ratio = gl.size().ratio, w = canvas.width, h = canvas.height
        if (labels.width !== w || labels.height !== h) { labels.width = w; labels.height = h }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        ctx.clearRect(0, 0, w, h)
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        fx.forEach(function(f) {
            if (!f.text) return
            var k = (now - f.t) / f.life, q = gl.project(table, [f.x, 1.3, f.z]), px = Math.max(f.big ? 19 : 14, (f.big ? 0.62 : 0.42) * cams.table.px), pop = reduced ? 1 : back(Math.min(1, k * 7)), a = layout.area
            ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
            ctx.font = '400 ' + px * pop + 'px Russo, sans-serif'
            var half = ctx.measureText(f.text).width / 2 + 8, x = Math.max(a.x + half, Math.min(box.w - half, q.x)), y = Math.max(a.y + 20, Math.min(a.y + a.h - 10, q.y)) - (reduced ? 0 : ease(k * 1.6) * 30)
            ctx.save(); ctx.translate(x, y); if (!reduced) ctx.rotate(Math.sin(f.t) * 0.12)
            ctx.lineWidth = px * 0.26; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'
            ctx.strokeText(f.text, 0, 0)
            ctx.fillStyle = f.colour
            ctx.fillText(f.text, 0, 0)
            ctx.restore()
            ctx.globalAlpha = 1
        })
        drawCue()
    }
    // A ghost finger repeats the gesture until the player has done it.
    function drawCue() {
        if (!cue) return
        var stops = cue.path.map(function(c) { var a = c.length ? { x: c[0], z: c[1] } : cellAt(c % N, Math.floor(c / N)); return gl.project(front, [a.x, 0.5, a.z]) }), n = stops.length, r = Math.max(14, 0.38 * cams.mine.px), length = 650 * n + 500, t = reduced ? length * 0.6 : now % length
        var i = Math.min(n - 1, Math.floor(t / 650)), part = Math.min(1, t / 650 - i), a = stops[Math.max(0, i - 1)], b = stops[i], go = i ? ease(part) : 1
        var x = a.x + (b.x - a.x) * go, y = a.y + (b.y - a.y) * go, press = part > 0.6 ? Math.sin((part - 0.6) / 0.4 * Math.PI) : 0
        if (i) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(32,38,42,.28)'; ctx.stroke() }
        ctx.globalAlpha = t > length - 300 ? Math.max(0, (length - t) / 300) : 1
        if (press) { ctx.beginPath(); ctx.arc(x, y, r * (1 + press * 0.7), 0, 6.283); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke() }
        ctx.beginPath(); ctx.arc(x, y, r * (1 - press * 0.18), 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill()
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke()
        ctx.globalAlpha = 1
    }

    // Before the first match the same table shows one dish with a brawl in it.
    function title() {
        gl.mood([1, 1, 1])
        var rect = canvas.getBoundingClientRect(), dt = Math.min(100, now - before), blank = own.blank
        if (!blank) { blank = new Uint8Array(own.n * own.n * 4).fill(128).map(function(v, i) { return i % 4 === 1 ? 0 : v }); own.blank = blank; gl.upload(own.tex, own.n, blank) }
        box = { w: rect.width || 1, h: rect.height || 1 }
        gl.begin()
        gl.scene(petriTitle.camera(box.w, box.h), { at: [0, 0, 0], radius: petriTitle.radius + 0.9, map: 'field' })
        if (tick++ % 2) { pools.field.sim.step(reduced); gl.upload(pools.field.tex, pools.field.sim.n, pools.field.sim.pixels) }
        fx = fx.filter(function(f) { return now < f.t + f.life })
        petriTitle.draw(now, dt, pools.field.tex, own.tex)
        drawFx('title')
        gl.show()
    }
    function animate(t, g, who) {
        before = now
        now = Math.max(now, t)
        if (!gl || !gl.glOn()) return
        if (!g.players) { title(); return }
        var rect = canvas.getBoundingClientRect(), dt = Math.min(100, now - before)
        box = { w: rect.width || 1, h: rect.height || 1 }
        gl.begin()
        arrange()
        // The first frame has no cameras yet, and events already need them.
        var want = LAMP[g.phase === 'over' ? 'grow' : petriRules.phase(g).key]
        lamp = lamp.map(function(v, i) { return v + (want[i] - v) * Math.min(1, dt * 0.002) })
        gl.mood(lamp)
        var jolt = reduced ? 0 : Math.max(0, 1 - (now - shake) / 300) * 0.16
        cams.table.target = [eye.x + Math.sin(now / 17) * jolt, 0, eye.z + Math.cos(now / 21) * jolt]
        var reach = Math.min(FIELD + 1.5, Math.max(layout.area.w, layout.area.h / 0.7) / cams.table.px * 0.62 + 1.5)
        table = gl.scene(cams.table, { at: reach > FIELD ? [0, 0, 0] : [eye.x, 0, eye.z], radius: reach, map: 'field' })
        var field = table
        mini = gl.scene(cams.other, {})
        var no = reduced ? 0 : Math.max(0, 1 - (now - thirst) / 420)
        cams.mine.x += Math.sin(now / 22) * no * 9
        front = gl.scene(cams.mine, { at: [0, 0, 0], radius: MINE + 2.3, map: 'dish' })
        air = gl.scene(cams.table, { like: field })
        sync(g, who, dt)
        follow(dt)
        flow()
        spread(dt)
        fx = fx.filter(function(f) { return now < f.t + f.life })
        ghosts = ghosts.filter(function(s) { return now < s.t + s.life })
        var step = reduced ? 1 : 1 - Math.pow(0.5, dt / 26)
        ;[0, 1].forEach(function(p) { Object.keys(dishes[p]).forEach(function(id) { var s = dishes[p][id]; s.col += (s.tc - s.col) * step; s.row += (s.tr - s.row) * step }) })
        ghosts.forEach(function(s) { s.s.col += (s.col - s.s.col) * step; s.s.row += (s.row - s.s.row) * step })

        gl.on(field)
        gl.steel({ pos: [0, -0.56, 0], set: { uSize: 70, uFeet: [0, 0, FIELD + 0.2, 0, 15.6, 3.2, 1.95, 0, 13.6, 8.6, 2.0, 0], uHue: [1, 0.96, 0.88, 0.9, 1, 1.05, 0.9, 1, 1.05] } })
        gl.agar({ pos: [0, 0, 0], ink: pools.field.tex, own: own.tex, set: { uSize: FIELD + 0.03, uDish: 0, uFlip: viewer ? -1 : 1, uHex: C.hex, uStep: CELL, uAlarm: 0, uJelly: [0.93, 0.74, 0.42], uGlow: [0, 0, 0] } })
        L.props()
        F.draw(g, now)
        drawFx('table')
        gl.glass(kit.fieldDish, { pos: [0, 0, 0], mul: [0.82, 0.92, 0.95], wet: 0.5, lip: 1.15 })
        F.plates(g, now)
        gl.on(mini); drawDish(1 - viewer, dt)
        gl.on(front); drawDish(viewer, dt); drawBeads(dt); petriBar.draw(g, g.players[viewer].cells, now, reduced); drawFx('mine')
        Object.keys(dishes[viewer]).map(function(id) { return dishes[viewer][id] }).filter(function(s) { return !s.fly && s.v && now > s.born + 80 }).sort(function(a, b) { return a.row - b.row }).forEach(function(s) { var a = cellAt(s.col, s.row); gl.plate(s.v, a.x, 0.13, a.z + 0.60, 0.50, 14, 0.97, 0.10) })
        gl.on(air); drawGifts(); drawRain(); F.drawAir(g, now)
        gl.show()
        drawLabels()
        var key = box.w + 'x' + box.h
        if (shape !== key) { shape = key; onShape() }
    }

    // ---------- picking ----------
    // The dish cell under a screen point, -1 between cells and around the dish on its half of the screen, null on the field.
    function pick(clientX, clientY) {
        if (!gl || !front || !game) return null
        var r = canvas.getBoundingClientRect(), m = cams.mine, p = gl.ground(front, clientX - r.left, clientY - r.top, 0.45), best = -1, bd = CELL * 0.62
        if (wide ? clientX - r.left > m.x + m.px * (MINE + 0.5) : clientY - r.top < m.y - m.px * (MINE + 0.4) * 0.9) return null
        for (var c = 0; c < N * N; c++) { var a = cellAt(c % N, Math.floor(c / N)), d = Math.hypot(p.x - a.x, p.z - a.z); if (d < bd) { bd = d; best = c } }
        return best
    }
    // The barter sample under a screen point.
    function flask(clientX, clientY) {
        if (!gl || !front || !game) return null
        var r = canvas.getBoundingClientRect(), p = gl.ground(front, clientX - r.left, clientY - r.top, 0.2)
        return petriBar.find(game, p)
    }
    // Where words and the thermostat stand.
    function point(place) {
        var b = canvas.getBoundingClientRect(), m = cams.mine, r = m.px * (MINE + 0.3), q
        if (typeof place === 'number') { var a = cellAt(place % N, Math.floor(place / N)); q = gl.project(front, [a.x, 0.3, a.z]) }
        else if (place === 'heat') q = { x: m.x, y: wide ? Math.min(box.h - 40, m.y + r * 0.95 + 46) : box.h - 40 }
        // A phone on its side has no room above the dish: words go to the top of the field.
        else if (place === 'hint' && wide && box.h < 520) q = { x: layout.area.x + layout.area.w / 2, y: 28 }
        else if (place === 'clock') q = wide ? { x: m.x, y: 34 } : { x: box.w / 2, y: 32 }
        else q = wide ? { x: m.x, y: Math.max(74, m.y - r * 0.92 - 22) } : { x: m.x, y: m.y - r * 0.92 + 48 }
        return { x: q.x + b.left, y: q.y + b.top }
    }

    window.petriView = {
        init: function(base, over) { canvas = base; labels = over; ctx = over.getContext('2d'); gl = petriGL.create(canvas); build() },
        animate: animate, pick: pick, flask: flask, refuse: function(id) { petriBar.refuse(id, now) }, point: point, pan: pan, zoom: zoom,
        cue: function(c) { cue = c },
        wide: function() { return wide },
        unit: function() { return cams.mine ? cams.mine.px : 40 },
        onShape: function(fn) { onShape = fn },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
