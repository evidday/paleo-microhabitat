// The shared dish on screen: coloured food, lumps of mold, marching and brawling mushrooms, mothers, warm light, vials. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, H = petriHero, INK = '#20262a', HEX = C.hex
    var gl, kit, env, reduced, units = {}, thrown = [], shots = [], waves = [], clouds = [], splats = [], flasks = [], tiles = {}, vials = {}, mothers = [{}, {}], stain = 0, clock = 0
    var SURPRISE = { rain: 'ГРИБНОЙ ДОЖДЬ!', double: 'МЕЛКИЕ УДВОИЛИСЬ!', giant: 'ГИГАНТ!', clone: 'КЛОН!', frost: 'ЗАМОРОЗКА!', rainbow: 'РАДУГА!' }
    var SHOUT = { 1: ['ПУЗОМ!', 'БУМ-ПС!'], 2: ['БАМ!', 'ХУК!', 'БДЫЩ!'], 4: ['ТЬФУ!', 'ПЛЮХ!'], 0: ['КУСЬ!', 'ЧАВК!'], 3: ['ФОКУС!'], 7: ['ТАНЦУЙ!'], 5: ['ШЛЁП!'] }
    var HABIT = { 1: 0, 2: 1, 4: 2 }   // which relief food of this colour has

    var MOLD = [0.42, 0.50, 0.28], LUMP = 2, LOOK = 1.18, truce = false, lamps = [null, null], bad = 0, glowed = -9999
    function init(e) { env = e; gl = e.gl; kit = e.kit; reduced = e.reduced }
    function reset() { units = {}; thrown = []; shots = []; waves = []; clouds = []; splats = []; flasks = []; tiles = {}; vials = {}; mothers = [fresh(), fresh()]; lamps = [null, null]; bad = 0; glowed = -9999 }
    function fresh() { return { a: H.actor() } }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    function since(now, t, life) { return t === undefined || now < t ? 1 : Math.min(1, (now - t) / life) }
    function skin(u) { return u.o === env.viewer() ? 0 : 1 }
    function who(id) { return id < 0 ? mothers[-1 - id] : units[id] }
    function pick(list, n) { return list[n % list.length] }

    // ---------- events ----------
    // A mushroom from a dish jumps to the table: `from` is a place close to the eye where the dish seems to be.
    function launch(id, from, now) { units[id] = { x: from.x, z: from.z, from: from, t: now, a: H.actor() } }

    function play(e, g, now) {
        var a, b, p, t
        if (e.kind === 'blow' || e.kind === 'heal') {
            a = who(e.a); b = who(e.b)
            if (!a || !b || a.x === undefined || b.x === undefined) return
            var dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, far = d > 1.35, c = a.u && a.u.c
            H.strike(a.a, now, dx / d, dz / d)
            if (far) shots.push({ a: { x: a.x, z: a.z }, b: b, t: now, life: 300, colour: e.kind === 'heal' ? [0.1, 0.85, 0.4] : c ? M.tint(c) : [0.92, 0.94, 0.95], big: a.u ? H.size(a.u.v) : 1.2 })
            if (e.kind === 'heal') { b.healed = now + 220; env.word('+', b.x, b.z, '#0f8a45', 500); petriSound.play('heal', e.id); return }
            H.suffer(b.a, now + (far ? 260 : 110), e.strong, dx / d, dz / d)
            if (b.u) {
                env.burst(b.x, b.z, M.tint(b.u.c), e.strong ? 6 : 2, 1.2)
                env.stain(b.x, b.z, M.tint(b.u.c), e.strong ? 0.5 : 0.22, 0.035, 1.2)
                if (e.strong && e.id % 3 === 0) { env.word(pick(SHOUT[c] || SHOUT[2], e.id >> 2), b.x, b.z, INK, 520); env.toss('star', b.x, b.z, 3) }
                if (!far && a.u && e.id % 9 === 0 && b.u.v >= 8) env.toss('tooth', b.x, b.z, 1)
                // Two who cling to each other for long disappear in a cloud of spores with fists sticking out.
                if (!far && a.u) { a.duel = (a.foe === e.b ? a.duel || 0 : 0) + 1; a.foe = e.b; if (a.duel % 4 === 3 && clouds.length < 3 && !reduced) clouds.push({ a: a, b: b, t: now, life: 1050, seed: e.id }) }
            } else env.toss('star', b.x, b.z + 0.6, 1)
            petriSound.play(far ? 'spit' : c === 1 ? 'belly' : 'ram', e.id)
        }
        if (e.kind === 'boom') {
            p = env.at(e.x, e.z)
            waves.push({ x: p.x, z: p.z, t: now })
            env.burst(p.x, p.z, [1, 0.48, 0.07], 30, 4)
            env.stain(p.x, p.z, [1, 0.5, 0.1], 1, 0.10, 4)
            env.jolt()
            env.word('БАБАХ!', p.x, p.z, '#c94a00', 900, true)
            petriSound.play('belly', e.id); petriSound.play('fly', e.id)
        }
        if (e.kind === 'fall') {
            p = units[e.unit] || env.at(e.x, e.z)
            if (e.o === LUMP) { env.burst(p.x, p.z, MOLD, 20, 2.6); env.word('ПУФ!', p.x, p.z, '#56652a', 800); petriSound.play('burp', e.id); return }
            // The beaten one leaves the dish in one of three ways: spinning aside, like a balloon, or right into the glass before our eyes.
            var way = e.id % 5 === 0 && !splats.length && e.v >= 8 && !reduced ? 'splat' : e.id % 3 === 0 ? 'balloon' : 'spin'
            ;(way === 'splat' ? splats : thrown).push({ x: p.x, z: p.z, y: p.y || 0, t: now, u: { o: e.o, v: e.v, c: e.c }, dir: e.id % 2 ? 1 : -1, way: way, seed: e.id })
            env.burst(p.x, p.z, M.tint(e.c), 14, 2.4)
            env.stain(p.x, p.z, M.tint(e.c), 0.9, 0.07, 2.4)
            g.units.forEach(function(u) { var s = units[u.id]; if (s && u.o !== e.o && Math.hypot(s.x - p.x, s.z - p.z) < 1.9) s.a.cheer = now + 200 })
            petriSound.play('fly', e.id)
        }
        if (e.kind === 'charm') {
            p = env.at(e.x, e.z)
            env.burst(p.x, p.z, [0.63, 0.24, 0.94], 14, 2)
            waves.push({ x: p.x, z: p.z, t: now, colour: [0.63, 0.24, 0.94], small: true })
            env.word(e.o === env.viewer() ? 'ТЕПЕРЬ ТЫ НАШ!' : 'ПЕРЕМАНИЛИ!', p.x, p.z, '#7a1fc9', 1100, true)
            petriSound.play('giggle', e.id)
        }
        // Food: it sprouts, it is eaten, or it goes bad.
        if (e.kind === 'food') { t = tiles[e.tile] || (tiles[e.tile] = { size: 0 }); t.bloom = now + e.tile * 17 % 400; t.gone = 0; t.c = g.tiles[e.tile].c }
        if (e.kind === 'gain') {
            t = g.tiles[e.tile]; p = env.at(t.x, t.z)
            ;(tiles[e.tile] || (tiles[e.tile] = { size: 0 })).gone = now
            env.burst(p.x, p.z, M.tint(e.c), 10, 1.8)
            env.stain(p.x, p.z, M.tint(e.c), 0.5, 0.05, 1)
            if (e.o === env.viewer()) petriSound.play('munch', e.id)
        }
        if (e.kind === 'rot') {
            t = g.tiles[e.tile]; p = env.at(t.x, t.z)
            env.burst(p.x, p.z, MOLD, 14, 2)
            if (bad++ < 2 || e.id % 4 === 0) env.word('ПРОТУХЛО!', p.x, p.z, '#56652a', 1100)
            petriSound.play('burp', e.id)
        }
        // The lamp is lit: a wave of warmth runs from its place.
        if (e.kind === 'lamp') {
            p = env.at(e.x, e.z)
            // A finger that leads the lamp makes one wave, not a hundred.
            if (e.o === env.viewer() && now - glowed > 450) { waves.push({ x: p.x, z: p.z, t: now, colour: [1, 0.55, 0.12], wide: true }); petriSound.play('heal', e.id) }
            if (e.o === env.viewer()) glowed = now
        }
        if (e.kind === 'rout') env.word(e.o < 0 ? 'ВСЕ СВАЛИЛИСЬ!' : e.o === env.viewer() ? 'ПОЛЕ НАШЕ!' : 'ПОЛЕ ИХ!', 0, 0, e.o === env.viewer() ? '#0b5fc4' : INK, 1500, true)
        if (e.kind === 'leap') {
            var target = mothers[1 - e.o], n = 0
            g.units.forEach(function(u) { var s = units[u.id]; if (s && u.o === e.o) { s.from = null; s.leap = { t: now + n * 90, x: s.x, z: s.z, dx: (n % 5 - 2) * 0.5 }; n++ } })
            env.word('−' + e.harm + ' ♥', target.x, target.z + (e.o === env.viewer() ? 1.6 : -1.6), '#c7240f', 2200, true)
        }
        // A flask of ice flies from the thrower's side and bursts.
        if (e.kind === 'throw') { p = env.at(e.x, e.z); flasks.push({ x: p.x, z: p.z, from: e.o === env.viewer() ? 11 : -11, t: now }); petriSound.play('fly', e.id) }
        if (e.kind === 'splash') {
            p = env.at(e.x, e.z)
            waves.push({ x: p.x, z: p.z, t: now, colour: [0.45, 0.80, 1] })
            env.burst(p.x, p.z, [0.62, 0.88, 1], 26, 3); env.stain(p.x, p.z, [0.5, 0.8, 1], 0.9, 0.12, 2); env.word('БР-Р-Р!', p.x, p.z, '#0b5fc4', 1000, true)
            petriSound.play('plop', e.id)
        }
        if (e.kind === 'crack') {
            t = g.tiles[e.tile]; p = env.at(t.x, t.z)
            ;[1, 2, 4].forEach(function(c) { env.burst(p.x, p.z, M.tint(c), 9, 2.6); env.stain(p.x, p.z, M.tint(c), 0.9, 0.08, 3) })
            env.word(SURPRISE[e.name], p.x, p.z, e.o === env.viewer() ? INK : '#5b6270', 1700, true)
            if (units[e.unit]) units[e.unit].a.cheer = now
            petriSound.play(e.o === env.viewer() ? 'cheer' : 'giggle', e.id)
        }
    }

    // ---------- state to sprites ----------
    function sync(g, now, dt) {
        var alive = {}, ease = 1 - Math.exp(-dt * 0.013)
        clock = dt
        g.players.forEach(function(pl, p) { shine(p, pl.lamp, dt) })
        truce = g.stage !== 'fight'
        g.units.forEach(function(u) {
            var p = env.at(u.x, u.z), s = units[u.id] || (units[u.id] = { x: p.x, z: p.z, born: now, a: H.actor() })
            alive[u.id] = true
            s.u = u
            // The leap on the rival's mother after a won fight.
            if (s.leap) {
                var m = mothers[1 - u.o], h = since(now, s.leap.t, 620)
                if (now < s.leap.t) return
                s.x = s.leap.x + (m.x + s.leap.dx - s.leap.x) * h; s.z = s.leap.z + (m.z + 0.7 - s.leap.z) * h
                s.fly = { y: Math.sin(h * Math.PI) * 4.2 + h * 0.9, spin: reduced ? 0 : h * 12.57, k: 1 }
                if (h === 1) { s.leap = null; s.fly = null; H.suffer(m.a, now, true, u.o ? 1 : -1, 0); env.burst(s.x, s.z, M.tint(u.c), 8, 2); env.toss('star', m.x, m.z + 0.5, 2); petriSound.play('belly', u.id) }
                return
            }
            if (s.from) {
                var k = since(now, s.t, 620), f = 1 - Math.pow(1 - k, 1.6)
                s.x = s.from.x + (p.x - s.from.x) * f; s.z = s.from.z + (p.z - s.from.z) * f
                s.fly = { y: s.from.y * (1 - f) * (1 + (reduced ? 0 : Math.sin(k * Math.PI) * 0.35)), spin: reduced ? 0 : (1 - k) * 12.57, k: s.from.k + (1 - s.from.k) * f }
                if (k === 1) { s.from = null; s.fly = null; H.suffer(s.a, now, false, 0, 1); env.burst(s.x, s.z, [0.85, 0.86, 0.86], 8, 1.4); env.stain(s.x, s.z, M.tint(u.c), 0.6, 0.05, 2) }
                return
            }
            var dx = p.x - s.x, dz = p.z - s.z
            s.go = Math.hypot(dx, dz)
            s.x += dx * ease; s.z += dz * ease
            // It looks where it goes or whom it fights, but always keeps the face half-way to us.
            var foe = u.foe && units[u.foe], want = foe ? Math.atan2(foe.x - s.x, Math.max(0.35, foe.z - s.z + 1.1)) : s.go > 0.03 ? Math.atan2(dx, Math.max(0.02, dz + s.go * 1.1)) : 0
            s.near = foe && foe.u && Math.hypot(foe.x - s.x, foe.z - s.z) < petriBattle.reach(u, foe.u) + 0.2
            s.turn = (s.turn || 0) + (Math.max(-0.85, Math.min(0.85, want)) - (s.turn || 0)) * Math.min(1, dt * 0.009)
        })
        Object.keys(units).forEach(function(id) { if (!alive[id]) delete units[id] })
        g.bases.forEach(function(id, p) { var t = g.tiles[id], q = env.at(t.x, t.z); mothers[p].x = q.x; mothers[p].z = q.z })
        // Everybody leaves a trail of paint.
        if (now > stain) { stain = now + 170; g.units.forEach(function(u) { var s = units[u.id]; if (s && !s.from && s.go > 0.03) env.stain(s.x, s.z, M.tint(u.c), 0.42, 0.020, 0) }) }
    }
    // Where the most interesting thing happens now, for the camera: my mushrooms, first of all the fighting ones.
    function front(g) {
        var x = 0, z = 0, w = 0
        g.units.forEach(function(u) { var s = units[u.id], k = u.o === env.viewer() ? u.foe ? 3 : 1 : u.foe ? 1.5 : 0; if (s && !s.from && k) { x += s.x * k; z += s.z * k; w += k } })
        return w ? { x: x / w, z: z / w } : null
    }

    // ---------- drawing ----------
    // Food is bright while it is fresh, then it turns brown, shivers and gets up as mold.
    var DRY = [0.42, 0.34, 0.24], TONES = {}
    function tone(mask) { var c = M.rgb(C.kinds[mask].tint); return { body: c, pale: mask === 4 ? [1, 0.96, 0.72] : M.mix(c, [1, 1, 1], 0.88), heart: M.mix(c, [0.03, 0.02, 0.06], mask === 4 ? 0.30 : 0.55) } }
    function drawTile(t, g, now) {
        if (t.kind === 'mother') return
        var p = env.at(t.x, t.z), s = tiles[t.id] || (tiles[t.id] = { size: 0 }), glow = 1 - since(now, s.bloom, 700), late = g.stage === 'mold' ? 1 : g.stage === 'fight' ? Math.max(0, Math.min(1, 1 - (t.life - 0.4) / 4)) : 0
        // A bite is seen at once, a new one swells up slowly.
        var want = t.food > 0 && now > (s.bloom || 0) ? 0.45 + 0.50 * t.food : 0, breath = reduced ? 0 : Math.sin(now / 800 + t.id * 1.7) * 0.012
        s.size += (want - s.size) * Math.min(1, clock * (want < s.size ? 0.012 : 0.006))
        s.late = t.food > 0 ? (s.late || 0) + (late - (s.late || 0)) * Math.min(1, clock * 0.004) : 0
        s.mold = (s.mold || 0) + (t.mold - (s.mold || 0)) * Math.min(1, clock * 0.006)
        if (s.mold > 0.02) drawMold(t, p, s.mold, now)
        var r = HEX * (s.size + (s.size > 0.1 ? breath : 0) + Math.sin(glow * Math.PI) * 0.12 * s.size) * (1 - s.late * 0.12)
        s.r = Math.max(r, HEX * s.mold * 0.7)
        if (r < 0.10 || !s.c && !t.c) return
        var c = TONES[t.c] || (TONES[t.c] = tone(t.c)), shiver = reduced ? 0 : Math.sin(now / 24 + t.id) * 0.05 * s.late
        gl.colony({ kind: HABIT[t.c], pos: [p.x + shiver, 0.0, p.z], grow: [r, (t.c === 4 ? 0.52 : 0.40) * r * (1 + glow * 0.4), 0.17 * r, t.id * 2.4], heart: M.mix(c.heart, DRY, s.late * 0.85), body: M.mix(c.body, DRY, s.late * 0.85), pale: M.mix(c.pale, MOLD, s.late * 0.8), alpha: 1, coat: 9, flash: glow * 0.35 })
        if (s.late > 0.5 && !reduced) for (var i = 0; i < 2; i++) { var q = (now / 1500 + i * 0.5 + t.id * 0.37) % 1; gl.body(kit.puff, { pos: [p.x + Math.sin(t.id + i * 3 + q * 4) * 0.5, 0.4 + q * 1.4, p.z + Math.cos(t.id * 2 + i) * 0.4], scale: 0.002 + 0.08 * Math.sin(q * Math.PI), mul: MOLD, ghost: true }) }
    }
    // Mold: a hairy mat over the whole hex. It sleeps with its eyes half open until it gets up.
    var abroad = {}
    function drawMold(t, p, k, now) {
        var up = abroad[t.id], wave = reduced ? 0 : Math.sin(now / 420 + t.id * 1.3) * 0.04, r = HEX * (0.30 + (up ? 0.45 : 0.72) * k)
        gl.colony({ kind: 3, pos: [p.x, 0.01, p.z], grow: [r, (up ? 0.16 : 0.50 + wave) * k + 0.05, 0.42 * k, t.id * 1.9], heart: [0.12, 0.16, 0.07], body: [0.38, 0.47, 0.25], pale: [0.80, 0.83, 0.70], alpha: 1, coat: 12, flash: 0 })
        if (k > 0.6 && !up) eyes(p.x, 0.55 + wave, p.z + 0.30, 1, Math.min(1, (k - 0.6) * 4), reduced ? 0.5 : 0.35 + Math.sin(now / 900 + t.id * 2) * 0.2, reduced ? 0 : Math.sin(now / 1300 + t.id) * 0.05)
    }
    function eyes(x, y, z, k, open, lid, look) {
        ;[-1, 1].forEach(function(side) {
            gl.body(kit.ball, { pos: [x + side * 0.22 * k, y, z], scale: 0.19 * open * k, stretch: [1, lid, 1], mul: [1, 1, 0.94] })
            gl.body(kit.ball, { pos: [x + (side * 0.22 + look) * k, y + 0.07 * k, z + 0.13 * k], scale: 0.095 * open * k, stretch: [1, lid, 1], mul: [0.03, 0.03, 0.03], ghost: true })
        })
    }
    // A lump of mold on the move: a hairy hill with eyes, a mouth and two furry paws.
    function drawLump(s, now) {
        var u = s.u, a = s.a, big = (0.70 + Math.log2(u.v) * 0.11) * (0.6 + 0.4 * Math.max(0, u.n) / u.v), k = Math.max(0.05, since(now, s.born, 500)), blow = (now - a.blow) / 340, hit = (now - a.hit) / 380, frozen = u.frost > 0, calm = reduced || frozen
        var hop = calm || s.go < 0.02 ? 0 : Math.abs(Math.sin(now / 130 + u.id)), lunge = blow > 0 && blow < 1 ? Math.sin(blow * Math.PI) * 0.45 : 0, hurt = hit > 0 && hit < 1 ? Math.sin(hit * Math.PI) : 0
        var x = s.x + a.dx * lunge + (a.kx || 0) * hurt * 0.3, z = s.z + a.dz * lunge + (a.kz || 0) * hurt * 0.3, r = big * k * (1 + hurt * 0.25), high = big * k * (0.95 + hop * 0.22 - hurt * 0.45 + (calm ? 0 : Math.sin(now / 300 + u.id) * 0.04)), front = z + r * 0.62
        s.y = 0
        gl.mark(kit.disc, { pos: [x + 0.05, 0.03, z + 0.05], scale: r * 1.15, mul: [0.02, 0.02, 0.03], alpha: 0.55, soft: true })
        gl.colony({ kind: 3, pos: [x, hop * 0.12, z], grow: [r, high, 0.40 * big * k, u.id * 1.3], heart: [0.10, 0.15, 0.05], body: frozen ? [0.50, 0.68, 0.72] : [0.36, 0.48, 0.20], pale: frozen ? [0.86, 0.95, 1] : [0.78, 0.84, 0.62], alpha: 1, coat: 13, flash: hit > 0 && hit < 0.2 ? 0.35 : 0 })
        eyes(x, high * 0.92, front - r * 0.10, big * 1.15, k, hurt ? 0.25 : 1, calm ? 0 : Math.sin(now / 700 + u.id) * 0.06)
        gl.body(kit.ball, { pos: [x, high * 0.55, front + r * 0.10], scale: big * 0.17, stretch: [1.5, 0.35 + lunge * 2.2 + hurt, 0.5], mul: [0.16, 0.02, 0.05], ghost: true })
        ;[-1, 1].forEach(function(side) { gl.body(kit.puff, { pos: [x + side * r * (0.98 - lunge * 0.5), high * (0.42 + lunge) + hop * side * 0.10, front - r * 0.25 + lunge * 0.7], scale: big * 0.20 * k, mul: frozen ? [0.75, 0.9, 1] : MOLD, fur: 0.10 }) })
        if (frozen) gl.glass(kit.ball, { pos: [x, high * 0.5, z], scale: big * 1.15, stretch: [1, 0.95, 1], mul: [0.6, 0.85, 1], frost: 0.6 })
    }

    // ---------- the warm light ----------
    // A circle of warmth with a little flame in the middle. Mine is bright; the rival's is only a dark ring, so one sees where he leads his army.
    function shine(p, lamp, dt) {
        var s = lamps[p], q = lamp && env.at(lamp.x, lamp.z)
        if (lamp && (!s || s.k < 0.05)) s = lamps[p] = { x: q.x, z: q.z, k: 0 }
        if (!s) return
        s.k += ((lamp ? 1 : 0) - s.k) * Math.min(1, dt * 0.006)
        if (lamp) { var e = Math.min(1, dt * 0.014); s.x += (q.x - s.x) * e; s.z += (q.z - s.z) * e }
    }
    function drawLamp(p, now) {
        var s = lamps[p], i, a, q, r = C.lamp.radius
        if (!s || s.k < 0.03) return
        if (p !== env.viewer()) { gl.mark(kit.thin, { pos: [s.x, 0.05, s.z], scale: r * s.k, mul: [0.13, 0.13, 0.22], alpha: 0.45 * s.k }); return }
        var beat = reduced ? 0 : Math.sin(now / 260) * 0.02
        gl.mark(kit.disc, { pos: [s.x, 0.035, s.z], scale: r * 1.12 * s.k, mul: [1, 0.36, 0.06], alpha: 0.62 * s.k, soft: true })
        gl.mark(kit.disc, { pos: [s.x, 0.040, s.z], scale: r * 0.62 * s.k * (1 + beat), mul: [1, 0.86, 0.42], alpha: 0.75 * s.k, soft: true })
        gl.mark(kit.thin, { pos: [s.x, 0.05, s.z], scale: r * s.k * (1 + beat * 0.5), mul: [1, 0.95, 0.80], alpha: 0.95 * s.k })
        for (i = 0; i < 3; i++) { q = reduced ? i / 3 : (now / 420 + i / 3) % 1; gl.body(kit.glow, { pos: [s.x + (reduced ? 0 : Math.sin(now / 90 + i * 2) * 0.05), 0.20 + q * 0.62, s.z], scale: 0.30 * (1 - q * 0.75) * s.k, stretch: [0.85, 1.35, 0.85], mul: M.mix([1, 0.92, 0.45], [1, 0.30, 0.05], q), ghost: true }) }
        // Warm air rises from the whole circle.
        if (!reduced) for (i = 0; i < 9; i++) { q = (now / 1500 + i / 9) % 1; a = i * 2.4 + Math.floor(now / 1500 + i / 9); gl.body(kit.glow, { pos: [s.x + Math.cos(a) * r * (0.3 + i % 3 * 0.28), 0.1 + q * 1.5, s.z + Math.sin(a) * r * (0.3 + i % 3 * 0.28)], scale: 0.002 + 0.075 * Math.sin(q * Math.PI) * s.k, mul: [1, 0.62, 0.15], ghost: true }) }
    }
    // Feet stand on top of a colony, not inside it.
    function hill(x, z, g) {
        var h = 0
        g.tiles.forEach(function(t) { var s = tiles[t.id]; if (!s || !s.r) return; var p = env.at(t.x, t.z), d = Math.hypot(p.x - x, p.z - z) / s.r; if (d < 1) h = Math.max(h, 0.26 * s.r * Math.pow(1 - d * d, 0.6)) })
        return h
    }

    function drawUnit(s, g, now) {
        if (s.u.o === LUMP) { drawLump(s, now); return }
        var u = s.u, side = skin(u), frozen = u.frost > 0, k = C.kinds[u.c], big = LOOK * H.size(u.v) * (0.84 + 0.16 * Math.max(0, u.n) / u.v) * (s.born ? back(since(now, s.born, 280)) : 1), quick = petriBattle.quick(u.v, 0.5)
        if (s.fly) {
            H.draw({ side: side, c: u.c, v: u.v, x: s.x, y: s.fly.y, z: s.z, scale: big * s.fly.k, roll: s.fly.spin, lean: 0.35, mood: 'happy', left: [-0.46, 0.98, 0.1, 1], right: [0.46, 0.98, 0.1, 1], dangle: 0.06, fine: true, over: true })
            return
        }
        // In a truce rivals only tease each other.
        if (truce && now > (s.tease || 0)) { if (s.tease && (u.id * 7 + Math.floor(now / 100)) % 3 === 0) s.a.cheer = now; s.tease = now + 2300 + u.id * 137 % 1900 }
        var soon = s.near && u.cool > 0 ? Math.max(0, 1 - u.cool / 0.42) : 0
        var p = H.pose(s.a, u, now, clock, { yaw: s.turn || 0, near: s.near, soon: frozen ? 0 : soon, moving: s.go > 0.03 && !frozen ? 1 : 0, quick: quick, shoots: k.reach > 1, healed: s.healed ? 1 - since(now, s.healed, 500) : 0 }, reduced || frozen)
        var y = s.y = (s.y || 0) + (hill(s.x, s.z, g) - (s.y || 0)) * 0.25, x = s.x + p.x, z = s.z + p.z
        gl.mark(kit.disc, { pos: [x + 0.05, y + 0.02, z + 0.05], scale: big * (0.78 - Math.min(0.4, p.y * 0.3)), mul: [0.02, 0.02, 0.03], alpha: 0.55 * (1 - Math.min(0.7, p.y * 0.8)), soft: true })
        var gifts = g.players[u.o].strains, warm = !truce && !frozen && petriRules.lit(g.players[u.o].lamp, u)
        // Gloves and springs need the size of their owner, so they come after it is known.
        Object.assign(p, { side: side, c: u.c, v: u.v, x: x, y: y + p.y * big, z: z, scale: big, lean: 0.48 + p.lean, fine: big * env.scale() > 92, flash: frozen ? 0.25 : Math.max(p.flash || 0, warm ? 0.10 : 0), mul: frozen ? [0.75, 0.9, 1] : undefined })
        petriBar.gloves(gifts, p)
        H.draw(p)
        petriBar.dress(gifts, p)
        if (u.c === 6) gl.body(kit.glow, { pos: [x + 0.22 * big, p.y + 1.62 * big, z - 0.38 * big], scale: big * (0.09 + (Math.sin(now / 37 + u.id) + 1) * 0.045), mul: [1, 0.8, 0.3], ghost: true })
        if (frozen) gl.glass(kit.ball, { pos: [x, y + big * 0.62, z], scale: big * 0.95, stretch: [1, 1.05, 1], mul: [0.6, 0.85, 1], frost: 0.6 })
        // Dizzy stars around the head of somebody badly beaten.
        if (!reduced && !frozen && u.n < u.v * 0.34) for (var i = 0; i < 3; i++) { var a = now / 260 + i * 2.09; gl.body(kit.star, { pos: [x + Math.cos(a) * 0.55 * big, y + 1.5 * big + Math.sin(now / 200 + i) * 0.05, z + Math.sin(a) * 0.40 * big - 0.35 * big], scale: 0.12 * big, roll: a, lean: 0.8, ghost: true }) }
    }

    // A comic scuffle: a rolling ball of spores with fists, caps and stars flying out of it.
    function drawCloud(c, now) {
        var k = (now - c.t) / c.life, x = (c.a.x + c.b.x) / 2, z = (c.a.z + c.b.z) / 2, s = Math.sin(Math.min(1, k * 4) * Math.PI / 2) * Math.min(1, (1 - k) * 5), i, a, r
        for (i = 0; i < 9; i++) { a = i * 0.7 + now / 170 * (i % 2 ? 1 : -1); r = 0.30 + (i % 3) * 0.16; gl.body(kit.puff, { pos: [x + Math.cos(a) * r, 0.42 + (i % 4) * 0.17 + Math.sin(now / 90 + i) * 0.06, z + Math.sin(a) * r * 0.7 + 0.1], scale: s * (0.34 + (i % 3) * 0.07), mul: i % 3 ? [0.93, 0.91, 0.87] : [0.80, 0.78, 0.76], fur: 0.12 }) }
        ;[c.a, c.b].forEach(function(f, n) {
            if (!f.u) return
            for (i = 0; i < 2; i++) {
                var t = now / 130 + i * 1.7 + n * 2.6 + c.seed, out = Math.pow(Math.max(0, Math.sin(t * 1.3)), 0.6), side = Math.floor(t * 1.3 / 6.283) * 2.4 + i * 3 + n * 1.5
                gl.body(env.fist(skin(f.u), f.u.c), { pos: [x + Math.cos(side) * (0.45 + out * 0.45), 0.65 + Math.sin(side * 1.3) * 0.35 + out * 0.15, z + 0.15 + Math.sin(side) * 0.35], scale: s * 1.25, roll: side })
            }
        })
        for (i = 0; i < 3; i++) { a = now / 210 + i * 2.1; gl.body(kit.star, { pos: [x + Math.cos(a) * 0.85, 1.05 + Math.sin(a * 2) * 0.25, z + Math.sin(a) * 0.4], scale: 0.15 * s, roll: a * 2, lean: 0.7, ghost: true }) }
    }

    function drawThrown(now) {
        thrown = thrown.filter(function(s) { return now < s.t + 1100 })
        thrown.forEach(function(s) {
            var k = (now - s.t) / 1100, spin = reduced ? 0 : s.dir * k * 16, x = s.x + s.dir * k * 9, y = s.y + Math.sin(Math.min(1, k * 1.2) * Math.PI) * 3.6, z = s.z + k * 1.6, scale = LOOK * H.size(s.u.v) * (1 - k * 0.45)
            // A balloon that lost its knot: zigzags, whistles and shrinks.
            if (s.way === 'balloon') { x = s.x + s.dir * (k * 5 + Math.sin(k * 21) * 1.3); y = s.y + 0.4 + k * 4.4 + Math.sin(k * 27) * 0.5; spin = Math.sin(k * 24) * 1.5 + k * 9 * s.dir; scale *= 1 - k * 0.6 }
            H.draw({ side: skin(s.u), c: s.u.c, v: s.u.v, x: x, y: y, z: z, scale: scale, roll: spin, lean: 0.3, mood: 'ouch', cap: k * 0.9, capRoll: -spin * 0.6, left: [-0.66, 0.78 + Math.sin(k * 40) * 0.2, 0, 1], right: [0.66, 0.78 - Math.sin(k * 40) * 0.2, 0, 1], dangle: 0.05, sx: s.way === 'balloon' ? 1 + Math.sin(k * 40) * 0.12 : 1 })
        })
    }
    // Smack into the glass in front of our eyes, then a slow squeaky slide.
    function drawSplats(now) {
        splats = splats.filter(function(s) { return now < s.t + 1900 })
        splats.forEach(function(s) {
            var k = (now - s.t) / 1900, fly = Math.min(1, k / 0.22), slide = Math.max(0, (k - 0.34) / 0.66), spot = env.pane(s.dir), end = env.near(spot.x, spot.y + slide * slide * spot.fall, spot.size), hug = fly < 1 ? 0 : 1 - Math.pow(1 - Math.min(1, (k - 0.22) * 16), 2)
            var f = fly * fly, x = s.x + (end.x - s.x) * f, y = s.y + (end.y - s.y) * f, z = s.z + (end.z - s.z) * f, scale = LOOK * H.size(s.u.v) + (end.k - LOOK * H.size(s.u.v)) * f
            H.draw({ side: skin(s.u), c: s.u.c, v: s.u.v, x: x, y: y, z: z, scale: scale, roll: fly < 1 ? f * 12.57 : Math.sin(slide * 5) * 0.10, lean: 0.35 + (env.pitch() - 0.35) * f, mood: 'ouch', sx: 1 + hug * 0.24, sy: 1 - hug * 0.08 + slide * 0.10, cap: hug * 0.05 + slide * 0.12, left: [-0.62, 0.72 + slide * 0.2, 0.32, 1.25], right: [0.62, 0.80 + slide * 0.14, 0.32, 1.25], dangle: 0.05, fine: true, over: true })
            if (fly === 1 && !s.hit) { s.hit = true; env.jolt(); petriSound.play('plop', s.seed) }
        })
    }

    function drawMother(p, g, now) {
        var m = mothers[p], pl = g.players[p], side = p === env.viewer() ? 0 : 1, share = Math.max(0, pl.hp) / C.mother, big = 1.16 + share * 0.26
        var q = H.pose(m.a, { v: 64, n: share * 64, c: 0, id: p }, now, clock, { yaw: 0, near: true, quick: 1 }, reduced), calm = reduced ? 0 : Math.sin(now / 480 + p * 2) * 0.02
        m.y = 0.1
        gl.colony({ kind: 3, pos: [m.x, 0, m.z], grow: [HEX * 1.18, 0.34, 0.20, p * 2], heart: side ? [0.10, 0.10, 0.17] : [0.95, 0.85, 0.70], body: side ? [0.16, 0.16, 0.24] : [1, 0.97, 0.90], pale: side ? [0.34, 0.35, 0.46] : [1, 1, 1], alpha: 1, coat: 10 })
        gl.mark(kit.disc, { pos: [m.x + 0.1, 0.12, m.z + 0.1], scale: big * 1.35, mul: [0.02, 0.02, 0.03], alpha: 0.6, soft: true })
        gl.body(kit['mother' + side], { pos: [m.x + (share < 0.3 && !reduced ? Math.sin(now / 28) * 0.05 : 0), m.y + Math.min(0.1, q.y * 0.2), m.z - 0.15], scale: big, lean: 0.52, roll: Math.max(-0.2, Math.min(0.2, q.roll)) * 0.35, stretch: [1 + (q.sx - 1) * 0.6 - calm, 1 + (q.sy - 1) * 0.6 + calm, 1 + (q.sx - 1) * 0.6 - calm], flash: q.flash, fur: 0.05 })
    }

    function drawFlasks(now) {
        flasks = flasks.filter(function(f) { return now < f.t + C.ice.fly * 1000 })
        flasks.forEach(function(f) {
            var k = (now - f.t) / C.ice.fly / 1000, o = { pos: [f.x * k, 0.4 + Math.sin(k * Math.PI) * 4, f.from + (f.z - f.from) * k], scale: 1.3, roll: k * 9, lean: 0.4 }
            gl.body(kit.liquid, Object.assign({ stretch: [1, 0.8, 1], mul: [0.45, 0.80, 1] }, o)); gl.glass(kit.beaker, Object.assign({ mul: [0.85, 0.94, 0.97] }, o))
        })
    }

    function drawVials(g, now) {
        g.vials.forEach(function(v) {
            var t = g.tiles[v.tile], p = env.at(t.x, t.z), s = vials[v.id] || (vials[v.id] = { born: now }), k = since(now, s.born, 700), y = 0.34 + (reduced ? 0 : k < 0.6 ? 9 * (1 - Math.pow(k / 0.6, 2)) : Math.abs(Math.sin((k - 0.6) / 0.4 * Math.PI * 2)) * 0.5 * (1 - k))
            var hue = [M.tint(1), M.tint(5), M.tint(4), M.tint(6), M.tint(2), M.tint(3)], n = now / 420 % 6, c = M.mix(hue[Math.floor(n)], hue[(Math.floor(n) + 1) % 6], n % 1), sway = reduced ? 0 : Math.sin(now / 210) * 0.10
            gl.mark(kit.disc, { pos: [p.x, 0.36, p.z], scale: 1.25 + Math.sin(now / 200) * 0.1, mul: c, alpha: 0.65, soft: true })
            gl.body(kit.liquid, { pos: [p.x, y, p.z], scale: 1.15, stretch: [1, 0.75, 1], roll: sway, lean: 0.1, mul: c })
            for (var i = 0; i < 3; i++) { var b = (now / 900 + i * 0.33) % 1; gl.body(kit.ball, { pos: [p.x + Math.sin(i * 2.6 + now / 300) * 0.2, y + 0.9 + b * 0.9, p.z], scale: 0.09 * Math.sin(b * Math.PI), mul: M.mix(c, [1, 1, 1], 0.4), ghost: true }) }
            gl.glass(kit.beaker, { pos: [p.x, y, p.z], scale: 1.15, roll: sway, lean: 0.1, mul: [0.85, 0.94, 0.97] })
        })
        Object.keys(vials).forEach(function(id) { if (!g.vials.some(function(v) { return String(v.id) === id })) delete vials[id] })
    }

    function draw(g, now) {
        abroad = {}
        g.units.forEach(function(u) { if (u.o === LUMP) abroad[u.home] = true })
        drawLamp(1 - env.viewer(), now); drawLamp(env.viewer(), now)
        g.tiles.forEach(function(t) { drawTile(t, g, now) })
        drawMother(0, g, now); drawMother(1, g, now)
        drawVials(g, now); drawFlasks(now)
        Object.keys(units).forEach(function(id) { if (units[id].u && !units[id].from) drawUnit(units[id], g, now) })
        clouds = clouds.filter(function(c) { return now < c.t + c.life && Math.hypot(c.a.x - c.b.x, c.a.z - c.b.z) < 2 })
        clouds.forEach(function(c) { drawCloud(c, now) })
        shots = shots.filter(function(s) { return now < s.t + s.life })
        shots.forEach(function(s) { var k = (now - s.t) / s.life, x = s.a.x + (s.b.x - s.a.x) * k, y = 0.75 + Math.sin(k * Math.PI) * 0.9, z = s.a.z + (s.b.z - s.a.z) * k; for (var i = 0; i < 3; i++) gl.body(kit.drop, { pos: [x - (s.b.x - s.a.x) * i * 0.07, y - i * 0.05, z - (s.b.z - s.a.z) * i * 0.07], scale: (0.21 - i * 0.055) * s.big, stretch: [1 + Math.sin(now / 30) * 0.15, 1 - Math.sin(now / 30) * 0.15, 1], mul: s.colour }) })
        waves = waves.filter(function(w) { return now < w.t + 520 })
        waves.forEach(function(w) { var k = (now - w.t) / 520; gl.mark(kit.hoop, { pos: [w.x, 0.30, w.z], scale: 0.4 + (1 - Math.pow(1 - k, 2)) * (w.wide ? C.lamp.radius : C.boom.radius * (w.small ? 0.7 : 1.3)), mul: w.colour || [1, 0.62, 0.15], alpha: 1 - k }) })
        drawThrown(now)
    }
    // Things between the dish and our eyes: newcomers in the air and those who hit the glass.
    function drawAir(g, now) {
        Object.keys(units).forEach(function(id) { if (units[id].u && units[id].from && units[id].fly) drawUnit(units[id], g, now) })
        drawSplats(now)
    }

    // ---------- numbers ----------
    var PLATE = [0.97, 0.16], TEXT = [0.10, 1]
    function plates(g, now) {
        Object.keys(units).map(function(id) { return units[id] }).filter(function(s) { return s.u && !s.from }).sort(function(a, b) { return a.z - b.z }).forEach(function(s) {
            var side = skin(s.u), big = LOOK * H.size(s.u.v)
            // Mold is nobody's soldier: no number, a beaten lump only gets smaller.
            if (s.u.o === LUMP) return
            // Mine carry the number at their feet, the rival's above the cap, so in a scuffle nobody's face is covered.
            gl.plate(Math.max(1, Math.ceil(s.u.n)), s.x, (s.y || 0) + (side ? 1.42 * big + s.a.cap * 0.5 : 0.14), s.z + (side ? -0.55 : 0.62) * big, 0.40 + big * 0.08, 11.5, PLATE[side], TEXT[side])
        })
        g.bases.forEach(function(id, p) { var side = p === env.viewer() ? 0 : 1; gl.plate('♥' + Math.max(0, Math.ceil(g.players[p].hp)), mothers[p].x, 0.35, mothers[p].z + 1.25, 0.66, 15, PLATE[side], TEXT[side]) })
        g.vials.forEach(function(v) { var t = g.tiles[v.tile], p = env.at(t.x, t.z); gl.plate('?', p.x, 1.0, p.z + 0.62, 0.56 + (reduced ? 0 : Math.sin(now / 180) * 0.04), 14, 0.97, 0.10) })
    }

    // Where a fighter that belongs to this mushroom of the dish is now; the fallen ones crawl out from under their mother.
    function where(home, p) {
        var id = Object.keys(units).find(function(k) { return units[k].u && units[k].u.home === home })
        return id ? { x: units[id].x, z: units[id].z } : { x: mothers[p].x || 0, z: mothers[p].z || 0 }
    }

    window.petriField = { init: init, where: where, reset: reset, launch: launch, play: play, sync: sync, draw: draw, drawAir: drawAir, plates: plates, front: front }
})()
