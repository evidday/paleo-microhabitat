// Cameras and the laboratory table. One thing at a time fills the screen: the shop, my dish, or the shared dish. Also paint, sparks
// and the glass of drops.
// Reads state and events, never changes the game. The contents of the shared dish live in field.js, my dish in bowl.js.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, F = petriField, H = petriHero, L = petriLab, B = petriBowl, MINE = B.MINE, FIELD = 11.1, INK = '#20262a'
    var gl = null, canvas, labels, ctx, game = null, viewer = 0, kit = {}, pools = {}, now = 0, before = 0, box = { w: 1, h: 1 }, wide = false
    var fx = [], seen = 0, clock = -1, shake = -9999, refused = -9999, poor = -9999, cue = null, tick = 0, dirty = 0, shape = '', onShape = function() {}
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The camera over the shared dish: where it is, where it wants to be and until when a hand holds it.
    var eye = { x: 0, z: 0, zoom: 1, held: 0, touched: false }, cams = {}, table = null, front = null, shop = null, cup = null, air = null, land = { n: 72, rot: null, pixels: null, tex: null }

    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }

    // Drops on their way to my glass { x, z, n: how many, t }, how full the glass is, the light over the table, the height of the shelf.
    var rain = [], level = 0, lamp = [1, 1, 1], SHELF = 6.1
    // `away` is 0 at home and 1 at the shared dish, `open` is 0 in the shop and 1 at my dish.
    var away = 0, open = 0
    var LAMP = { grow: [1.02, 1.01, 0.98], aim: [1.02, 1.01, 0.98], fight: [1.04, 1.0, 0.97], mold: [0.72, 0.80, 0.74] }

    // ---------- layout ----------
    // Every screen has its own lens. Between two steps one slides out and the next one comes. Pixels are CSS pixels.
    function slide(value, goal, dt) { value += (goal - value) * (reduced ? 1 : 1 - Math.exp(-dt * 0.0065)); return Math.abs(goal - value) < 0.006 ? goal : value }
    function arrange(dt) {
        var w = box.w, h = box.h, r = MINE + 0.35, stage = game && game.players ? game.stage : 'grow', step = game && game.players ? game.players[viewer].step : 'pick'
        var goal = stage === 'grow' ? 0 : 1, wish = goal || step === 'dish' || step === 'ready' ? 1 : 0, head, foot, room, small, big, shelf, k, e, high
        wide = w / h > 1.12
        layout.side = wide && h < 520
        head = layout.side ? 78 : wide ? 118 : 112; foot = layout.side ? 58 : wide ? 92 : 84; room = h - head - foot
        away = slide(away, goal, dt)
        // Nobody sees my home during a fight, so it changes there at once.
        open = away === 1 ? wish : slide(open, wish, dt)
        layout.still = away === goal && open === wish
        e = ease(away); k = ease(open)
        big = { px: Math.min((w - 10) / (r * 2 + 0.2), room / (r * 1.98)), x: w / 2, y: head + room * 0.5 }
        if (wide) {
            small = { px: Math.min(w * 0.27 / (r * 2), room / (r * 2.1)), x: w * 0.19, y: head + room * 0.5 }
            shelf = { px: Math.min(w * 0.56 / (petriBar.GAP * 3), room / SHELF, 112), x: w * 0.66 }
            shelf.y = head + (room - SHELF * shelf.px) / 2 + shelf.px * 2.68
        } else {
            // The shelf takes the whole width; the dish has the rest of the height.
            shelf = { px: Math.min((w - 10) / (petriBar.GAP * 3), room * 0.73 / SHELF), x: w / 2 }
            high = Math.min(room - SHELF * shelf.px - 8, w * 0.72)
            small = { px: high / (r * 1.98), x: w / 2, y: head + high * 0.5 }
            shelf.y = head + high + (room - high - SHELF * shelf.px) / 2 + shelf.px * 2.68
        }
        cams.mine = { target: [0, 0, 0], pitch: 1.16, px: small.px + (big.px - small.px) * k, x: small.x + (big.x - small.x) * k, y: small.y + (big.y - small.y) * k + h * 1.2 * e, lens: 1.9, clear: true }
        cams.shop = { target: [0, 0, 0], pitch: 1.16, px: shelf.px, x: shelf.x + (wide ? w * k : 0), y: shelf.y + (wide ? 0 : h * k) + h * 1.2 * e, lens: 2.4 }
        var q = glass()
        cams.cup = { target: [0, 0, 0], pitch: 1.05, px: 50, x: q.x, y: q.y + 19, lens: 2.4 }
        var top = layout.side ? 30 : wide ? 44 : 64, area = { x: 0, y: top, w: w, h: h - top }
        area.fit = Math.min(area.w / (FIELD * 2 + 1.2), area.h / ((FIELD * 2 + 1.2) * 0.80))
        layout.area = area
        layout.least = 1
        // The camera works by itself: the whole field while I choose, the fight from near.
        if (stage !== eye.stage) { eye.stage = stage; eye.touched = false }
        layout.home = stage === 'fight' ? layout.side ? 1.04 : wide ? 0.95 : 1.5 : wide ? 0.91 : 1.33
        if (!eye.touched) eye.zoom += (layout.home - eye.zoom) * (eye.fresh ? 1 - Math.exp(-dt * 0.0035) : 1)
        eye.fresh = true
        var slack = FIELD * (1 - 0.92 / Math.max(1, eye.zoom)), zslack = Math.max(slack, FIELD - area.h / (area.fit * eye.zoom) / 2 / 0.80 + 0.6)
        eye.x = Math.max(-slack, Math.min(slack, eye.x)); eye.z = Math.max(-Math.max(0.01, zslack), Math.min(Math.max(0.01, zslack), eye.z))
        // At home the camera looks at the clean steel in front of the shared dish.
        eye.home = (1 - e) * 46
        cams.table = { target: [eye.x, 0, eye.z + eye.home], pitch: wide ? 0.88 : 1.02, px: area.fit * eye.zoom, x: area.x + area.w / 2, y: area.y + area.h * (wide ? 0.455 : 0.49), lens: 1.5 }
    }
    var layout = { area: null, home: 1, least: 1, still: true }
    // Table coordinates belong to the first player; the second one sees the table turned around.
    function at(x, z) { var s = viewer ? -1 : 1; return { x: x * s, z: z * s } }
    // A place close to the eye that is seen at this pixel, and the scale that makes one unit `size` pixels there.
    function near(px, py, size) { var along = table.dist * 0.55, p = gl.ground(table, px, py, 0, along); p.k = size * along / table.f; return p }
    function overDish(c) { var q = gl.project(front, [c.x, 0.3, c.z]); return near(q.x, q.y, front.cam.px) }

    // The camera drifts to the battle by itself. A drag or a pinch takes it over for a while.
    function follow(dt) {
        if (now < eye.held) return
        var f = game.stage === 'fight' && F.front(game) || { x: 0, z: 0 }, soft = 1 - Math.exp(-dt * 0.0016), room = 1 - layout.least / eye.zoom
        eye.x += (f.x * Math.min(1, room * 2.2) * (wide ? 1 : 0.2) - eye.x) * soft; eye.z += (f.z * Math.min(1, room * 2.2) - eye.z) * soft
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
    function feedDish() {
        var drops = []
        game.players[viewer].cells.forEach(function(t, i) { if (t) drops.push({ uv: B.uv(i), c: M.tint(t.c), r: 0.10 + Math.log2(t.v) * 0.014 }) })
        pools.dish.sim.target(function(x, y) {
            var out = [0.95, 0.95, 0.95, 0, 0.012]
            drops.forEach(function(d) { var dx = d.uv[0] - x, dy = d.uv[1] - y; if (dx * dx + dy * dy < d.r * d.r) out = [d.c[0], d.c[1], d.c[2], 0.85, 0.05] })
            return out
        })
    }
    function stain(x, z, colour, amount, radius, push) { var s = viewer ? -1 : 1; pools.field.sim.splat(x * s / FIELD * 0.5 + 0.5, z * s / FIELD * 0.5 + 0.5, colour, amount, radius, reduced ? 0 : push) }
    function flow() {
        // Only the dish on the screen is alive, so phones solve one of them per frame.
        var key = away === 0 || away < 1 && tick++ % 2 ? 'dish' : 'field'
        pools[key].sim.step(reduced); gl.upload(pools[key].tex, pools[key].sim.n, pools[key].sim.pixels)
        if (dirty && now > dirty) { dirty = 0; feedDish() }
    }
    // Mold darkens the jelly around itself. The stain creeps after it.
    function spread(dt) {
        var k = 1 - Math.exp(-dt * 0.004), n = land.n, lumps = game.units.filter(function(u) { return u.o === 2 }).map(function(u) { var r = 1.1 + Math.log2(Math.max(1, u.v)) * 0.28; return [u.x, u.z, r * r] })
        if (!land.rot) { land.rot = new Float32Array(n * n); land.pixels = new Uint8Array(n * n * 4) }
        for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
            var x = ((i + 0.5) / n * 2 - 1) * FIELD, z = ((j + 0.5) / n * 2 - 1) * FIELD, bad = 0, q = i + j * n
            for (var l = 0; l < lumps.length; l++) { var dx = lumps[l][0] - x, dz = lumps[l][1] - z; if (dx * dx + dz * dz < lumps[l][2]) bad = 1 }
            land.rot[q] += (bad - land.rot[q]) * k
            land.pixels[q * 4] = 128; land.pixels[q * 4 + 1] = land.rot[q] * 255; land.pixels[q * 4 + 3] = 255
        }
        gl.upload(land.tex, n, land.pixels)
    }

    function build() {
        ;[['field', 112], ['dish', 56]].forEach(function(x) { pools[x[0]] = { sim: petriFluid.create(x[1]), tex: gl.texture() }; pools[x[0]].sim.target(function() { return [0.95, 0.95, 0.95, 0, 0.0042] }) })
        kit = L.init(gl, FIELD, MINE)
        kit.mother0 = gl.mesh(M.mother(0)); kit.mother1 = gl.mesh(M.mother(1))
        land.tex = gl.texture()
        H.init(gl)
        petriBar.init(gl, kit)
        B.init({
            gl: gl, kit: kit, reduced: reduced, burst: function(x, z, colour, count, power) { burst(x, z, colour, count, power, 'mine') }, own: function() { return land.tex }, ink: function() { return pools.dish.tex },
            // Where a sample of the shop is, seen from my dish, and how much bigger it looks there.
            from: function(i) { var a = petriBar.place(i), q = gl.project(shop, [a[0], 0.2, a[1]]), p = gl.ground(front, q.x, q.y, 0.2); return { x: p.x, z: p.z, k: shop.cam.px / front.cam.px * 1.2 } },
            pour: function(x, z, n) { var q = overDish({ x: x, z: z }); drops(q.x, q.y, q.z, n, 0) },
            paint: function(uv, colour, radius) { pools.dish.sim.splat(uv[0], uv[1], colour, 0.95, radius, reduced ? 0 : 1.4); dirty = dirty || now + 60 }
        })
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

    // Many drops fly as a dozen bigger ones.
    function drops(x, y, z, n, wait) { for (var i = 0, all = Math.min(12, n); i < all; i++) rain.push({ x: x, y: y, z: z, n: Math.floor(n * (i + 1) / all) - Math.floor(n * i / all), t: now + wait + i * 55 }) }
    function play(e) {
        B.play(e)
        if (e.kind === 'send') {
            // My squad jumps out of my dish, the rival's one comes over the far rim.
            F.launch(e.unit, e.o === viewer ? overDish(B.at(e.cell)) : { x: (noise(e.id) - 0.5) * 8, y: 4, z: -FIELD - 8, k: 1 }, now + 120 + noise(e.id) * 260)
            if (e.o === viewer && e.id % 4 === 0) petriSound.play('fly', e.id)
        }
        if (e.kind === 'stage') {
            petriSound.play({ grow: 'cheer', aim: 'fly', fight: 'cheer', mold: 'burp' }[e.key], e.id)
            // The drops of a new round pour from above.
            if (e.key === 'grow' && game.round) { var up = near(box.w / 2, -30, 40); drops(up.x, up.y, up.z, Math.round((C.drops.round + C.drops.more * game.round) * petriRules.share(game, viewer)), 500) }
        }
        // Drops fly to my glass: from the pools, and from my mother when she cries.
        if (e.kind === 'gain' && e.o === viewer) { var q = at(e.x, e.z); drops(q.x, 0.4, q.z, e.n, 0) }
        if (e.kind === 'leap' && e.o !== viewer) { var m = game.tiles[game.bases[viewer]], c = at(m.x, m.z); drops(c.x, 1, c.z, e.tears, 900) }
        F.play(e, game, now)
    }

    // ---------- state to sprites ----------
    function sync(g, who, dt) {
        // A new match starts its clock again.
        if (g.time < clock || who !== viewer || !game) { F.reset(); B.reset(); fx = []; rain = []; petriBar.reset(); seen = g.time < 1 ? 0 : g.eventId; dirty = 1; eye.x = 0; eye.z = 0; eye.held = 0 }
        game = g; viewer = who; clock = g.time
        B.sync(g, who, now)
        g.events.forEach(function(e) {
            if (e.id <= seen) return
            seen = e.id
            if (e.o === viewer && ['buy', 'fuse', 'sell', 'spoil'].indexOf(e.kind) >= 0) dirty = dirty || now + 60
            play(e)
        })
        B.sync(g, who, now)
        F.sync(g, now, dt)
    }

    // A drop on its way makes the number smaller until it falls into the glass.
    function flying() { return rain.reduce(function(s, d) { return s + d.n }, 0) }
    function drawRain() {
        var q = glass(), end = near(q.x, q.y - 18, 40)
        rain = rain.filter(function(s) { if (now < s.t + 640) return true; if (s.n) level += 0.03; return false })
        rain.forEach(function(s) {
            var k = Math.max(0, (now - s.t) / 640), f = ease(k)
            if (!k) return
            gl.body(kit.drop, { pos: [s.x + (end.x - s.x) * f, s.y + (end.y - s.y) * f + Math.sin(f * Math.PI) * 1.6 * (1 - f), s.z + (end.z - s.z) * f], scale: (0.24 + Math.min(4, s.n) * 0.05) * (1 + (end.k - 1) * f), stretch: [0.9, 1.15, 0.9], mul: petriBar.DROP, over: true })
        })
    }
    // My glass of drops stands in the corner of the screen all the time. Its number is written by ui.js.
    function glass() { return { x: wide && !layout.side ? box.w / 2 - 170 : 50, y: box.h - (layout.side ? 32 : 36) } }
    function drawGlass() {
        var have = Math.max(0, game.players[viewer].drops - flying()), no = reduced ? 0 : Math.max(0, 1 - (now - poor) / 420), o = { pos: [0, 0, 0], scale: 1, roll: Math.sin(now / 24) * no * 0.16 }
        level += (Math.min(1, have / 40) - level) * 0.08
        if (have) gl.body(kit.liquid, Object.assign({ stretch: [1, 0.15 + 0.80 * level, 1], mul: petriBar.DROP }, o))
        gl.glass(kit.beaker, Object.assign({ mul: [0.85, 0.94, 0.97] }, o))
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
        // Words belong to the shared dish and wait for it.
        if (away === 1) fx.forEach(function(f) {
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
        if (!cue || !layout.still) return
        var stops = cue.path.map(function(c) { return gl.project({ field: table, shop: shop, dish: front }[cue.on], [c[0], 0.5, c[1]]) }), n = stops.length, r = cue.on === 'dish' ? Math.max(14, 0.34 * cams.mine.px) : 20, length = 650 * n + 500, t = reduced ? length * 0.6 : now % length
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
        cams.table.target = [eye.x + Math.sin(now / 17) * jolt, 0, eye.z + eye.home + Math.cos(now / 21) * jolt]
        var reach = Math.min(FIELD + 1.5, Math.max(layout.area.w, layout.area.h / 0.7) / cams.table.px * 0.62 + 1.5)
        table = gl.scene(cams.table, { at: reach > FIELD ? [0, 0, eye.home] : [eye.x, 0, eye.z + eye.home], radius: reach, map: 'field' })
        var field = table
        var no = reduced ? 0 : Math.max(0, 1 - (now - refused) / 420)
        cams.shop.x += Math.sin(now / 22) * no * 4
        front = gl.scene(cams.mine, { at: [0, 0, 0], radius: MINE + 0.6, map: 'dish' })
        shop = gl.scene(cams.shop, {})
        cup = gl.scene(cams.cup, {})
        air = gl.scene(cams.table, { like: field })
        sync(g, who, dt)
        follow(dt)
        flow()
        spread(dt)
        fx = fx.filter(function(f) { return now < f.t + f.life })
        B.glide(reduced ? 1 : 1 - Math.pow(0.5, dt / 34))

        gl.on(field)
        gl.steel({ pos: [0, -0.56, 0], set: { uSize: 70, uFeet: [0, 0, FIELD + 0.2, 0, 15.6, 3.2, 1.95, 0, 13.6, 8.6, 2.0, 0], uHue: [1, 0.96, 0.88, 0.9, 1, 1.05, 0.9, 1, 1.05] } })
        // What is not on the screen is not drawn.
        if (away > 0) {
            gl.agar({ pos: [0, 0, 0], ink: pools.field.tex, own: land.tex, set: { uSize: FIELD + 0.03, uDish: 0, uFlip: viewer ? -1 : 1, uHex: C.hex, uStep: 1, uAlarm: 0, uJelly: [0.93, 0.74, 0.42], uGlow: [0, 0, 0] } })
            L.props()
            F.draw(g, now)
            drawFx('table')
            gl.glass(kit.fieldDish, { pos: [0, 0, 0], mul: [0.82, 0.92, 0.95], wet: 0.5, lip: 1.15 })
            F.plates(g, now)
        }
        if (away < 1) { gl.on(front); B.draw(dt); drawFx('mine') }
        if (away < 1 && open < 1) { gl.on(shop); petriBar.draw(g.players[viewer], now, reduced) }
        gl.on(cup); drawGlass()
        gl.on(air); if (away > 0) F.drawAir(g, now); drawRain()
        gl.show()
        drawLabels()
        var key = box.w + 'x' + box.h + (layout.still ? 'still' : '')
        if (shape !== key) { shape = key; onShape() }
    }

    // ---------- picking ----------
    // The place of the field under a screen point, in the coordinates of the game.
    function spot(clientX, clientY) {
        if (!gl || !table || !game) return null
        var r = canvas.getBoundingClientRect(), a = layout.area, x = clientX - r.left, y = clientY - r.top, p
        if (away < 1 || y < a.y) return null
        p = gl.ground(table, x, y, 0.3)
        return Math.hypot(p.x, p.z) < FIELD + 0.6 ? at(p.x, p.z) : null
    }
    // The same place in the scene of my dish.
    function dish(clientX, clientY) { var r = canvas.getBoundingClientRect(), p = gl.ground(front, clientX - r.left, clientY - r.top, 0.3); return { x: p.x, z: p.z, cell: B.cellOf(p.x, p.z) } }
    // A place of my dish in page pixels.
    function cell(i) { var b = canvas.getBoundingClientRect(), a = B.at(i), q = gl.project(front, [a.x, 0.3, a.z]); return { x: q.x + b.left, y: q.y + b.top } }
    // Where words and buttons stand.
    function point(place) {
        var b = canvas.getBoundingClientRect(), q, a
        // The top of a sample; its button covers the sample and the words under it. The sixth place of the shelf is a button for new ones.
        if (typeof place === 'number') { a = petriBar.place(place, game.players[viewer].step === 'gift'); q = gl.project(shop, [a[0], 0, a[1]]); q.y -= place === 5 ? 0 : cams.shop.px * 1.12 }
        else if (place === 'glass') q = glass()
        else if (place === 'say') q = layout.side && game.stage !== 'grow' ? { x: box.w - 10, y: box.h - 26 } : { x: box.w / 2, y: layout.side ? 63 : 92 }
        else q = { x: box.w / 2, y: layout.side ? 24 : 34 }
        return { x: q.x + b.left, y: q.y + b.top }
    }

    window.petriView = {
        init: function(base, over) { canvas = base; labels = over; ctx = over.getContext('2d'); gl = petriGL.create(canvas); build() },
        animate: animate, spot: spot, refuse: function(i, dry) { refused = now; petriBar.refuse(i, now); if (dry) poor = now }, point: point,
        ready: function() { return !!front }, dish: dish, cell: cell, flying: flying, lift: B.lift, choose: B.choose, held: B.held, drop: B.drop,
        carry: function(clientX, clientY) { var p = dish(clientX, clientY); B.carry(p.x, p.z) },
        // Whether the screen of this step has come and stands still.
        still: function() { return !!layout.still }, pan: pan, zoom: zoom,
        cue: function(c) { cue = c },
        side: function() { return !!layout.side },
        unit: function() { return cams.mine ? cams.mine.px : 40 }, sample: function() { return cams.shop ? cams.shop.px : 40 },
        onShape: function(fn) { onShape = fn },
        dispose: function() { if (gl) gl.dispose(); gl = null }
    }
})()
