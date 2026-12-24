// Cameras and the laboratory table. While I fill my dish it is close to the eyes; for a fight it slides away and the shared dish
// takes the whole screen. Paint, sparks, words.
// Reads state and events, never changes the game. The contents of the shared dish live in field.js, my dish in bowl.js.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, F = petriField, H = petriHero, L = petriLab, B = petriBowl, MINE = B.MINE, FIELD = 11.1, INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, kit = {}, pools = {}, now = 0, before = 0, box = { w: 1, h: 1 }, wide = false
    var fx = [], seen = 0, clock = -1, shake = -9999, refused = -9999, cue = null, tick = 0, dirty = [0, 0], shape = '', onShape = function() {}
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The camera over the shared dish: where it is, where it wants to be and until when a hand holds it.
    var eye = { x: 0, z: 0, zoom: 1, held: 0, touched: false }, cams = {}, table = null, front = null, mini = null, air = null, land = { n: 72, map: [], rot: null, pixels: null, tex: null }

    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }

    // Drops on their way to my rim, the light over the table, my flask of ice in the hand: { x, y } in CSS pixels, or null.
    var rain = [], lamp = [1, 1, 1], ice = { at: null, armed: false }
    // 0 while my dish is on the table, 1 when only the field is seen.
    var away = 0
    var TONE = { grow: '#0f7a3c', fight: '#c7240f', mold: '#56652a' }, LAMP = { grow: [1.02, 1.01, 0.98], fight: [1.06, 0.99, 0.95], mold: [0.66, 0.74, 0.70] }

    // ---------- layout ----------
    // Two lenses look at the same table: one follows the battle, one is fixed on my dish. Pixels are CSS pixels.
    function arrange(dt) {
        var w = box.w, h = box.h, px, r = MINE + 0.35, area, m, foot = 106, stage = game && game.players ? game.stage : 'grow', go = stage === 'grow' ? 0 : 1, e
        wide = w / h > 1.12
        layout.side = wide && h < 520
        if (layout.side) {
            px = Math.min(w * 0.46 / (r * 2 + 2.8), (h - 72) / (r * 2 * 0.93))
            m = { x: px * r + 14, y: px * r * 0.95 + 6 }
            area = { x: m.x + px * (r + 2.9), y: 0, h: h }
        } else if (wide) {
            px = Math.min(w * 0.47 / (r * 2), (h - foot - 24) / 10.15)
            m = { x: Math.max(px * r + 20, w * 0.245), y: h - foot - px * 6.15 }
            area = { x: m.x + px * r - 10, y: 0, h: h }
        } else {
            px = Math.min((w - 6) / (r * 2), (h - foot - 46 - Math.max(100, h * 0.22)) / 10.15)
            m = { x: w / 2, y: h - foot - px * 6.15 }
            area = { x: 0, y: 46, h: m.y - px * r * 0.88 - 54 }
        }
        area.w = w - area.x
        away += (go - away) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0055))
        if (Math.abs(go - away) < 0.004) away = go
        e = ease(away)
        // The dish leaves downwards, on a wide screen to the left.
        if (wide) m.x -= (m.x + px * (r + 3)) * e; else m.y += h * 0.72 * e
        cams.mine = { target: [0, 0, 0], pitch: 1.16, px: px, x: m.x, y: m.y, lens: 1.9, clear: true }
        var small = wide ? Math.min(20, px * 0.27) : 11
        cams.other = { target: [0, 0, 0], pitch: 1.02, px: small, x: w - small * r - 10, y: small * r + 10 - 220 * e, lens: 1.9 }
        var top = wide ? 0 : 46
        area = { x: area.x * (1 - e), y: area.y + (top - area.y) * e, w: area.w + (w - area.w) * e, h: area.h + (h - top - area.h) * e }
        area.fit = Math.min(area.w / (FIELD * 2 + 1.2), area.h / ((FIELD * 2 + 1.2) * 0.80))
        layout.area = area
        layout.least = Math.min(1, area.h / ((FIELD * 2 + 1.2) * 0.80) / area.fit)
        // The camera works by itself: the whole field while there is peace, the fight from near.
        if (stage !== eye.stage) { eye.stage = stage; eye.touched = false }
        layout.home = stage === 'fight' ? layout.side ? 1.2 : wide ? 1.06 : 1.72 : stage === 'mold' ? wide ? 1.04 : 1.22 : wide ? 1.04 : 0.93
        if (!eye.touched) eye.zoom += (layout.home - eye.zoom) * (eye.fresh ? 1 - Math.exp(-dt * 0.0035) : 1)
        eye.fresh = true
        var slack = FIELD * (1 - 0.92 / Math.max(1, eye.zoom)), zslack = Math.max(slack, FIELD - area.h / (area.fit * eye.zoom) / 2 / 0.80 + 0.6)
        eye.x = Math.max(-slack, Math.min(slack, eye.x)); eye.z = Math.max(-Math.max(0.01, zslack), Math.min(Math.max(0.01, zslack), eye.z))
        cams.table = { target: [eye.x, 0, eye.z], pitch: wide ? 0.88 : 0.94 + 0.12 * e, px: area.fit * eye.zoom, x: area.x + area.w / 2, y: area.y + area.h * (wide ? 0.535 : 0.505), lens: 1.5 }
    }
    var layout = { area: null, home: 1, least: 1 }
    // Table coordinates belong to the first player; the second one sees the table turned around.
    function at(x, z) { var s = viewer ? -1 : 1; return { x: x * s, z: z * s } }
    // A place close to the eye that is seen at this pixel, and the scale that makes one unit `size` pixels there.
    function near(px, py, size) { var along = table.dist * 0.55, p = gl.ground(table, px, py, 0, along); p.k = size * along / table.f; return p }
    function overDish(p, c) { var s = p === viewer ? front : mini, q = gl.project(s, [c.x, 0.3, c.z]); return near(q.x, q.y, s.cam.px) }

    // The camera drifts to the battle by itself. A drag or a pinch takes it over for a while.
    function follow(dt) {
        if (now < eye.held) return
        var f = game.stage === 'fight' && F.front(game) || { x: 0, z: 0 }, soft = 1 - Math.exp(-dt * 0.0016), room = 1 - layout.least / eye.zoom
        eye.x += (f.x * Math.min(1, room * 2.2) - eye.x) * soft; eye.z += (f.z * Math.min(1, room * 2.2) - eye.z) * soft
    }
    function pan(x, y, dx, dy) {
        if (game.stage === 'grow') return
        var a = gl.ground(table, x, y, 0), b = gl.ground(table, x + dx, y + dy, 0)
        eye.x += a.x - b.x; eye.z += a.z - b.z; eye.held = now + 5000
    }
    function zoom(x, y, k) {
        if (game.stage === 'grow') return
        var a = gl.ground(table, x, y, 0), z = Math.max(layout.least * 0.92, Math.min(3.6, eye.zoom * k)), r = 1 - eye.zoom / z
        eye.x += (a.x - eye.x) * r; eye.z += (a.z - eye.z) * r; eye.zoom = z; eye.touched = true; eye.held = now + 5000
    }

    // ---------- paint and land ----------
    function feedDish(p) {
        var drops = []
        game.players[p].cells.forEach(function(t, i) { if (t) drops.push({ uv: B.uv(i), c: M.tint(t.c), r: 0.10 + Math.log2(t.v) * 0.014 }) })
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
    // Where mold has eaten the jelly away. The border creeps like a stain.
    function survey() {
        land.rot = new Float32Array(land.n * land.n); land.pixels = new Uint8Array(land.n * land.n * 4); land.map = []
        for (var j = 0; j < land.n; j++) for (var i = 0; i < land.n; i++) {
            var x = ((i + 0.5) / land.n * 2 - 1) * FIELD, z = ((j + 0.5) / land.n * 2 - 1) * FIELD, best = -1, bd = C.hex * C.hex * 1.1
            petriRules.CELLS.forEach(function(c, id) { var d = (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z); if (d < bd) { bd = d; best = id } })
            land.map.push(best)
        }
    }
    function spread(dt) {
        var k = 1 - Math.exp(-dt * 0.004)
        for (var i = 0; i < land.map.length; i++) {
            var t = land.map[i] < 0 ? null : game.tiles[land.map[i]]
            land.rot[i] += ((t ? t.mold : 0) - land.rot[i]) * k
            land.pixels[i * 4] = 128; land.pixels[i * 4 + 1] = land.rot[i] * 255; land.pixels[i * 4 + 3] = 255
        }
        gl.upload(land.tex, land.n, land.pixels)
    }

    function build() {
        ;[['field', 112], ['dish0', 56], ['dish1', 32]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() }; pools[x[0]].sim.target(function() { return [0.95, 0.95, 0.95, 0, 0.0042] }) })
        kit = L.init(gl, FIELD, MINE)
        kit.mother0 = gl.mesh(M.mother(0)); kit.mother1 = gl.mesh(M.mother(1))
        land.tex = gl.texture()
        H.init(gl)
        petriBar.init(gl, kit)
        B.init({
            gl: gl, kit: kit, reduced: reduced, burst: function(x, z, colour, count, power) { burst(x, z, colour, count, power, 'mine') }, word: function(text, x, z, life) { word(text, x, z, INK, life, true, true) },
            from: function(i) { return petriBar.place(i, layout.side) }, over: overDish, where: F.where, own: function() { return land.tex }, ink: function(p) { return pools['dish' + p].tex },
            paint: function(p, uv, colour, radius) { pools['dish' + p].sim.splat(uv[0], uv[1], colour, 0.95, radius, reduced ? 0 : 1.4); dirty[p] = dirty[p] || now + 60 },
            flying: function(c) { return rain.filter(function(s) { return s.c === c }).length }
        })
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
    function word(text, x, z, colour, life, big, mine) { if (big || fx.filter(function(f) { return f.text }).length < 5) fx.push({ text: text, x: x, z: z, t: now, life: life, colour: colour, big: big, mine: mine }) }

    function drops(e, x, z, list, wait) { var q = at(x, z); list.forEach(function(c, i) { rain.push({ x: q.x, z: q.z, c: c, t: now + wait + i * 90 }) }) }
    function play(e) {
        B.play(e)
        if (e.kind === 'send') {
            // Everybody jumps from the dish to the field; helpers fall from the sky.
            F.launch(e.unit, e.cell < 0 ? { x: (noise(e.id) - 0.5) * 6, y: 11, z: 0, k: 1 } : overDish(e.o, B.at(e.cell)), now + (e.cell < 0 ? 0 : noise(e.id) * 160))
            if (e.o === viewer && e.id % 4 === 0) petriSound.play('fly', e.id)
        }
        if (e.kind === 'stage') {
            if (e.key !== 'grow') word({ fight: 'ДРАКА!', mold: 'ПРОТУХЛО!' }[e.key], 0, 0, TONE[e.key], 1300, true)
            petriSound.play({ grow: 'cheer', fight: 'fly', mold: 'burp' }[e.key], e.id)
        }
        // Drops fly to my dish: from every eaten hex, and from my mother when she cries.
        if (e.kind === 'gain' && e.o === viewer) drops(e, game.tiles[e.tile].x, game.tiles[e.tile].z, [e.c], 0)
        if (e.kind === 'leap' && e.o !== viewer) drops(e, game.tiles[game.bases[viewer]].x, game.tiles[game.bases[viewer]].z, e.tears, 900)
        F.play(e, game, now)
    }

    // ---------- state to sprites ----------
    function sync(g, who, dt) {
        // A new match starts its clock again.
        if (g.time < clock || who !== viewer || !game) { F.reset(); B.reset(); fx = []; rain = []; petriBar.reset(); seen = g.time < 1 ? 0 : g.eventId; dirty = [1, 1]; eye.x = 0; eye.z = 0; eye.held = 0 }
        game = g; viewer = who; clock = g.time
        B.sync(g, who, now)
        g.events.forEach(function(e) {
            if (e.id <= seen) return
            seen = e.id
            if (e.o !== undefined && (e.kind === 'sprout' || e.kind === 'move')) dirty[e.o] = dirty[e.o] || now + 60
            play(e)
        })
        B.sync(g, who, now)
        F.sync(g, now, dt)
    }

    function drawRain() {
        var end = null
        rain = rain.filter(function(s) { return now < s.t + 700 })
        rain.forEach(function(s) {
            var k = Math.max(0, (now - s.t) / 700), f = ease(k)
            if (!k) return
            if (!end) { var q = away > 0.5 ? { x: box.w * 0.5, y: box.h + 10 } : gl.project(front, [0, 0.95, MINE]); end = near(q.x, q.y, away > 0.5 ? 34 : front.cam.px) }
            gl.body(kit.drop, { pos: [s.x + (end.x - s.x) * f, 0.4 + (end.y - 0.4) * f + Math.sin(f * Math.PI) * 2.2, s.z + (end.z - s.z) * f], scale: 0.26 * (1 + (end.k * 0.8 - 1) * f), stretch: [0.9, 1.15, 0.9], mul: M.tint(s.c), over: true })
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
            var k = (now - f.t) / f.life, q = gl.project(f.mine ? front : table, [f.x, 1.3, f.z]), px = Math.max(f.big ? 22 : 14, f.big ? Math.min(46, 0.085 * Math.min(box.w, box.h)) : 0.42 * cams.table.px), pop = reduced ? 1 : back(Math.min(1, k * 7)), a = f.mine ? { x: 0, y: 0, h: box.h } : layout.area
            ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
            ctx.font = '400 ' + px * pop + 'px Russo, sans-serif'
            var half = ctx.measureText(f.text).width / 2 + 8, x = Math.max(Math.min(a.x, box.w - half * 2) + half, Math.min(box.w - half, q.x)), y = Math.max(a.y + 20, Math.min(a.y + a.h - 10, q.y)) - (reduced ? 0 : ease(k * 1.6) * 30)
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
        var stops = cue.path.map(function(c) { return gl.project(cue.field ? table : front, [c[0], 0.5, c[1]]) }), n = stops.length, r = cue.field ? 20 : Math.max(14, 0.38 * cams.mine.px), length = 650 * n + 500, t = reduced ? length * 0.6 : now % length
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
        var rect = canvas.getBoundingClientRect(), dt = Math.min(100, now - before), blank = land.blank
        if (!blank) { blank = new Uint8Array(land.n * land.n * 4).fill(128).map(function(v, i) { return i % 4 === 1 ? 0 : v }); land.blank = blank; gl.upload(land.tex, land.n, blank) }
        box = { w: rect.width || 1, h: rect.height || 1 }
        gl.begin()
        gl.scene(petriTitle.camera(box.w, box.h), { at: [0, 0, 0], radius: petriTitle.radius + 0.9, map: 'field' })
        if (tick++ % 2) { pools.field.sim.step(reduced); gl.upload(pools.field.tex, pools.field.sim.n, pools.field.sim.pixels) }
        fx = fx.filter(function(f) { return now < f.t + f.life })
        petriTitle.draw(now, dt, pools.field.tex, land.tex)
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
        arrange(dt)
        // The first frame has no cameras yet, and events already need them.
        var want = LAMP[g.phase === 'over' ? 'grow' : g.stage]
        lamp = lamp.map(function(v, i) { return v + (want[i] - v) * Math.min(1, dt * 0.002) })
        gl.mood(lamp)
        var jolt = reduced ? 0 : Math.max(0, 1 - (now - shake) / 300) * 0.16
        cams.table.target = [eye.x + Math.sin(now / 17) * jolt, 0, eye.z + Math.cos(now / 21) * jolt]
        var reach = Math.min(FIELD + 1.5, Math.max(layout.area.w, layout.area.h / 0.7) / cams.table.px * 0.62 + 1.5)
        table = gl.scene(cams.table, { at: reach > FIELD ? [0, 0, 0] : [eye.x, 0, eye.z], radius: reach, map: 'field' })
        var field = table
        mini = gl.scene(cams.other, {})
        var no = reduced ? 0 : Math.max(0, 1 - (now - refused) / 420)
        cams.mine.x += Math.sin(now / 22) * no * 5
        front = gl.scene(cams.mine, { at: [0, 0, 0], radius: MINE + (layout.side ? 3.4 : 2.3), map: 'dish' })
        air = gl.scene(cams.table, { like: field })
        sync(g, who, dt)
        follow(dt)
        flow()
        spread(dt)
        fx = fx.filter(function(f) { return now < f.t + f.life })
        B.glide(reduced ? 1 : 1 - Math.pow(0.5, dt / 34))

        gl.on(field)
        gl.steel({ pos: [0, -0.56, 0], set: { uSize: 70, uFeet: [0, 0, FIELD + 0.2, 0, 15.6, 3.2, 1.95, 0, 13.6, 8.6, 2.0, 0], uHue: [1, 0.96, 0.88, 0.9, 1, 1.05, 0.9, 1, 1.05] } })
        gl.agar({ pos: [0, 0, 0], ink: pools.field.tex, own: land.tex, set: { uSize: FIELD + 0.03, uDish: 0, uFlip: viewer ? -1 : 1, uHex: C.hex, uStep: 1, uAlarm: 0, uJelly: [0.93, 0.74, 0.42], uGlow: [0, 0, 0] } })
        L.props()
        F.draw(g, now)
        drawFx('table')
        gl.glass(kit.fieldDish, { pos: [0, 0, 0], mul: [0.82, 0.92, 0.95], wet: 0.5, lip: 1.15 })
        F.plates(g, now)
        gl.on(mini); B.draw(1 - viewer, dt)
        gl.on(front); B.draw(viewer, dt); B.drawBeads(dt); if (g.stage === 'grow' && !g.players[viewer].ready) petriBar.draw(g.players[viewer], now, reduced, layout.side); drawFx('mine')
        gl.on(air); if (g.stage === 'grow') B.drawHome(); drawRain(); drawIce(); F.drawAir(g, now)
        gl.show()
        drawLabels()
        var key = box.w + 'x' + box.h + (away === 0 ? 'desk' : '')
        if (shape !== key) { shape = key; onShape() }
    }

    // My flask of ice waits in the corner of the screen, near the thumb, until it is thrown; it can be dragged to the field.
    function shelf() { return { x: box.w - (wide ? 76 : 56), y: box.h - (wide ? 70 : 62) } }
    function drawIce() {
        if (game.stage !== 'fight' || game.players[viewer].ice < 1 || game.over || away < 0.9) return
        var q = ice.at || shelf(), p = near(q.x, q.y + (ice.at ? -14 : 0), ice.armed ? 88 : 74), o = { pos: [p.x, p.y, p.z], scale: p.k, roll: reduced ? 0 : Math.sin(now / (ice.armed ? 70 : 260)) * 0.14, lean: 0.25 }
        gl.body(kit.liquid, Object.assign({ stretch: [1, 0.8, 1], mul: [0.45, 0.80, 1] }, o)); gl.glass(kit.beaker, Object.assign({ mul: [0.85, 0.94, 0.97] }, o))
    }

    // ---------- picking ----------
    // The place of the field under a screen point, in the coordinates of the game.
    function spot(clientX, clientY) {
        if (!gl || !table || !game) return null
        var r = canvas.getBoundingClientRect(), a = layout.area, x = clientX - r.left, y = clientY - r.top, p
        // While my dish is on the table only the free part of the picture belongs to the field.
        if (x < a.x || y < a.y || y > a.y + a.h) return null
        p = gl.ground(table, x, y, 0.3)
        return Math.hypot(p.x, p.z) < FIELD + 0.6 ? at(p.x, p.z) : null
    }
    // The same place in the scene of my dish.
    function dish(clientX, clientY) { var r = canvas.getBoundingClientRect(), p = gl.ground(front, clientX - r.left, clientY - r.top, 0.3); return { x: p.x, z: p.z, cell: B.cellOf(p.x, p.z) } }
    // Where words and buttons stand.
    function point(place) {
        var b = canvas.getBoundingClientRect(), m = cams.mine, r = m.px * (MINE + 0.3), q
        // The foot of a sample; its button covers the sample above.
        if (typeof place === 'number') { var a = petriBar.place(place, layout.side); q = gl.project(front, [a[0], 0, a[1] + 1.0]) }
        else if (place === 'fight') q = { x: m.x, y: box.h - 33 }
        else if (place === 'ice') q = shelf()
        // A phone on its side has no room above the dish: words go to the bottom of the field.
        else if (place === 'hint' && layout.side) q = { x: layout.area.x + layout.area.w / 2, y: box.h - 28 }
        else if (place === 'field') q = { x: box.w / 2, y: wide ? 82 : 92 }
        else if (place === 'clock' && layout.side && game.stage === 'grow') q = { x: layout.area.x + 80, y: 30 }
        else if (place === 'clock') q = { x: box.w / 2, y: 32 }
        else q = wide ? { x: m.x, y: Math.max(26, m.y - r * 0.92 - 4) } : { x: m.x, y: m.y - r * 0.92 + 37 }
        return { x: q.x + b.left, y: q.y + b.top }
    }

    window.petriView = {
        init: function(base, over) { canvas = base; labels = over; ctx = over.getContext('2d'); gl = petriGL.create(canvas); build() },
        animate: animate, spot: spot, refuse: function(i, mask) { refused = now; petriBar.refuse(i, now); B.thirst(mask) }, point: point, side: function() { return !!layout.side },
        ready: function() { return !!front }, dish: dish, lift: B.lift, drop: B.drop,
        carry: function(clientX, clientY) { var p = dish(clientX, clientY); B.carry(p.x, p.z) },
        // The flask of ice in the hand, in page pixels, or back on its place.
        hold: function(clientX, clientY, armed) { var r = canvas.getBoundingClientRect(); ice.at = clientX === null ? null : { x: clientX - r.left, y: clientY - r.top }; ice.armed = !!armed },
        // Whether my dish is on the table and does not move.
        desk: function() { return away === 0 }, pan: pan, zoom: zoom,
        cue: function(c) { cue = c },
        wide: function() { return wide },
        unit: function() { return cams.mine ? cams.mine.px : 40 },
        onShape: function(fn) { onShape = fn },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
