// The shared dish on screen: pools of drops, lumps of mold, marching and brawling mushrooms, mothers. Words are not needed here: only numbers of pools and hearts, and bars of health. Reads state and events, never changes the game.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, H = petriHero, HEX = C.hex
    var gl, kit, env, reduced, units = {}, thrown = [], shots = [], waves = [], clouds = [], splats = [], pools = {}, mothers = [{}, {}], stain = 0, clock = 0

    var MOLD = [0.42, 0.50, 0.28], LUMP = 2, LOOK = 1.18, truce = false, flag = null
    function init(e) { env = e; gl = e.gl; kit = e.kit; reduced = e.reduced }
    function reset() { units = {}; thrown = []; shots = []; waves = []; clouds = []; splats = []; pools = {}; mothers = [fresh(), fresh()]; flag = null }
    function fresh() { return { a: H.actor() } }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    function since(now, t, life) { return t === undefined || now < t ? 1 : Math.min(1, (now - t) / life) }
    function skin(u) { return u.o === env.viewer() ? 0 : 1 }
    function who(id) { return id < 0 ? mothers[-1 - id] : units[id] }

    // ---------- events ----------
    // A mushroom from a dish jumps to the table: `from` is a place close to the eye where the dish seems to be.
    function launch(id, from, now) { units[id] = { x: from.x, z: from.z, from: from, t: now, a: H.actor() } }

    function play(e, g, now) {
        var a, b, p, t, mine = e.o === env.viewer()
        if (e.kind === 'blow' || e.kind === 'heal') {
            a = who(e.a); b = who(e.b)
            if (!a || !b || a.x === undefined || b.x === undefined) return
            var dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, far = d > 1.35, c = a.u && a.u.c
            H.strike(a.a, now, dx / d, dz / d)
            if (far) shots.push({ a: { x: a.x, z: a.z }, b: b, t: now, life: 300, colour: e.kind === 'heal' ? [0.1, 0.85, 0.4] : c ? M.tint(c) : [0.92, 0.94, 0.95], big: a.u ? H.size(a.u.v) : 1.2 })
            if (e.kind === 'heal') { b.healed = now + 220; env.burst(b.x, b.z, [0.15, 0.85, 0.42], 3, 0.7); petriSound.play('heal', e.id); return }
            H.suffer(b.a, now + (far ? 260 : 110), e.strong, dx / d, dz / d)
            if (b.u) {
                env.burst(b.x, b.z, M.tint(b.u.c), e.strong ? 6 : 2, 1.2)
                env.stain(b.x, b.z, M.tint(b.u.c), e.strong ? 0.5 : 0.22, 0.035, 1.2)
                if (e.strong && e.id % 3 === 0) env.toss('star', b.x, b.z, 3)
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
            petriSound.play('belly', e.id); petriSound.play('fly', e.id)
        }
        if (e.kind === 'fall') {
            p = units[e.unit] || env.at(e.x, e.z)
            if (e.o === LUMP) { env.burst(p.x, p.z, MOLD, 20, 2.6); petriSound.play('burp', e.id); return }
            // The beaten one leaves the dish in one of three ways: spinning aside, like a balloon, or right into the glass before our eyes.
            var way = e.id % 5 === 0 && !splats.length && e.v >= 8 && !reduced ? 'splat' : e.id % 3 === 0 ? 'balloon' : 'spin'
            ;(way === 'splat' ? splats : thrown).push({ x: p.x, z: p.z, y: p.y || 0, t: now, u: { o: e.o, v: e.v, c: e.c }, dir: e.id % 2 ? 1 : -1, way: way, seed: e.id })
            env.burst(p.x, p.z, M.tint(e.c), 14, 2.4)
            env.stain(p.x, p.z, M.tint(e.c), 0.9, 0.07, 2.4)
            g.units.forEach(function(u) { var s = units[u.id]; if (s && u.o !== e.o && Math.hypot(s.x - p.x, s.z - p.z) < 1.9) s.a.cheer = now + 200 })
            petriSound.play('fly', e.id)
        }
        // A lullaby: a purple ring runs to the victim, and it nods off.
        if (e.kind === 'lull') {
            a = units[e.a]; b = units[e.b]
            if (!a || !b || a.x === undefined || b.x === undefined) return
            H.strike(a.a, now, 0, 0)
            shots.push({ a: { x: a.x, z: a.z }, b: b, t: now, life: 300, colour: [0.63, 0.24, 0.94], big: 0.9 })
            waves.push({ x: b.x, z: b.z, t: now + 260, colour: [0.63, 0.24, 0.94], small: true })
            petriSound.play('snore', e.id)
        }
        if (e.kind === 'sweep') { p = env.at(e.x, e.z); waves.push({ x: p.x, z: p.z, t: now, colour: [1, 1, 1], small: true }); if (e.v >= 32) env.jolt() }
        // Broth: it is poured, drunk drop by drop, or it goes bad.
        if (e.kind === 'food') { p = env.at(e.x, e.z); waves.push({ x: p.x, z: p.z, t: now, colour: petriBar.DROP, small: true }) }
        if (e.kind === 'gain') { p = env.at(e.x, e.z); env.stain(p.x, p.z, petriBar.DROP, 0.3, 0.05, 1); if (mine) petriSound.play('munch', e.id) }
        if (e.kind === 'rot') {
            p = env.at(e.x, e.z)
            env.burst(p.x, p.z, MOLD, 14, 2)
            petriSound.play('burp', e.id)
        }
        if (e.kind === 'bite') { mothers.forEach(function(m, q) { env.word('−' + e.harm, m.x, m.z, '#4c5a22', 2000); env.burst(m.x, m.z, MOLD, 16, 2); H.suffer(m.a, now, false, 0, 1) }); petriSound.play('burp', e.id) }
        if (e.kind === 'leap') {
            var target = mothers[1 - e.o], n = 0
            g.units.forEach(function(u) { var s = units[u.id]; if (s && u.o === e.o) { s.from = null; s.leap = { t: now + n * 90, x: s.x, z: s.z, dx: (n % 5 - 2) * 0.5 }; n++ } })
            env.word('−' + e.harm, target.x, target.z, '#c7240f', 2200)
        }
    }

    // ---------- state to sprites ----------
    function sync(g, now, dt) {
        var alive = {}, ease = 1 - Math.exp(-dt * 0.013)
        clock = dt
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
    // A pool is a heap of drops, exactly as many as its number says. Before it goes bad it turns brown and shivers.
    var DRY = [0.40, 0.34, 0.16], GOLDEN = 2.39996
    function drawPools(g, now) {
        var alive = {}
        g.pools.forEach(function(q) {
            if (!(q.food > 0)) return
            var p = env.at(q.x, q.z), s = pools[q.id] || (pools[q.id] = { born: now, late: 0 }), n = Math.ceil(q.food), late = g.stage === 'mold' ? 1 : g.stage === 'fight' ? Math.max(0, Math.min(1, 1 - q.life / 5)) : 0, i
            alive[q.id] = true
            s.late += (late - s.late) * Math.min(1, clock * 0.004)
            s.size = (s.size || 0) + (Math.sqrt(q.food / 16) - (s.size || 0)) * Math.min(1, clock * 0.008)
            var r = Math.min(2.0, 0.85 + 0.80 * s.size), c = M.mix(petriBar.DROP, DRY, s.late * 0.85), shiver = reduced ? 0 : Math.sin(now / 24 + q.id) * 0.05 * s.late, size = Math.min(0.27, r / Math.sqrt(n) * 0.62)
            s.x = p.x; s.z = p.z; s.r = r
            gl.mark(kit.disc, { pos: [p.x, 0.02, p.z], scale: r * 1.55, mul: M.mix([1, 0.72, 0.82], DRY, s.late), alpha: 0.8, soft: true })
            gl.colony({ kind: 0, pos: [p.x + shiver, 0, p.z], grow: [r * 1.28, 0.20, 0.15, q.id * 2.4], heart: M.mix([0.86, 0.30, 0.46], DRY, s.late * 0.9), body: M.mix([1, 0.62, 0.74], DRY, s.late * 0.8), pale: M.mix([1, 0.95, 0.96], MOLD, s.late * 0.8), alpha: 1, coat: 9 })
            for (i = 0; i < n; i++) {
                var far = Math.sqrt((i + 0.5) / n) * r * 0.86, a = i * GOLDEN + q.id, in1 = reduced ? 1 : back(since(now, s.born + i * 22, 260)), wob = reduced ? 0 : Math.sin(now / 300 + i * 1.7) * 0.02
                gl.body(kit.drop, { pos: [p.x + shiver + Math.cos(a) * far, 0.20 + 0.10 * (1 - far / r) + wob, p.z + Math.sin(a) * far * 0.96], scale: size * in1 + 0.001, stretch: [1, 0.86, 1], mul: i % 5 ? c : M.mix(c, [1, 1, 1], 0.25) })
            }
            if (s.late > 0.4 && !reduced) for (i = 0; i < 4; i++) { var t = (now / 1500 + i * 0.25 + q.id * 0.37) % 1; gl.body(kit.puff, { pos: [p.x + Math.sin(q.id + i * 3 + t * 4) * r * 0.7, 0.4 + t * 1.5, p.z + Math.cos(q.id * 2 + i * 2) * r * 0.6], scale: 0.002 + 0.11 * Math.sin(t * Math.PI), mul: MOLD, ghost: true }) }
        })
        Object.keys(pools).forEach(function(id) { if (!alive[id]) delete pools[id] })
    }
    function eyes(x, y, z, k, open, lid, look) {
        ;[-1, 1].forEach(function(side) {
            gl.body(kit.ball, { pos: [x + side * 0.22 * k, y, z], scale: 0.19 * open * k, stretch: [1, lid, 1], mul: [1, 1, 0.94] })
            gl.body(kit.ball, { pos: [x + (side * 0.22 + look) * k, y + 0.07 * k, z + 0.13 * k], scale: 0.095 * open * k, stretch: [1, lid, 1], mul: [0.03, 0.03, 0.03], ghost: true })
        })
    }
    function frozenNow(u) { return u.frost > 0 && !u.nap }
    // A lump of mold on the move: a hairy hill with eyes, a mouth and two furry paws. Between the fights it dozes.
    function drawLump(s, now) {
        var u = s.u, a = s.a, big = (0.70 + Math.log2(Math.max(1, u.v)) * 0.15) * (0.6 + 0.4 * Math.max(0, u.n) / u.v), k = Math.max(0.05, since(now, s.born, 500)), rest = truce && !frozenNow(u), blow = (now - a.blow) / 340, hit = (now - a.hit) / 380, frozen = frozenNow(u), calm = reduced || frozen
        var hop = calm || s.go < 0.02 ? 0 : Math.abs(Math.sin(now / 130 + u.id)), lunge = blow > 0 && blow < 1 ? Math.sin(blow * Math.PI) * 0.45 : 0, hurt = hit > 0 && hit < 1 ? Math.sin(hit * Math.PI) : 0
        var x = s.x + a.dx * lunge + (a.kx || 0) * hurt * 0.3, z = s.z + a.dz * lunge + (a.kz || 0) * hurt * 0.3, r = big * k * (1 + hurt * 0.25), high = big * k * (0.95 + hop * 0.22 - hurt * 0.45 + (calm ? 0 : Math.sin(now / 300 + u.id) * 0.04)), front = z + r * 0.62
        s.y = 0
        gl.mark(kit.disc, { pos: [x + 0.05, 0.03, z + 0.05], scale: r * 1.15, mul: [0.02, 0.02, 0.03], alpha: 0.55, soft: true })
        gl.colony({ kind: 3, pos: [x, hop * 0.12, z], grow: [r, high, 0.40 * big * k, u.id * 1.3], heart: [0.10, 0.15, 0.05], body: frozen ? [0.50, 0.68, 0.72] : [0.36, 0.48, 0.20], pale: frozen ? [0.86, 0.95, 1] : [0.78, 0.84, 0.62], alpha: 1, coat: 13, flash: hit > 0 && hit < 0.2 ? 0.35 : 0 })
        eyes(x, high * 0.92, front - r * 0.10, big * 1.15, k, hurt || u.nap ? 0.25 : rest ? 0.45 : 1, calm ? 0 : Math.sin(now / 700 + u.id) * 0.06)
        gl.body(kit.ball, { pos: [x, high * 0.55, front + r * 0.10], scale: big * 0.17, stretch: [1.5, 0.35 + lunge * 2.2 + hurt, 0.5], mul: [0.16, 0.02, 0.05], ghost: true })
        ;[-1, 1].forEach(function(side) { gl.body(kit.puff, { pos: [x + side * r * (0.98 - lunge * 0.5), high * (0.42 + lunge) + hop * side * 0.10, front - r * 0.25 + lunge * 0.7], scale: big * 0.20 * k, mul: frozen ? [0.75, 0.9, 1] : MOLD, fur: 0.10 }) })
        if (frozen) gl.glass(kit.ball, { pos: [x, high * 0.5, z], scale: big * 1.15, stretch: [1, 0.95, 1], mul: [0.6, 0.85, 1], frost: 0.6 })
    }

    // ---------- the choice ----------
    // While I choose where to go, every pool has a beating ring. An arrow stands over the chosen one until the squad has come.
    function drawChoice(g, now) {
        var me = g.players[env.viewer()], beat = reduced ? 0.5 : Math.sin(now / 240) * 0.5 + 0.5, hop = reduced ? 0.3 : Math.abs(Math.sin(now / 190)) * 0.5, q = g.pools[me.aim], p
        if (petriRules.aims(g, env.viewer())) g.pools.forEach(function(w) { p = env.at(w.x, w.z); gl.mark(kit.disc, { pos: [p.x, 0.03, p.z], scale: C.pools.radius * 1.15, mul: [1, 1, 1], alpha: 0.35 + beat * 0.35, soft: true }); gl.mark(kit.hoop, { pos: [p.x, 0.05, p.z], scale: C.pools.radius * (0.98 + beat * 0.07), mul: [1, 1, 1], alpha: 1 }) })
        if (g.stage === 'aim' && q) flag = { x: q.x, z: q.z, t: now }
        if (!flag || g.stage === 'mold' || g.stage === 'grow' || now > flag.t + 2600) return
        p = env.at(flag.x, flag.z)
        gl.mark(kit.hoop, { pos: [p.x, 0.05, p.z], scale: C.pools.radius, mul: [1, 1, 1], alpha: 0.9 })
        gl.body(kit.arrow, { pos: [p.x, 1.1 + hop, p.z], scale: 1.3, mul: [1, 1, 1], ghost: true })
    }
    // Feet stand on top of a colony, not inside it.
    function hill(x, z) {
        var h = 0
        Object.keys(pools).forEach(function(id) { var s = pools[id], d = Math.hypot(s.x - x, s.z - z) / (s.r * 1.28 || 1); if (d < 1) h = Math.max(h, 0.18 * Math.pow(1 - d * d, 0.6)) })
        return h
    }

    function drawUnit(s, g, now) {
        if (s.u.o === LUMP) { drawLump(s, now); return }
        var u = s.u, side = skin(u), asleep = u.frost > 0 && u.nap, frozen = u.frost > 0 && !u.nap, still = u.frost > 0, k = C.kinds[u.c], star = petriRules.star(u), big = LOOK * H.size(u.v) * (0.84 + 0.16 * Math.max(0, u.n) / u.v) * (s.born ? Math.max(0.01, back(since(now, s.born, 280))) : 1), quick = petriBattle.quick(u.v, 0.5)
        if (s.fly) {
            H.draw({ side: side, c: u.c, v: u.v, x: s.x, y: s.fly.y, z: s.z, scale: big * s.fly.k, roll: s.fly.spin, lean: 0.35, mood: 'happy', left: [-0.46, 0.98, 0.1, 1], right: [0.46, 0.98, 0.1, 1], dangle: 0.06, fine: true, over: true })
            return
        }
        // In a truce rivals only tease each other.
        if (truce && now > (s.tease || 0)) { if (s.tease && (u.id * 7 + Math.floor(now / 100)) % 3 === 0) s.a.cheer = now; s.tease = now + 2300 + u.id * 137 % 1900 }
        var soon = s.near && u.cool > 0 ? Math.max(0, 1 - u.cool / 0.42) : 0
        var p = H.pose(s.a, u, now, clock, { yaw: s.turn || 0, near: s.near, soon: still ? 0 : soon, moving: s.go > 0.03 && !still ? 1 : 0, quick: quick, shoots: k.reach > 1, healed: s.healed ? 1 - since(now, s.healed, 500) : 0 }, reduced || still)
        var y = s.y = (s.y || 0) + (hill(s.x, s.z) - (s.y || 0)) * 0.25, x = s.x + p.x, z = s.z + p.z
        gl.mark(kit.disc, { pos: [x + 0.05, y + 0.02, z + 0.05], scale: big * (0.78 - Math.min(0.4, p.y * 0.3)), mul: [0.02, 0.02, 0.03], alpha: 0.55 * (1 - Math.min(0.7, p.y * 0.8)), soft: true })
        var gifts = g.players[u.o].strains
        // Gloves and springs need the size of their owner, so they come after it is known.
        Object.assign(p, { side: side, c: u.c, v: u.v, x: x, y: y + p.y * big, z: z, scale: big, lean: 0.48 + p.lean, fine: big * env.scale() > 92, flash: frozen ? 0.25 : p.flash || 0, mul: frozen ? [0.75, 0.9, 1] : undefined })
        if (asleep) { p.mood = 'sleep'; p.roll += 0.30 + (reduced ? 0 : Math.sin(now / 420 + u.id) * 0.06); p.sy = (p.sy || 1) * 0.94 }
        petriBar.gloves(gifts, p)
        H.draw(p)
        petriBar.dress(gifts, p)
        if (asleep) H.bubble(x + 0.02 * big, y + 0.44 * big, z + 0.50 * big, big, now + u.id * 300, reduced)
        if (u.c === 6) gl.body(kit.glow, { pos: [x + 0.22 * big, p.y + 1.62 * big, z - 0.38 * big], scale: big * (0.09 + (Math.sin(now / 37 + u.id) + 1) * 0.045), mul: [1, 0.8, 0.3], ghost: true })
        if (frozen) gl.glass(kit.ball, { pos: [x, y + big * 0.62, z], scale: big * 0.95, stretch: [1, 1.05, 1], mul: [0.6, 0.85, 1], frost: 0.6 })
        // Dizzy stars around the head of somebody badly beaten.
        if (!reduced && !still && u.n < u.v * 0.34) for (var i = 0; i < 3; i++) { var a = now / 260 + i * 2.09; gl.body(kit.star, { pos: [x + Math.cos(a) * 0.55 * big, y + 1.5 * big + Math.sin(now / 200 + i) * 0.05, z + Math.sin(a) * 0.40 * big - 0.35 * big], scale: 0.12 * big, roll: a, lean: 0.8, ghost: true }) }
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

    function draw(g, now) {
        drawPools(g, now); drawChoice(g, now)
        drawMother(0, g, now); drawMother(1, g, now)
        Object.keys(units).forEach(function(id) { if (units[id].u && !units[id].from) drawUnit(units[id], g, now) })
        clouds = clouds.filter(function(c) { return now < c.t + c.life && Math.hypot(c.a.x - c.b.x, c.a.z - c.b.z) < 2 })
        clouds.forEach(function(c) { drawCloud(c, now) })
        shots = shots.filter(function(s) { return now < s.t + s.life })
        shots.forEach(function(s) { var k = (now - s.t) / s.life, x = s.a.x + (s.b.x - s.a.x) * k, y = 0.75 + Math.sin(k * Math.PI) * 0.9, z = s.a.z + (s.b.z - s.a.z) * k; for (var i = 0; i < 3; i++) gl.body(kit.drop, { pos: [x - (s.b.x - s.a.x) * i * 0.07, y - i * 0.05, z - (s.b.z - s.a.z) * i * 0.07], scale: (0.21 - i * 0.055) * s.big, stretch: [1 + Math.sin(now / 30) * 0.15, 1 - Math.sin(now / 30) * 0.15, 1], mul: s.colour }) })
        waves = waves.filter(function(w) { return now < w.t + 520 })
        waves.forEach(function(w) { var k = (now - w.t) / 520; if (k < 0) return; gl.mark(kit.hoop, { pos: [w.x, 0.30, w.z], scale: 0.4 + (1 - Math.pow(1 - k, 2)) * C.boom.radius * (w.small ? 0.7 : 1.3), mul: w.colour || [1, 0.62, 0.15], alpha: 1 - k }) })
        drawThrown(now)
    }
    // Things between the dish and our eyes: newcomers in the air and those who hit the glass.
    function drawAir(g, now) {
        Object.keys(units).forEach(function(id) { if (units[id].u && units[id].from && units[id].fly) drawUnit(units[id], g, now) })
        drawSplats(now)
    }

    // ---------- numbers ----------
    var OWN = [0.20, 0.78, 0.36], FOE = [0.93, 0.22, 0.15], GREEN = [0.55, 0.64, 0.25]
    function plates(g, now) {
        // Bars are for the fight only: how much is left of everybody.
        if (g.stage === 'fight') Object.keys(units).forEach(function(id) {
            var s = units[id], u = s.u, lump = u && u.o === LUMP, big
            if (!u || s.from) return
            big = lump ? 0.70 + Math.log2(Math.max(1, u.v)) * 0.15 : LOOK * H.size(u.v)
            gl.bar(s.x, (s.y || 0) + (lump ? 1.35 : 1.62) * big + Math.max(0, s.a.cap) * 0.5, s.z - 0.45 * big, 0.62 + big * 0.42, 7, u.n / u.v, lump ? GREEN : skin(u) ? FOE : OWN)
        })
        else g.units.forEach(function(u) { var s = units[u.id]; if (s && u.o === LUMP) gl.plate(Math.max(1, Math.ceil(u.n)), s.x, 0.14, s.z + 0.62 * (0.8 + Math.log2(Math.max(1, u.v)) * 0.14), 0.5, 13, [0.20, 0.27, 0.09], 1) })
        g.bases.forEach(function(id, p) { var side = p === env.viewer() ? 0 : 1; gl.plate('♥' + Math.max(0, Math.ceil(g.players[p].hp)), mothers[p].x, 0.35, mothers[p].z + 1.25, 0.66, 15, side ? 0.16 : 0.97, side ? 1 : 0.10) })
        g.pools.forEach(function(q) { if (!(q.food > 0)) return; var p = env.at(q.x, q.z); gl.plate(Math.ceil(q.food), p.x, 0.30, p.z + 0.45 + (pools[q.id] ? pools[q.id].r : 1), g.stage === 'aim' ? 1.0 : 0.70, g.stage === 'aim' ? 20 : 15, [1, 0.42, 0.64], 0.10) })
    }

    window.petriField = { eyes: eyes, init: init, reset: reset, launch: launch, play: play, sync: sync, draw: draw, drawAir: drawAir, plates: plates, front: front }
})()
