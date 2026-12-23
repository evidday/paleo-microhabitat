// Draws the laboratory: layout, my dish, paint, effects. The shared dish lives in field.js. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, F = petriField, N = C.dishSize, CELL = 1.36, ROW = 1.72, DISH = [3.15, 3.85], FIELD = [4.6, 6.85], LEAN = 0.5, INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, cache = {}, kit = {}, pools = {}, now = 0, before = 0, layout = null
    var dishes = [{}, {}], ghosts = [], fx = [], seen = 0, clock = -1, shake = -9999, cue = null, tick = 0, dirty = [0, 0], shape = '', onShape = function() {}
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

    function size(v) { return 0.74 + Math.log2(v) * 0.07 }
    function rank(v) { return v < 4 ? 2 : v < 8 ? 4 : 8 }
    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }

    // ---------- layout ----------
    // The table and my dish fill the screen; `top` and `bottom` are pixels kept for the clock and the thermostat.
    function arrange() {
        var rect = canvas.getBoundingClientRect(), w = rect.width || 1, h = rect.height || 1, wide = w / h > 1.12, sin = Math.sin(gl.camera.pitch), top, bottom, box
        if (wide) {
            layout = { wide: true, mine: { x: -5.9, z: -1, k: 1.15 }, field: { x: 3.3, z: 0 }, other: { x: 9.6, z: -5.2, k: 0.34 }, heat: { x: -5.9, z: 4.75 }, clock: { x: -5.9, z: -6.5 }, hint: { x: -5.9, z: 6.6 } }
            top = 14; bottom = 14; box = { w: 21, x: 0.35, from: -7.05, to: 7.05 }
        } else {
            layout = { wide: false, mine: { x: 0, z: 12.15, k: 1.15 }, field: { x: 0, z: 0 }, other: { x: 3.85, z: -8.15, k: 0.165 }, heat: { x: 0, z: 17.55 }, clock: { x: 0, z: -8.3 }, hint: { x: 0, z: 7.45 } }
            top = 58; bottom = 78; box = { w: 9.7, x: 0, from: -7.05, to: 16.8 }
        }
        var px = Math.min(w / box.w, (h - top - bottom) / ((box.to - box.from) * sin))
        gl.camera.zoom = w / px / 2
        gl.camera.target = [box.x, 0, (box.from + box.to) / 2 + (bottom - top) / 2 / px / sin]
    }
    // Table coordinates belong to the first player; the second one sees the table turned around.
    function at(x, z) { var s = viewer ? -1 : 1; return { x: layout.field.x + x * s, z: layout.field.z + z * s } }
    function group(p) { return p === viewer ? layout.mine : layout.other }
    function cellAt(p, col, row) {
        var g = group(p)
        return { x: g.x + (col - (N - 1) / 2) * CELL * g.k, z: g.z + (row - (N - 1) / 2) * ROW * g.k + 0.12 * g.k, k: g.k }
    }

    // ---------- paint ----------
    function cellUv(col, row) { return [(col - (N - 1) / 2) * CELL / DISH[0] * 0.5 + 0.5, ((row - (N - 1) / 2) * ROW + 0.12) / DISH[1] * 0.5 + 0.5] }
    function feedDish(p) {
        var drops = []
        game.players[p].cells.forEach(function(t, i) { if (t) drops.push({ uv: cellUv(i % N, Math.floor(i / N)), c: M.tint(t.c), r: 0.075 + Math.log2(t.v) * 0.012 }) })
        pools['dish' + p].sim.target(function(x, y) {
            var out = [0.95, 0.95, 0.95, 0, 0.012]
            drops.forEach(function(d) { var dx = d.uv[0] - x, dy = d.uv[1] - y; if (dx * dx + dy * dy < d.r * d.r) out = [d.c[0], d.c[1], d.c[2], 0.95, 0.05] })
            return out
        })
    }
    // Paint on the shared dish, in scene coordinates. It fades by itself.
    function stain(x, z, colour, amount, radius, push) {
        var s = viewer ? -1 : 1
        pools.field.sim.splat((x - layout.field.x) * s / FIELD[0] * 0.5 + 0.5, (z - layout.field.z) * s / FIELD[1] * 0.5 + 0.5, colour, amount, radius, reduced ? 0 : push)
    }
    function flow() {
        // The table and the dishes take turns, so phones solve only one of them per frame.
        ;(tick++ % 2 ? ['field'] : ['dish0', 'dish1']).forEach(function(key) { pools[key].sim.step(reduced); gl.upload(pools[key].tex, pools[key].sim.n, pools[key].sim.pixels) })
        ;[0, 1].forEach(function(p) { if (dirty[p] && now > dirty[p]) { dirty[p] = 0; feedDish(p) } })
    }

    // ---------- meshes ----------
    function figure(side, mask, value, mood) {
        var key = side + ':' + mask + ':' + rank(value) + ':' + (value === 2 ? 's' : '') + (mood || '')
        return cache[key] || (cache[key] = gl.mesh(M.mushroom(side, mask, value === 2 ? 2 : rank(value), mood)))
    }
    function build() {
        var big = M.tray(FIELD[0], FIELD[1]), small = M.tray(DISH[0], DISH[1]), vial = M.beaker()
        ;[['field', 104], ['dish0', 56], ['dish1', 40]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() }; pools[x[0]].sim.target(function() { return [0.95, 0.95, 0.95, 0, 0.0035] }) })
        kit = {
            well: gl.mesh(M.well(0)), frame: gl.mesh(M.well(0.93)), hex: gl.mesh(M.hex(1)), hexRim: gl.mesh(M.ring(0.95, 1, 6)), hexBold: gl.mesh(M.ring(0.91, 1, 6)), disc: gl.mesh(M.disc()), ball: gl.mesh(M.sphere()),
            plate: gl.mesh(M.disc()), plateRim: gl.mesh(M.ring(0.88, 1, 28)), glass: gl.mesh(vial.glass), liquid: gl.mesh(vial.liquid),
            fieldGlass: gl.mesh(big.glass), fieldAgar: gl.mesh(big.agar), dishGlass: gl.mesh(small.glass), dishAgar: gl.mesh(small.agar), mother0: gl.mesh(M.mother(0)), mother1: gl.mesh(M.mother(1))
        }
        F.init({ gl: gl, kit: kit, figure: figure, size: size, reduced: reduced, at: at, burst: burst, word: word, stain: stain, jolt: function() { shake = now }, viewer: function() { return viewer } })
    }

    // ---------- effects ----------
    function burst(x, z, colour, count, power, k) {
        if (reduced) count = Math.min(3, count)
        for (var i = 0; i < count; i++) {
            var a = noise(fx.length + i * 3.1 + now) * 6.28, v = (0.5 + noise(i * 7 + now)) * power
            fx.push({ x: x, z: z, k: k || 1, t: now, life: 480 + noise(i + now) * 350, vx: Math.cos(a) * v, vz: Math.sin(a) * v, up: 1.2 + noise(i * 5 + now) * 1.4, colour: colour, size: 0.07 + noise(i * 9 + now) * 0.08 })
        }
    }
    // Words over the table; only a few at once, so numbers stay readable.
    function word(text, x, z, colour, life, big) {
        var small = fx.filter(function(f) { return f.text })
        if (!big && small.length > 5) return
        fx.push({ text: text, x: x, z: z, t: now, life: life, colour: colour, big: big })
    }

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
                var s = map[m.id], c = cellAt(e.o, m.cell % N, Math.floor(m.cell / N)), colour = M.tint(m.c), uv = cellUv(m.cell % N, Math.floor(m.cell / N))
                if (s) s.pop = now + 80
                burst(c.x, c.z, colour, m.mixed ? 14 : 7, (m.mixed ? 2 : 1.3) * c.k, c.k)
                pools['dish' + e.o].sim.splat(uv[0], uv[1], colour, 0.95, m.mixed ? 0.13 : 0.08, reduced ? 0 : 1.4)
            })
            if (e.o === viewer) petriSound.play(e.merges.length ? e.merges.some(function(m) { return m.mixed }) ? 'coin' : 'plop' : 'flail', e.merges.length ? e.merges[0].v : e.id)
        }
        if (e.kind === 'sprout' && e.how === 'bloom') {
            // A bloom flies from its hex into the dish.
            var t = game.tiles[e.tile], from = at(t.x, t.z), cell = game.players[e.o].cells[e.cell]
            if (cell) dishes[e.o][cell.id] = { col: e.cell % N, row: Math.floor(e.cell / N), fly: { x: from.x, z: from.z, t: now }, born: now }
        }
        if (e.kind === 'send') {
            var c = cellAt(e.o, e.cell % N, Math.floor(e.cell / N))
            F.launch(e.unit, c, now)
            if (e.o === viewer) petriSound.play('fly', e.id)
        }
        if (e.kind === 'rush') word('ВСЁ РАСТЁТ ВДВОЕ БЫСТРЕЕ!', layout.field.x, layout.field.z, '#c7240f', 2400, true)
        F.play(e, game, now)
    }

    // ---------- state to sprites ----------
    function sync(g, who, dt) {
        // A new match starts its clock again.
        if (g.time < clock || who !== viewer || !game) { F.reset(); dishes = [{}, {}]; ghosts = []; fx = []; seen = g.time < 1 ? 0 : g.eventId; dirty = [1, 1] }
        game = g; viewer = who; clock = g.time
        g.events.forEach(function(e) {
            if (e.id <= seen) return
            seen = e.id
            if (e.o !== undefined && (e.kind === 'slide' || e.kind === 'sprout' || e.kind === 'send' || e.kind === 'crack')) dirty[e.o] = dirty[e.o] || now + 60
            play(e)
        })
        g.players.forEach(function(p, i) {
            var alive = {}
            p.cells.forEach(function(t, c) {
                if (!t) return
                alive[t.id] = true
                var s = dishes[i][t.id] || (dishes[i][t.id] = { col: c % N, row: Math.floor(c / N), born: now })
                if (s.v && s.v !== t.v && !(s.pop > now - 300)) s.pop = now
                s.tc = c % N; s.tr = Math.floor(c / N); s.v = t.v; s.c = t.c
            })
            Object.keys(dishes[i]).forEach(function(id) { if (!alive[id]) delete dishes[i][id] })
        })
        F.sync(g, now, dt)
    }

    // ---------- drawing ----------
    var ICE = [0.42, 0.7, 1], SUN = [1, 0.84, 0.36], FIRE = [1, 0.36, 0.2]
    function warmth(heat) { return heat < 0.5 ? M.mix(ICE, SUN, heat * 2) : M.mix(SUN, FIRE, heat * 2 - 1) }
    // Bubbles rise in a hot dish, snow falls into a cold one: the stronger, the thicker.
    function weather(p) {
        var g = group(p), heat = game.players[p].heat, hot = heat > 0.62, count = Math.round(Math.max(0, hot ? heat - 0.6 : 0.4 - heat) * 34)
        if (reduced) return
        for (var i = 0; i < count; i++) {
            var t = now / (hot ? 1300 : 3000) + i / count + noise(i + p * 40), q = t % 1, n = Math.floor(t) * 17 + i + p * 60, x = (noise(n) * 2 - 1) * DISH[0] * g.k * 0.9, z = (noise(n * 1.7) * 2 - 1) * DISH[1] * g.k * 0.9
            if (hot) gl.draw(kit.ball, { pos: [g.x + x, (0.05 + q * 1.2) * g.k, g.z + z], scale: 0.15 * g.k * Math.sin(q * Math.PI), mode: 4, mul: [1, 1, 1], alpha: 0.75 })
            else gl.draw(kit.ball, { pos: [g.x + x + Math.sin(now / 500 + i) * 0.15 * g.k, (1 - q) * 2.6 * g.k, g.z + z], scale: 0.15 * g.k * Math.min(1, (1 - q) * 6), mul: [0.74, 0.88, 1] })
        }
    }
    function drawDish(p) {
        var g = group(p), full = game.players[p].cells.every(Boolean), beat = full && !reduced ? Math.sin(now / 90) * 0.5 + 0.5 : 0
        gl.draw(kit.disc, { pos: [g.x + 0.2, -0.36 * g.k, g.z + 0.35], stretch: [(DISH[0] + 1.1) * g.k, 1, (DISH[1] + 1.1) * g.k], mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.4 })
        gl.draw(kit.dishAgar, { pos: [g.x, 0, g.z], scale: g.k })
        gl.draw(kit.well, { pos: [g.x, -0.23 * g.k, g.z], stretch: [DISH[0] * g.k, 1, DISH[1] * g.k], mode: 5, tex: pools['dish' + p].tex, radius: 1 })
        for (var c = 0; c < N * N; c++) {
            var a = cellAt(p, c % N, Math.floor(c / N)), form = [0.63 * g.k, 1, 0.8 * g.k]
            gl.draw(kit.well, { pos: [a.x, -0.222 * g.k, a.z], stretch: form, mode: 4, mul: full ? [1, 0.75, 0.7] : [0.8, 0.83, 0.84], alpha: 0.38 + beat * 0.3 })
            gl.draw(kit.frame, { pos: [a.x, -0.215 * g.k, a.z], stretch: form, mode: 4, mul: [0.5, 0.55, 0.57], alpha: 0.6 })
        }
    }
    function dishSprite(p, s, k) {
        var a = cellAt(p, s.col, s.row), g = a.k, born = s.born ? back((now - s.born) / 220) : 1, scale = size(s.v) * 0.95 * g * k, high = 0, roll = 0
        if (s.fly) {
            var f = ease((now - s.fly.t) / 560)
            a.x = s.fly.x + (a.x - s.fly.x) * f; a.z = s.fly.z + (a.z - s.fly.z) * f
            high = reduced ? 0 : Math.sin(f * Math.PI) * 3; roll = reduced ? 0 : (1 - f) * 7
            scale *= (0.7 / g) * (1 - f) + f
            if (now > s.fly.t + 560) { s.fly = null; s.pop = now }
        } else scale *= Math.max(0, born)
        if (scale <= 0.01) return
        var pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 260) : 0, heat = game.players[p].heat
        // Mushrooms dance in the heat and shiver in the cold.
        var hop = reduced || heat < 0.7 ? 0 : Math.abs(Math.sin(now / 150 + (s.col + s.row) * 1.6)) * (heat - 0.65) * 0.42, cold = reduced || heat > 0.25 ? 0 : Math.sin(now / 21 + (s.col * 3 + s.row) * 2) * 0.09 * (0.3 - heat)
        gl.draw(kit.disc, { pos: [a.x + 0.06, -0.21 * g + (high ? 0.3 : 0), a.z + 0.08], scale: scale * 0.78, mode: 2, mul: [0.1, 0.12, 0.14], alpha: 0.5 })
        gl.draw(figure(p === viewer ? 0 : 1, s.c, s.v), { pos: [a.x + cold * g, -0.2 * g + (hop + high) * g, a.z], scale: scale * (1 + pop * 0.24), lean: LEAN, roll: roll, flash: pop * 0.45, stretch: [1 + pop * 0.1, 0.86 - pop * 0.1, 1 + pop * 0.1] })
    }

    function drawFx() {
        fx = fx.filter(function(f) { return now < f.t + f.life })
        fx.forEach(function(f) {
            if (f.text) return
            var k = (now - f.t) / f.life
            gl.draw(kit.ball, { pos: [f.x + f.vx * k * f.k, (0.35 + f.up * k * (1 - k) * 2.4) * f.k, f.z + f.vz * k * f.k], scale: f.size * (1 - k) * f.k * 1.4, mul: f.colour })
        })
    }

    // ---------- numbers ----------
    function pill(text, x, y, px, plate, ink, line) {
        ctx.font = '400 ' + px + 'px Russo, sans-serif'
        var w = Math.max(px * 1.5, ctx.measureText(text).width + px * 0.8), h = px * 1.34
        ctx.fillStyle = plate
        ctx.beginPath()
        if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else ctx.rect(x - w / 2, y - h / 2, w, h)
        ctx.fill()
        if (line) { ctx.lineWidth = Math.max(1.5, px * 0.11); ctx.strokeStyle = line; ctx.stroke() }
        ctx.fillStyle = ink
        ctx.fillText(text, x, y + px * 0.05)
    }
    function drawLabels() {
        var ratio = canvas.width / (canvas.getBoundingClientRect().width || 1), unit = gl.unit()
        if (labels.width !== canvas.width || labels.height !== canvas.height) { labels.width = canvas.width; labels.height = canvas.height }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        ctx.clearRect(0, 0, labels.width, labels.height)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        F.labels(game, pill, now)
        ;[0, 1].forEach(function(p) {
            var k = group(p).k, px = Math.max(p === viewer ? 15 : 0, 0.4 * unit * k)
            if (px < 7) return
            Object.keys(dishes[p]).forEach(function(id) {
                var s = dishes[p][id], a = cellAt(p, s.col, s.row), q = gl.project([a.x, 0, a.z + 0.5 * k])
                if (s.fly || now < s.born + 80) return
                pill(String(s.v), q.x, q.y, px * (s.v >= 100 ? 0.95 : 1), INK, '#fff')
            })
        })
        fx.forEach(function(f) {
            if (!f.text) return
            var k = (now - f.t) / f.life, q = gl.project([f.x, 1.1, f.z]), px = Math.max(f.big ? 18 : 14, (f.big ? 0.52 : 0.36) * unit), pop = reduced ? 1 : back(Math.min(1, k * 7))
            ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
            ctx.font = '400 ' + px * pop + 'px Russo, sans-serif'
            var half = ctx.measureText(f.text).width / 2 + 8, x = Math.max(half, Math.min(canvas.clientWidth - half, q.x)), y = q.y - (reduced ? 0 : ease(k * 1.6) * 30)
            ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'
            ctx.strokeText(f.text, x, y)
            ctx.fillStyle = f.colour
            ctx.fillText(f.text, x, y)
            ctx.globalAlpha = 1
        })
        drawCue()
    }

    // A ghost finger repeats the gesture until the player has done it.
    function drawCue() {
        if (!cue) return
        var stops = cue.path.map(function(c) { var a = cellAt(viewer, c % N, Math.floor(c / N)); return gl.project([a.x, 0.3, a.z]) }), n = stops.length, r = Math.max(13, 0.34 * gl.unit()), length = 650 * n + 500, t = reduced ? length * 0.6 : now % length
        var i = Math.min(n - 1, Math.floor(t / 650)), part = Math.min(1, t / 650 - i), a = stops[Math.max(0, i - 1)], b = stops[i], go = i ? ease(part) : 1
        var x = a.x + (b.x - a.x) * go, y = a.y + (b.y - a.y) * go, press = part > 0.6 ? Math.sin((part - 0.6) / 0.4 * Math.PI) : 0
        if (i) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(32,38,42,.22)'; ctx.stroke() }
        ctx.globalAlpha = t > length - 300 ? Math.max(0, (length - t) / 300) : 1
        if (press) { ctx.beginPath(); ctx.arc(x, y, r * (1 + press * 0.7), 0, 6.283); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(32,38,42,.4)'; ctx.stroke() }
        ctx.beginPath(); ctx.arc(x, y, r * (1 - press * 0.18), 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill()
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke()
        ctx.globalAlpha = 1
    }

    function animate(t, g, who) {
        before = now
        now = Math.max(now, t)
        if (!gl || !gl.glOn()) return
        arrange()
        if (!g.players) return
        var dt = Math.min(100, now - before)
        sync(g, who, dt)
        flow()
        var step = reduced ? 1 : 1 - Math.pow(0.5, dt / 26), jolt = reduced ? 0 : Math.max(0, 1 - (now - shake) / 260) * 0.13
        gl.camera.target[0] += Math.sin(now / 17) * jolt
        gl.camera.target[2] += Math.cos(now / 21) * jolt
        gl.begin()
        var box = canvas.clientWidth + 'x' + canvas.clientHeight
        if (shape !== box) { shape = box; onShape() }
        var f = layout.field
        gl.draw(kit.disc, { pos: [f.x + 0.4, -0.5, f.z + 0.6], stretch: [FIELD[0] + 1.3, 1, FIELD[1] + 1.3], mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.42 })
        gl.draw(kit.fieldAgar, { pos: [f.x, -0.05, f.z] })
        gl.draw(kit.well, { pos: [f.x, -0.03, f.z], stretch: [FIELD[0], 1, FIELD[1]], yaw: viewer ? Math.PI : 0, mode: 5, tex: pools.field.tex, radius: 1 })
        drawDish(0); drawDish(1)
        F.draw(g, now)
        ;[0, 1].forEach(function(p) {
            Object.keys(dishes[p]).forEach(function(id) { var s = dishes[p][id]; s.col += (s.tc - s.col) * step; s.row += (s.tr - s.row) * step; dishSprite(p, s, 1) })
        })
        ghosts = ghosts.filter(function(s) { return now < s.t + s.life })
        ghosts.forEach(function(s) { s.s.col += (s.col - s.s.col) * step; s.s.row += (s.row - s.s.row) * step; dishSprite(s.p, s.s, 0.6 + (1 - (now - s.t) / s.life) * 0.4) })
        drawFx()
        ;[0, 1].forEach(function(p) { var q = group(p); weather(p); gl.draw(kit.dishGlass, { pos: [q.x, 0, q.z], scale: q.k, mode: 3, mul: warmth(g.players[p].heat), alpha: 0.95 }) })
        gl.draw(kit.fieldGlass, { pos: [f.x, 0, f.z], mode: 3, mul: [0.74, 0.83, 0.86], alpha: 0.9 })
        drawLabels()
    }

    // ---------- picking ----------
    // The dish cell under a screen point, -1 between cells, null outside of the dish.
    function pick(clientX, clientY) {
        if (!gl || !layout || !game) return null
        var rect = canvas.getBoundingClientRect(), p = gl.ground(clientX - rect.left, clientY - rect.top, 0.35), g = layout.mine, best = -1, bd = ROW * g.k * 0.62
        if (Math.abs(p.x - g.x) > (DISH[0] + 0.3) * g.k || Math.abs(p.z - g.z) > (DISH[1] + 0.3) * g.k) return null
        for (var c = 0; c < N * N; c++) { var a = cellAt(viewer, c % N, Math.floor(c / N)), d = Math.hypot(p.x - a.x, p.z - a.z); if (d < bd) { bd = d; best = c } }
        return best
    }
    function point(place) {
        var b = canvas.getBoundingClientRect(), a = typeof place === 'number' ? cellAt(viewer, place % N, Math.floor(place / N)) : layout[place], q = gl.project([a.x, 0, a.z])
        return { x: q.x + b.left, y: q.y + b.top }
    }

    window.petriView = {
        init: function(base, over) { canvas = base; labels = over; ctx = over.getContext('2d'); gl = petriGL.create(canvas); build() },
        animate: animate, pick: pick, point: point,
        cue: function(c) { cue = c },
        wide: function() { return !!layout && layout.wide },
        unit: function() { return gl.unit() },
        onShape: function(fn) { onShape = fn },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
