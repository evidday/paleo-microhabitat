// State of a match. Discrete actions come through store handlers, fights and mold through update().
// All chance comes from store.prng, so a list of actions with their ticks replays a match exactly.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, B = petriBattle

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 90) g.events.shift()
    }
    function pick(list) { return list[store.prng.next(0, list.length - 1)] }
    function chance() { return store.prng.next(0, 9999) / 10000 }
    // One of the keys of { key: weight }.
    function roll(odds) {
        var k = Object.keys(odds), left = chance() * k.reduce(function(s, x) { return s + odds[x] }, 0), i = 0
        while (i < k.length - 1 && left >= odds[k[i]]) left -= odds[k[i++]]
        return Number(k[i])
    }

    function create(mode, level) {
        var g = {
            phase: 'play', mode: mode === 'room' ? 'room' : 'solo', level: level || 0, mood: store.prng.next(0, 999), time: 0, round: 0, stage: 'grow', left: C.patience, victor: -1,
            bases: C.bases.slice(), nextId: 0, tiles: [], pools: [], units: [], players: [], over: false, rotted: false, bitten: false, log: [], winner: null, cause: '', events: [], eventId: 0
        }
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: g.bases.indexOf(i) >= 0 ? 'mother' : 'soil' }) })
        g.bases.forEach(function(id, p) {
            var pl = { cells: [], rot: [], drops: Math.round(C.drops.start * R.share(g, p)), hp: C.mother, best: 0, wins: 0, eaten: 0, strains: {}, shelf: [], gifts: [], step: 'pick', aim: -1, call: null }
            for (var i = 0; i < D.ALL; i++) { pl.cells.push(null); pl.rot.push(0) }
            g.players.push(pl)
        })
        g.players.forEach(function(pl) { stock(g, pl) })
        note(g)
        return g
    }
    // The lab journal: the health of both mothers and the mold.
    function note(g) { g.log.push([g.players[0].hp, g.players[1].hp, R.filth(g)]) }
    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // ---------- the shelf and the dish ----------
    function draw(g) {
        var weights = {}, c, v, K = C.kinds
        Object.keys(K).forEach(function(k) { if (K[k].odds) weights[k] = K[k].odds })
        c = roll(weights)
        v = Math.min(K[c].most, roll(C.odds[Math.min(C.odds.length - 1, g.round)]))
        return { id: ++g.nextId, v: v, c: c }
    }
    function stock(g, pl) { pl.shelf = []; for (var i = 0; i < C.shelf; i++) pl.shelf.push(draw(g)) }
    // Three flasks to choose one from, all different.
    function present(pl) { var left = Object.keys(C.strains); pl.gifts = []; while (pl.gifts.length < C.gifts.count) { var name = pick(left); left.splice(left.indexOf(name), 1); pl.gifts.push(name) } }
    // An empty shelf is filled for nothing.
    function refill(g, pl) { if (!pl.shelf.some(Boolean)) stock(g, pl) }
    function fuse(g, o, from, to) {
        var pl = g.players[o], a = pl.cells[from], b = pl.cells[to]
        pl.cells[from] = null
        pl.cells[to] = { id: b.id, v: b.v * 2, c: b.c }
        pl.best = Math.max(pl.best, b.v * 2)
        emit(g, 'fuse', { o: o, from: from, to: to, unit: b.id, gone: a.id, c: b.c, v: b.v * 2, star: R.star(pl.cells[to]) && !R.star(b) })
    }
    // A crowded dish is hot: mold takes places when there are too many. In a cool one places get clean.
    function steam(g, o) {
        var pl = g.players[o], list = D.doomed(pl.cells, pl.rot), lost = []
        if (list.length) {
            list.forEach(function(i) { var m = pl.cells[i]; if (m) lost.push({ cell: i, id: m.id, v: m.v, c: m.c }); pl.cells[i] = null; pl.rot[i] = 1 })
            emit(g, 'spoil', { o: o, cells: list, lost: lost })
            return
        }
        for (var n = 0, i; n < C.clean && (i = pl.rot.lastIndexOf(1)) >= 0; n++) { pl.rot[i] = 0; list.push(i) }
        if (list.length) emit(g, 'clean', { o: o, cells: list })
    }

    // ---------- the shared dish ----------
    // A small pool in front of each side and two rich ones in the middle, never equal by plan. Both sides are equally far from all of them.
    function feed(g) {
        var P = C.pools, small = P.near.food + P.near.more * g.round, rich = P.rich.total + P.rich.more * g.round, left = Math.round(rich * (P.rich.least + chance() * (1 - 2 * P.rich.least)))
        g.pools = [[0, P.near.z, small], [-P.rich.x, 0, left], [P.rich.x, 0, rich - left], [0, -P.near.z, small]].map(function(q) { return { id: ++g.nextId, x: q[0], z: q[1], food: q[2], full: q[2], life: P.rot, who: -1 } })
    }
    // Broth that nobody drank in time gets up as a lump of mold with the same number.
    function rot(g, q) {
        var n = Math.ceil(q.food), u = g.units.filter(function(w) { return w.o === B.MOLD && w.n > 0 && Math.hypot(w.x - q.x, w.z - q.z) < C.mold.merge })[0]
        q.food = 0
        if (u) { u.v += n; u.n += n }
        else { u = B.enlist(g, B.MOLD, n, 0, q.x, q.z); u.cool = 0.8 }
        emit(g, 'rot', { x: q.x, z: q.z, v: n, unit: u.id })
    }
    // Everybody who can fight comes out to the shared dish and waits for the choice of a pool. Mold sleeps where it lay.
    function deploy(g) {
        g.stage = 'aim'; g.left = C.patience
        feed(g)
        emit(g, 'stage', { key: 'aim', round: g.round })
        var posts = g.players.map(function(pl) { pl.aim = -1; pl.call = null; return R.posts(pl) }), count = [0, 0]
        for (var n = 0; n < Math.max(posts[0].length, posts[1].length); n++) [n % 2, 1 - n % 2].forEach(function(p) {
            var pl = g.players[p], at = posts[p][n], s = p ? -1 : 1, m = at && pl.cells[at.cell]
            if (!m) return
            emit(g, 'send', { o: p, cell: at.cell, unit: enter(g, p, m, at.x * s, at.z * s, m.id) })
            if (pl.strains.twin && ++count[p] % Math.max(1, 4 - pl.strains.twin) === 0) emit(g, 'send', { o: p, cell: at.cell, unit: enter(g, p, m, (at.x + 0.5) * s, (at.z + 0.4) * s, 0) })
        })
    }
    // Both have chosen: the squads run.
    function clash(g) {
        g.stage = 'fight'; g.left = C.fight.time; g.victor = -1; g.over = false
        emit(g, 'stage', { key: 'fight', round: g.round })
        // Whoever did not choose in time goes to his own small pool.
        g.players.forEach(function(pl, p) { var q = g.pools[pl.aim < 0 ? p * 3 : pl.aim]; pl.call = { id: ++g.nextId, x: q.x, z: q.z } })
    }
    // `home` ties a fighter to its place in the dish.
    function enter(g, p, m, x, z, home) { var u = B.enlist(g, p, m.v, m.c, x, z); u.home = home; return u.id }
    function battle(g, dt) {
        B.step(g, dt, emit)
        g.pools.forEach(function(q) { if (q.food > 0 && (q.life -= dt) <= 0) rot(g, q) })
        g.left -= dt
        var alive = [0, 1].map(function(p) { return g.units.some(function(u) { return u.o === p }) })
        if (!g.over && !(alive[0] && alive[1])) {
            g.over = true
            g.left = Math.min(g.left, alive[0] || alive[1] ? C.fight.rout : 0.8)
            emit(g, 'rout', { o: alive[0] ? 0 : alive[1] ? 1 : -1 })
        }
        // Nobody to fight and nothing to drink: no need to wait.
        if (g.over && !g.pools.some(function(q) { return q.food > 0 }) && !g.units.some(function(u) { return u.o === B.MOLD })) g.left = Math.min(g.left, 0.8)
        if (g.left <= 0) settle(g)
    }
    // Whoever has more left leaps on the rival's mother with everything that is over. Then the leftovers rot.
    function settle(g) {
        var sum = [0, 1].map(function(p) { return g.units.reduce(function(s, u) { return s + (u.o === p ? u.n : 0) }, 0) }), harm = Math.ceil(Math.abs(sum[0] - sum[1]) * C.fight.harm - 1e-9)
        g.victor = harm ? sum[0] > sum[1] ? 0 : 1 : -1
        if (g.victor >= 0) {
            // A hurt mother cries: her tears are drops for the beaten side.
            var foe = g.players[1 - g.victor], tears = C.drops.tears + C.drops.tearsMore * g.round
            foe.hp = Math.max(0, foe.hp - harm)
            foe.drops += tears
            emit(g, 'leap', { o: g.victor, harm: harm, tears: tears })
            if (foe.hp <= 0) { finish(g, g.victor, 'mother'); return }
        }
        g.stage = 'mold'; g.left = C.after.time; g.rotted = false; g.bitten = false
        g.players.forEach(function(pl) { pl.call = null })
        emit(g, 'stage', { key: 'mold', round: g.round })
    }

    // ---------- the leftovers ----------
    function aftermath(g, dt) {
        g.left -= dt
        if (!g.rotted && g.left <= C.after.rot) { g.rotted = true; g.pools.forEach(function(q) { if (q.food > 0) rot(g, q) }) }
        if (!g.bitten && g.left <= C.after.rot / 2) {
            // Living mold bites both mothers.
            g.bitten = true
            var harm = Math.floor(R.filth(g) * C.mold.harm)
            if (harm > 0) {
                g.players.forEach(function(pl) { pl.hp = Math.max(0, pl.hp - harm) })
                emit(g, 'bite', { harm: harm })
            }
        }
        if (g.left > 0) return
        var a = g.players[0].hp, b = g.players[1].hp
        if (a <= 0 || b <= 0) { finish(g, a > 0 ? 0 : b > 0 ? 1 : -1, 'mold'); return }
        if (g.round === C.rounds - 1) { finish(g, a === b ? -1 : a > b ? 0 : 1, 'time'); return }
        note(g)
        g.round++
        g.stage = 'grow'; g.left = C.patience
        // Mold stays on the field and sleeps; the mushrooms go home.
        g.units = g.units.filter(function(u) { return u.o === B.MOLD })
        g.units = g.units.reduce(function(list, u) {
            var w = list.filter(function(w) { return Math.hypot(w.x - u.x, w.z - u.z) < C.mold.merge })[0]
            if (w) w.v += u.v; else list.push(u)
            return list
        }, [])
        g.units.forEach(function(u) { u.n = u.v; u.frost = 0; u.nap = false; u.foe = 0 })
        g.pools = []
        emit(g, 'stage', { key: 'grow', round: g.round })
        g.players.forEach(function(pl, p) {
            pl.drops += Math.round((C.drops.round + C.drops.more * g.round) * R.share(g, p)) + (pl.strains.dew || 0) * C.dew
            pl.step = C.gifts.rounds.indexOf(g.round) >= 0 ? 'gift' : 'pick'
            if (pl.step === 'gift') present(pl)
            steam(g, p)
            stock(g, pl)
        })
    }

    // Continuous part: called once per store.tick() with a fixed step.
    function update(dt) {
        var g = store.state.petri
        if (!g || g.phase !== 'play') return
        g.time += dt
        if (g.stage === 'fight') { battle(g, dt); return }
        if (g.stage === 'mold') { aftermath(g, dt); return }
        var a = g.players[0], b = g.players[1], grow = g.stage === 'grow', one = grow ? a.step === 'ready' : a.aim >= 0, two = grow ? b.step === 'ready' : b.aim >= 0
        // Friends do not wait for each other for ever.
        if (g.mode === 'room' && one !== two && (g.left -= dt) <= 0) one = two = true
        if (one && two) (grow ? deploy : clash)(g)
    }

    // An action is allowed only at its own step.
    function on(type, step, fn) {
        store.register(type, function(state, a) {
            var g = state.petri
            if (g.phase === 'play' && a && g.players[a.o] && (step === 'aim' ? R.aims(g, a.o) : R.at(g, a.o, step))) fn(g, g.players[a.o], a)
        }, 'petri')
    }

    function init() {
        store.state.petri = { phase: 'setup', events: [], eventId: 0 }
        store.register('P_START', function(state, a) { state.petri = create(a && a.mode, a && a.level) }, 'petri')
        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) { if (a && a.game) state.petri = a.game }, 'petri')

        // One flask of three.
        on('P_GIFT', 'gift', function(g, pl, a) {
            var name = pl.gifts[a.i]
            if (!name) return
            pl.strains[name] = (pl.strains[name] || 0) + 1
            pl.gifts = []
            pl.step = 'pick'
            emit(g, 'gift', { o: a.o, i: a.i, strain: name })
        })
        // Take one from the shelf. The others wait.
        on('P_BUY', 'pick', function(g, pl, a) {
            var one = pl.shelf[a.i]
            if (R.no(pl, one)) return
            var seat = D.seat(pl.cells, pl.rot, one), twin = seat < 0 ? pl.cells.findIndex(function(m) { return D.alike(m, one) }) : -1
            pl.drops -= one.v
            pl.shelf[a.i] = null
            // No free place is left: it fuses with its twin at once.
            if (twin >= 0) { var b = pl.cells[twin]; pl.cells[twin] = { id: b.id, v: b.v * 2, c: b.c }; pl.best = Math.max(pl.best, b.v * 2) }
            else { pl.cells[seat] = { id: one.id, v: one.v, c: one.c }; pl.best = Math.max(pl.best, one.v) }
            emit(g, 'buy', { o: a.o, i: a.i, unit: twin >= 0 ? pl.cells[twin].id : one.id, c: one.c, v: one.v, cell: twin >= 0 ? twin : seat, fused: twin >= 0 })
            refill(g, pl)
        })
        on('P_SHAKE', 'pick', function(g, pl, a) {
            if (pl.drops < C.shake) return
            pl.drops -= C.shake
            stock(g, pl)
            emit(g, 'shake', { o: a.o })
        })
        // From the shop to the dish and back, from the dish to the field.
        on('P_DISH', 'pick', function(g, pl) { pl.step = 'dish' })
        on('P_SHOP', 'dish', function(g, pl) { pl.step = 'pick' })
        on('P_READY', 'dish', function(g, pl, a) { pl.step = 'ready'; emit(g, 'ready', { o: a.o }) })
        // Two equal ones become one twice as big: `a` hops on `b`. Without `a` the nearest twin comes.
        on('P_FUSE', 'dish', function(g, pl, a) {
            var from = a.a === undefined ? D.twin(pl.cells, a.b) : a.a
            if (from !== a.b && D.alike(pl.cells[from], pl.cells[a.b])) fuse(g, a.o, from, a.b)
        })
        // Whoever is taken out of the dish turns into the same drops again.
        on('P_SELL', 'dish', function(g, pl, a) {
            var m = pl.cells[a.a]
            if (!m) return
            pl.cells[a.a] = null
            pl.drops += m.v
            emit(g, 'sell', { o: a.o, cell: a.a, unit: m.id, c: m.c, v: m.v })
        })
        // The squad goes to one of the pools. The rival learns it only when both run.
        on('P_AIM', 'aim', function(g, pl, a) { if (g.pools[a.i]) { pl.aim = a.i; emit(g, 'aim', { o: a.o, i: a.i }) } })
    }

    window.petriSystem = { init: init, update: update }
})()
