// The shared dish on screen: hexes with colonies, marching mushrooms, mothers, vials. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, INK = '#20262a', HEX = C.hex * 0.95
    var gl, kit, env, reduced, units = {}, thrown = [], shots = [], waves = [], tiles = {}, vials = {}, mothers = [{}, {}], stain = 0
    // Sides are cream and charcoal; bright colours are left to species.
    var FILL = [[1, 1, 1], [0.24, 0.26, 0.32]], PLATE = ['#ffffff', '#2b2f3a'], TEXT = [INK, '#ffffff']
    var SURPRISE = { rain: 'ГРИБНОЙ ДОЖДЬ!', double: 'МЕЛКИЕ УДВОИЛИСЬ!', giant: 'ГИГАНТ!', clone: 'КЛОН!', frost: 'ЗАМОРОЗКА!', rainbow: 'РАДУГА!' }

    function init(e) { env = e; gl = e.gl; kit = e.kit; reduced = e.reduced }
    function reset() { units = {}; thrown = []; shots = []; waves = []; tiles = {}; vials = {}; mothers = [{}, {}] }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    function since(now, t, life) { return t === undefined || now < t ? 1 : Math.min(1, (now - t) / life) }
    function skin(u) { return u.o === env.viewer() ? 0 : 1 }
    function who(id) { return id < 0 ? mothers[-1 - id] : units[id] }

    // ---------- events ----------
    // A mushroom from a dish jumps to the table: `from` is a place of the scene.
    function launch(id, from, now) { units[id] = { x: from.x, z: from.z, from: from, t: now } }

    function play(e, g, now) {
        var a, b, p, t
        if (e.kind === 'blow' || e.kind === 'heal') {
            a = who(e.a); b = who(e.b)
            if (!a || !b || a.x === undefined || b.x === undefined) return
            var far = Math.hypot(a.x - b.x, a.z - b.z) > 1.35, c = e.a < 0 ? null : a.u && a.u.c
            if (far) {
                shots.push({ a: { x: a.x, z: a.z }, b: b, t: now, life: 240, colour: e.kind === 'heal' ? [0.1, 0.8, 0.4] : c ? M.tint(c) : [0.95, 0.96, 0.97] })
                a.puff = now
            } else a.lunge = { t: now, x: (b.x - a.x), z: (b.z - a.z) }
            if (e.kind === 'heal') { b.patch = now + 220; env.word('+', b.x, b.z, '#0f8a45', 500); petriSound.play('heal', e.id); return }
            b.hit = now + (far ? 220 : 90)
            if (b.u) { env.burst(b.x, b.z, M.tint(b.u.c), e.strong ? 5 : 2, 1); env.stain(b.x, b.z, M.tint(b.u.c), e.strong ? 0.5 : 0.25, 0.05, 1.2) }
            if (e.strong && e.id % 3 === 0) env.word('БАМ!', b.x, b.z, INK, 420)
            petriSound.play(far ? 'spit' : c === 1 ? 'belly' : 'ram', e.id)
        }
        if (e.kind === 'boom') {
            p = env.at(e.x, e.z)
            waves.push({ x: p.x, z: p.z, t: now })
            env.burst(p.x, p.z, [1, 0.48, 0.07], 26, 3.4)
            env.stain(p.x, p.z, [1, 0.5, 0.1], 1, 0.16, 4)
            env.jolt()
            env.word('БАБАХ!', p.x, p.z, '#c94a00', 900, true)
            petriSound.play('belly', e.id); petriSound.play('fly', e.id)
        }
        if (e.kind === 'fall') {
            p = units[e.unit] || env.at(e.x, e.z)
            thrown.push({ x: p.x, z: p.z, t: now, u: { o: e.o, v: e.v, c: e.c }, dir: e.id % 2 ? 1 : -1 })
            env.burst(p.x, p.z, M.tint(e.c), 12, 2)
            env.stain(p.x, p.z, M.tint(e.c), 0.95, 0.1, 2.4)
            petriSound.play('fly', e.id)
        }
        if (e.kind === 'charm') {
            p = env.at(e.x, e.z)
            env.burst(p.x, p.z, [0.63, 0.24, 0.94], 14, 2)
            env.word(e.o === env.viewer() ? 'ТЕПЕРЬ ТЫ НАШ!' : 'ПЕРЕМАНИЛИ!', p.x, p.z, '#7a1fc9', 1100, true)
            petriSound.play('giggle', e.id)
        }
        if (e.kind === 'take' || e.kind === 'bloom') {
            t = g.tiles[e.tile]; p = env.at(t.x, t.z); b = tiles[e.tile] || (tiles[e.tile] = {})
            if (e.kind === 'take') { b.pop = now; env.burst(p.x, p.z, M.tint(t.c), 7, 1.3); if (e.o === env.viewer()) petriSound.play('munch', e.id) }
            else { b.bloom = now; if (e.o >= 0) env.burst(p.x, p.z, M.tint(t.c), 9, 1.6) }
        }
        if (e.kind === 'crack') {
            t = g.tiles[e.tile]; p = env.at(t.x, t.z)
            ;[1, 2, 4].forEach(function(c) { env.burst(p.x, p.z, M.tint(c), 9, 2.6) })
            env.word(SURPRISE[e.name], p.x, p.z, e.o === env.viewer() ? INK : '#5b6270', 1700, true)
            if (units[e.unit]) units[e.unit].patch = now
            petriSound.play(e.o === env.viewer() ? 'cheer' : 'giggle', e.id)
        }
    }

    // ---------- state to sprites ----------
    function sync(g, now, dt) {
        var alive = {}, ease = 1 - Math.exp(-dt * 0.013)
        g.units.forEach(function(u) {
            var p = env.at(u.x, u.z), s = units[u.id] || (units[u.id] = { x: p.x, z: p.z, born: now })
            alive[u.id] = true
            s.u = u
            if (s.from) {
                var k = since(now, s.t, 430)
                s.x = s.from.x + (p.x - s.from.x) * k; s.z = s.from.z + (p.z - s.from.z) * k
                s.high = reduced ? 0 : Math.sin(k * Math.PI) * 2.6
                s.small = s.from.k + (1 - s.from.k) * k
                if (k === 1) { s.from = null; s.hit = now; env.burst(s.x, s.z, [0.8, 0.84, 0.86], 5, 1) }
                return
            }
            var dx = p.x - s.x, dz = p.z - s.z
            s.go = Math.hypot(dx, dz)
            s.x += dx * ease; s.z += dz * ease
            if (s.go > 0.03) s.turn = (s.turn || 0) + (Math.max(-0.75, Math.min(0.75, dx * 6)) - (s.turn || 0)) * 0.12
        })
        Object.keys(units).forEach(function(id) { if (!alive[id]) delete units[id] })
        g.bases.forEach(function(id, p) { var t = g.tiles[id], q = env.at(t.x, t.z); mothers[p].x = q.x; mothers[p].z = q.z })
        // Everybody leaves a trail of paint.
        if (now > stain) { stain = now + 160; g.units.forEach(function(u) { var s = units[u.id]; if (s && !s.from && s.go > 0.03) env.stain(s.x, s.z, M.tint(u.c), 0.55, 0.034, 0) }) }
    }

    // ---------- drawing ----------
    // A fungal colony: woolly rim, folds, a dark old heart.
    function colony(x, z, mask, scale, spread, seed, alpha) {
        var c = M.rgb(C.kinds[mask].tint), pale = M.mix(c, [1, 1, 1], 0.62), dark = M.mix(c, [0.05, 0.03, 0.08], 0.42)
        gl.draw(kit.disc, { pos: [x, 0.03, z], scale: scale, mode: 6, from: [pale, pale], to: [dark, c], spread: spread, seed: seed * 0.37 % 1, radius: 1, veins: 0, alpha: alpha })
    }
    function drawTile(t, g, now) {
        if (t.kind === 'mother') return
        var p = env.at(t.x, t.z), s = tiles[t.id] || {}, held = t.owner >= 0, side = t.owner === env.viewer() ? 0 : 1, pop = 1 - since(now, s.pop, 420), glow = 1 - since(now, s.bloom, 700)
        gl.draw(kit.hex, { pos: [p.x, -0.01, p.z], stretch: [HEX * (0.97 + pop * 0.08), 0.05, HEX * (0.97 + pop * 0.08)], mode: 4, mul: held ? FILL[side] : [1, 1, 1], alpha: held ? side ? 0.84 : 0.72 : 0.16 })
        gl.draw(held ? kit.hexBold : kit.hexRim, { pos: [p.x, 0.014, p.z], stretch: [HEX * (1 + pop * 0.12), 1, HEX * (1 + pop * 0.12)], mode: 4, mul: held ? side ? [0.1, 0.11, 0.14] : [0.16, 0.18, 0.2] : [0.66, 0.71, 0.73], alpha: held ? 0.95 : 0.7 })
        var breath = reduced ? 0 : Math.sin(now / 700 + t.id * 1.7) * 0.02, middle = t.id === C.middle ? 1.18 : 1
        colony(p.x, p.z, t.c, HEX * 1.02 * middle * (1 + glow * 0.35), (held ? 0.62 : 0.5) + breath + pop * 0.1, t.id + 3, held ? 1 : 0.8)
    }

    function drawUnit(s, now) {
        var u = s.u, side = skin(u), frozen = u.frost > 0, moving = s.go > 0.03 && !frozen && !s.from, id = u.id
        var hit = since(now, s.hit, 380), blow = since(now, s.lunge && s.lunge.t, 260), puff = since(now, s.puff, 260), born = since(now, s.born, 260), patch = since(now, s.patch, 500)
        var hop = 0, roll = 0, sx = 1, sy = 1, x = s.x, z = s.z, scale = env.size(u.v) * 1.06 * (0.78 + 0.22 * Math.max(0, u.n) / u.v) * (s.from ? s.small : 1) * (s.born ? back(born) : 1)
        if (!reduced && !frozen) {
            if (moving) { var step = now / 92 * petriBattle.quick(u.v, 0.5) + id; hop = Math.abs(Math.sin(step)) * 0.2; roll = Math.sin(step) * 0.17 }
            else { sy = 1 + Math.sin(now / 180 + id) * 0.04; sx = 2 - sy }
            if (hit < 1) { var j = Math.pow(1 - hit, 2) * Math.cos(hit * 15) * 0.42; sy *= 1 - j; sx *= 1 + j * 0.6 }
            if (blow < 1) { var b = Math.sin(blow * Math.PI); x += s.lunge.x * b * 0.5; z += s.lunge.z * b * 0.5; hop += b * 0.25; roll += (id % 2 ? 1 : -1) * b * 0.5 }
            if (puff < 1) { var q = Math.sin(puff * Math.PI); sx *= 1 - q * 0.22; sy *= 1 + q * 0.28 }
            if (patch < 1) hop += Math.sin(patch * Math.PI) * 0.4
            if (u.c === 6 && s.foeNear) { sx *= 1 + Math.sin(now / 40) * 0.1; sy *= 1 + Math.sin(now / 40 + 1) * 0.1 }
        }
        hop += s.high || 0
        s.high = 0
        // The plate under the feet tells whose it is.
        gl.draw(kit.disc, { pos: [x + 0.05, 0.05, z + 0.08], scale: scale * 0.95, mode: 2, mul: [0.08, 0.1, 0.12], alpha: 0.4 * (1 - Math.min(0.7, hop * 0.25)) })
        gl.draw(kit.plate, { pos: [x, 0.055, z + 0.06], scale: scale * 0.56, mode: 4, mul: side ? [0.13, 0.14, 0.18] : [1, 1, 1], alpha: 0.92 })
        gl.draw(kit.plateRim, { pos: [x, 0.06, z + 0.06], scale: scale * 0.6, mode: 4, mul: side ? [1, 1, 1] : [0.13, 0.15, 0.17], alpha: 0.95 })
        var mood = hit < 0.8 ? 'ouch' : patch < 1 ? 'happy' : u.n < u.v * 0.3 ? 'scared' : ''
        gl.draw(env.figure(side, u.c, Math.max(8, u.v), mood), { pos: [x, 0.07 + hop, z], scale: scale, lean: 0.5, yaw: frozen ? 0 : s.turn || 0, roll: roll, stretch: [sx, sy, sx], flash: frozen ? 0.35 : hit < 0.3 ? 0.3 : 0 })
        if (frozen) gl.draw(kit.ball, { pos: [x, scale * 0.55, z + 0.1], scale: scale * 0.72, stretch: [1, 1.15, 1], mode: 4, mul: [0.62, 0.85, 1], alpha: 0.42 })
    }

    function drawThrown(now) {
        thrown = thrown.filter(function(s) { return now < s.t + 850 })
        thrown.forEach(function(s) {
            var k = (now - s.t) / 850
            gl.draw(env.figure(skin(s.u), s.u.c, Math.max(8, s.u.v), 'ouch'), { pos: [s.x + s.dir * k * 7.5, 0.2 + Math.sin(k * Math.PI) * 3.4, s.z + k * 1.2], scale: env.size(s.u.v) * (1 - k * 0.55), lean: 0.4, roll: reduced ? 0 : s.dir * k * 13 })
        })
    }

    function drawMother(p, g, now) {
        var m = mothers[p], pl = g.players[p], side = p === env.viewer() ? 0 : 1, hit = since(now, m.hit, 380), puff = since(now, m.puff, 260), share = Math.max(0, pl.hp) / C.mother.hp
        var calm = reduced ? 0 : Math.sin(now / 480 + p * 2) * 0.025, j = reduced || hit === 1 ? 0 : Math.pow(1 - hit, 2) * Math.cos(hit * 15) * 0.3, q = puff < 1 ? Math.sin(puff * Math.PI) * 0.2 : 0
        var x = m.x + (share < 0.3 && !reduced ? Math.sin(now / 28) * 0.05 : 0), big = 1.12 + share * 0.24
        gl.draw(kit.hex, { pos: [m.x, -0.01, m.z], stretch: [HEX * 0.97, 0.05, HEX * 0.97], mode: 4, mul: FILL[side], alpha: 0.94 })
        gl.draw(kit.hexBold, { pos: [m.x, 0.014, m.z], stretch: [HEX, 1, HEX], mode: 4, mul: side ? [0.1, 0.11, 0.14] : [0.16, 0.18, 0.2], alpha: 0.95 })
        gl.draw(kit.disc, { pos: [m.x + 0.08, 0.03, m.z + 0.1], scale: big * 1.05, mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.5 })
        gl.draw(kit['mother' + side], { pos: [x, 0.03, m.z - 0.1], scale: big, lean: 0.5, stretch: [1 + j * 0.5 - calm - q * 0.5, 1 - j + calm + q, 1 + j * 0.5 - calm - q * 0.5], flash: hit < 0.3 ? 0.35 : 0 })
    }

    function drawVials(g, now) {
        g.vials.forEach(function(v) {
            var t = g.tiles[v.tile], p = env.at(t.x, t.z), s = vials[v.id] || (vials[v.id] = { born: now }), k = since(now, s.born, 620), y = reduced ? 0 : k < 0.6 ? 7 * (1 - Math.pow(k / 0.6, 2)) : Math.abs(Math.sin((k - 0.6) / 0.4 * Math.PI * 2)) * 0.4 * (1 - k)
            var hue = [M.tint(1), M.tint(5), M.tint(4), M.tint(6), M.tint(2), M.tint(3)], n = now / 260 % 6, a = hue[Math.floor(n)], c = M.mix(a, hue[(Math.floor(n) + 1) % 6], n % 1), sway = reduced ? 0 : Math.sin(now / 210) * 0.12
            gl.draw(kit.disc, { pos: [p.x, 0.06, p.z], scale: 0.9 + Math.sin(now / 200) * 0.1, mode: 2, mul: c, alpha: 0.75 })
            gl.draw(kit.liquid, { pos: [p.x, y + 0.1, p.z], scale: 1.05, stretch: [1, 0.72, 1], lean: 0.35, roll: sway, mul: c })
            gl.draw(kit.glass, { pos: [p.x, y + 0.08, p.z], scale: 1.12, lean: 0.35, roll: sway, mode: 3, mul: [0.75, 0.85, 0.9], alpha: 0.9 })
        })
        Object.keys(vials).forEach(function(id) { if (!g.vials.some(function(v) { return String(v.id) === id })) delete vials[id] })
    }

    function draw(g, now) {
        g.tiles.forEach(function(t) { drawTile(t, g, now) })
        drawMother(0, g, now); drawMother(1, g, now)
        drawVials(g, now)
        Object.keys(units).forEach(function(id) { if (units[id].u) drawUnit(units[id], now) })
        shots = shots.filter(function(s) { return now < s.t + s.life })
        shots.forEach(function(s) { var k = (now - s.t) / s.life; gl.draw(kit.ball, { pos: [s.a.x + (s.b.x - s.a.x) * k, 0.65 + Math.sin(k * Math.PI) * 0.7, s.a.z + (s.b.z - s.a.z) * k], scale: 0.17, mul: s.colour }) })
        waves = waves.filter(function(w) { return now < w.t + 480 })
        waves.forEach(function(w) { var k = (now - w.t) / 480; gl.draw(kit.plateRim, { pos: [w.x, 0.12, w.z], scale: 0.4 + k * C.boom.radius * 1.15, mode: 4, mul: [1, 0.55, 0.1], alpha: 1 - k }) })
        drawThrown(now)
    }

    // ---------- numbers ----------
    function labels(g, pill, now) {
        var unit = gl.unit(), px = Math.max(11.5, 0.36 * unit)
        g.bases.forEach(function(id, p) {
            var at = gl.project([mothers[p].x, 0, mothers[p].z + 0.95]), side = p === env.viewer() ? 0 : 1
            pill('♥ ' + Math.max(0, Math.ceil(g.players[p].hp)), at.x, at.y, px * 1.2, PLATE[side], TEXT[side], side ? '#ffffff' : INK)
        })
        Object.keys(units).map(function(id) { return units[id] }).filter(function(s) { return s.u && !s.from }).sort(function(a, b) { return a.z - b.z }).forEach(function(s) {
            var at = gl.project([s.x, 0, s.z + 0.42]), side = skin(s.u)
            pill(String(Math.max(1, Math.ceil(s.u.n))), at.x, at.y, px * (s.u.v >= 100 ? 0.92 : 1), PLATE[side], TEXT[side], side ? '#ffffff' : INK)
        })
        g.vials.forEach(function(v) { var t = g.tiles[v.tile], p = env.at(t.x, t.z), at = gl.project([p.x, 0.55, p.z]); pill('?', at.x, at.y - (reduced ? 0 : Math.abs(Math.sin(now / 240)) * 5), px * 1.15, '#ffffff', INK, INK) })
    }

    window.petriField = { init: init, reset: reset, launch: launch, play: play, sync: sync, draw: draw, labels: labels }
})()
