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
    // One of the keys of { key: chance }.
    function roll(odds) { var k = Object.keys(odds), left = chance(), i = 0; while (i < k.length - 1 && left >= odds[k[i]]) left -= odds[k[i++]]; return Number(k[i]) }
    function earn(pl, c, n) { var was = pl.drops[c]; pl.drops[c] = Math.min(C.drops.max, was + n); return pl.drops[c] - was }

    function create(mode, level) {
        var g = {
            phase: 'play', mode: mode === 'room' ? 'room' : 'solo', level: level || 0, mood: store.prng.next(0, 999), time: 0, round: 0, stage: 'grow', left: C.patience, victor: -1,
            bases: C.bases.slice(), nextId: 0, tiles: [], units: [], vials: [], throws: [], players: [], drop: 0, sprout: 0, rotted: false, log: [], winner: null, cause: '', events: [], eventId: 0
        }
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: g.bases.indexOf(i) >= 0 ? 'mother' : 'soil', c: 0, food: 0, life: 0, mold: 0 }) })
        g.bases.forEach(function(id, p) {
            var pl = { cells: [], drops: { 1: 0, 2: 0, 4: 0 }, hp: C.mother, best: C.startWith, wins: 0, eaten: 0, strains: {}, offer: null, ready: false, ice: 1, lamp: null }
            for (var i = 0; i < C.dishSize * C.dishSize; i++) pl.cells.push(null)
            g.players.push(pl)
            allow(g, p, C.drops.start)
        })
        // One small mushroom of every colour, the same for both.
        C.primaries.forEach(function(c) { [0, 1].forEach(function(p) { plant(g, p, { v: C.startWith, c: c }, -1) }) })
        feed(g, C.food.pairs)
        g.players.forEach(function(pl) { offer(g, pl) })
        note(g)
        return g
    }
    // The lab journal: the health of both mothers and the hexes of mold.
    function note(g) { g.log.push([g.players[0].hp, g.players[1].hp, R.rotten(g)]) }
    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // ---------- my dish ----------
    // `n` drops of every colour; a beginner's rival gets only a share of them.
    function allow(g, p, n) {
        var all = Math.round(n * 3 * R.share(g, p)), from = store.prng.next(0, 2)
        for (var i = 0; i < all; i++) earn(g.players[p], C.primaries[(from + i) % 3], 1)
    }
    function plant(g, p, one, i) {
        var pl = g.players[p], id = ++g.nextId, r = D.add(pl.cells, one.v, one.c, id)
        pl.cells = r.cells
        pl.best = Math.max(pl.best, r.v)
        emit(g, 'sprout', { o: p, i: i, unit: id, c: one.c, v: one.v, cell: r.cell, path: r.path, kicked: r.kicked })
    }
    // Three different ones by chance. While there are drops, two of them can be bought if possible, so nobody gets stuck.
    function offer(g, pl) {
        var list = [], odds = C.odds[Math.min(C.odds.length - 1, g.round)], rich = C.primaries.filter(function(c) { return pl.drops[c] > 0 }), flask = false, i, one
        function draw(c) { return { v: roll(odds) * (R.bits(c).length > 1 ? 2 : 1), c: c, strain: '' } }
        function same(x) { return list.some(function(y) { return y.c === x.c && y.v === x.v && y.strain === x.strain }) }
        for (i = 0; list.length < C.offers && i < 60; i++) {
            if (g.round && !flask && chance() < C.flask) { flask = true; list.push({ v: 0, c: 0, strain: pick(Object.keys(C.strains)) }); continue }
            one = draw(chance() < C.mix ? pick([3, 5, 6]) : pick(C.primaries))
            if (!same(one)) list.push(one)
        }
        for (i = 0; rich.length && i < 12 && list.filter(function(x) { return R.can(pl, x) }).length < 2; i++) {
            one = draw(pick(rich))
            // In a full dish only a bigger one finds a place.
            if (!R.can(pl, one)) one.v = Math.max(one.v, pl.cells[D.weakest(pl.cells)].v)
            var bad = list.findIndex(function(x) { return !R.can(pl, x) })
            if (!same(one)) list[bad] = one
        }
        pl.offer = { id: ++g.nextId, list: list }
    }
    // New food in `n` mirrored pairs of clean hexes, as many of every colour.
    function feed(g, n) {
        var free = R.soil(g).filter(function(t) { var m = g.tiles[R.mirror(t.id)]; return t.id < m.id && !t.food && !t.mold && !m.food && !m.mold }), bag = []
        while (n-- > 0 && free.length) {
            var t = free.splice(store.prng.next(0, free.length - 1), 1)[0]
            if (!bag.length) bag = C.primaries.slice()
            var c = bag.splice(store.prng.next(0, bag.length - 1), 1)[0]
            // Both hexes of a pair spoil at the same second of the fight.
            var life = store.prng.next(C.food.life[0] * 10, C.food.life[1] * 10) / 10
            ;[t, g.tiles[R.mirror(t.id)]].forEach(function(x) { x.c = c; x.food = 1; x.life = life; emit(g, 'food', { tile: x.id }) })
        }
    }

    // ---------- the fight ----------
    // Everybody jumps out of the dishes and stands on the field as in the dish. Rotten hexes get up too.
    function deploy(g) {
        g.stage = 'fight'; g.left = C.fight.time; g.units = []; g.vials = []; g.throws = []; g.victor = -1; g.over = false; g.sprout = 0
        g.drop = store.prng.next(C.vial.first[0] * 10, C.vial.first[1] * 10) / 10
        emit(g, 'stage', { key: 'fight', round: g.round })
        var count = [0, 0]
        for (var cell = 0; cell < C.dishSize * C.dishSize; cell++) [cell % 2, 1 - cell % 2].forEach(function(p) {
            var pl = g.players[p], m = pl.cells[cell], at = R.post(p, cell)
            if (!m) return
            emit(g, 'send', { o: p, cell: cell, unit: enter(g, p, m, at.x, at.z, m.id) })
            if (pl.strains.twin && ++count[p] % Math.max(1, 4 - pl.strains.twin) === 0) emit(g, 'send', { o: p, cell: cell, unit: enter(g, p, m, at.x + 0.4, at.z, 0) })
        })
        R.soil(g).forEach(function(t) { if (t.mold > 0) rise(g, t) })
        g.players.forEach(function(pl) { pl.ready = false; pl.ice = 1 })
    }
    // A rotten hex gets up as a lump of mold.
    function rise(g, t) { enter(g, B.MOLD, { v: C.mold.size[g.round], c: 0 }, t.x, t.z, t.id) }
    // Food that has lain too long goes bad: in a fight it gets up at once, after it in the next one.
    function rot(g, t, now) { t.food = 0; t.mold = 0.05; emit(g, 'rot', { tile: t.id }); if (now) rise(g, t) }
    // `home` ties a fighter to its place in the dish, mold to its hex.
    function enter(g, p, m, x, z, home) { var u = B.enlist(g, p, m.v, m.c, x, z); u.home = home; return u.id }
    // A mushroom rain: helpers for one fight, as big as the smallest one in the dish.
    function shower(g, p, n, x, z, v) {
        for (var i = 0; i < n; i++) { var a = i / n * 6.283, u = B.enlist(g, p, v, pick(C.primaries), x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4); R.inside(u); emit(g, 'send', { o: p, cell: -1, unit: u.id }) }
    }
    // Whoever reaches a vial first gets a surprise.
    function crack(g, u, vial) {
        var name = pick(C.surprises), mine = g.units.filter(function(w) { return w.o === u.o }), low = Math.min.apply(null, mine.map(function(w) { return w.v }))
        g.vials = g.vials.filter(function(v) { return v !== vial })
        if (name === 'rain') shower(g, u.o, C.vial.rain, u.x, u.z, Math.max(4, low))
        if (name === 'double') mine.forEach(function(w) { if (w.v === low) { w.v *= 2; w.n *= 2 } })
        if (name === 'giant') { u.v *= 2; u.n = u.v }
        if (name === 'clone') B.enlist(g, u.o, u.v, u.c, u.x + 0.4, u.z).n = u.n
        if (name === 'frost') g.units.forEach(function(w) { if (w.o !== u.o) w.frost = C.vial.frost })
        if (name === 'rainbow') { u.c = 7; u.n = u.v }
        emit(g, 'crack', { o: u.o, tile: vial.tile, name: name, unit: u.id })
    }
    function battle(g, dt) {
        B.step(g, dt, emit)
        g.throws = g.throws.filter(function(t) {
            t.left -= dt
            if (t.left > 0) return true
            g.units.forEach(function(w) { if (w.o !== t.o && Math.hypot(w.x - t.x, w.z - t.z) < C.ice.radius) w.frost = Math.max(w.frost, C.ice.frost) })
            emit(g, 'splash', { o: t.o, x: t.x, z: t.z })
        })
        if (g.drop > 0 && (g.drop -= dt) <= 0) { var spot = pick(R.soil(g).filter(function(t) { return Math.abs(t.z) < C.hex })); g.vials.push({ id: ++g.nextId, tile: spot.id }); emit(g, 'vial', { tile: spot.id }) }
        g.vials.slice().forEach(function(v) {
            var t = g.tiles[v.tile], u = g.units.find(function(w) { return w.o < 2 && w.n > 0 && w.frost <= 0 && Math.hypot(w.x - t.x, w.z - t.z) < 0.85 })
            if (u) crack(g, u, v)
        })
        R.soil(g).forEach(function(t) { if (t.food > 0 && (t.life -= dt) <= 0) rot(g, t, true) })
        // More food comes up while they fight, so the warm place keeps changing.
        if (g.sprout < C.food.later && C.fight.time - g.left >= C.food.first + g.sprout * C.food.every) { g.sprout++; feed(g, 1) }
        g.left -= dt
        var alive = [0, 1].map(function(p) { return g.units.some(function(u) { return u.o === p }) })
        if (!g.over && !(alive[0] && alive[1])) {
            g.over = true
            g.left = Math.min(g.left, alive[0] || alive[1] ? C.fight.rout : 0.8)
            emit(g, 'rout', { o: alive[0] ? 0 : alive[1] ? 1 : -1 })
        }
        // Nobody to fight and nothing to eat: no need to wait.
        if (g.over && !R.soil(g).some(function(t) { return t.food > 0 }) && !g.units.some(function(u) { return u.o === B.MOLD })) g.left = Math.min(g.left, 0.8)
        if (g.left <= 0) settle(g)
    }
    // Whoever has more left leaps on the rival's mother with everything that is over. Then the leftovers rot.
    function settle(g) {
        var sum = [0, 1].map(function(p) { return g.units.reduce(function(s, u) { return s + (u.o === p ? u.n : 0) }, 0) }), harm = Math.ceil(Math.abs(sum[0] - sum[1]) * C.fight.harm - 1e-9)
        g.victor = harm ? sum[0] > sum[1] ? 0 : 1 : -1
        if (g.victor >= 0) {
            // A hurt mother cries: her tears are drops for the beaten side.
            var foe = g.players[1 - g.victor], tears = []
            foe.hp = Math.max(0, foe.hp - harm)
            C.primaries.forEach(function(c) { for (var n = earn(foe, c, C.drops.tears); n > 0; n--) tears.push(c) })
            emit(g, 'leap', { o: g.victor, harm: harm, tears: tears })
            if (foe.hp <= 0) { finish(g, g.victor, 'mother'); return }
        }
        g.stage = 'mold'; g.left = C.after.time; g.vials = []; g.throws = []; g.rotted = false
        g.players.forEach(function(pl) { pl.lamp = null })
        emit(g, 'stage', { key: 'mold', round: g.round })
    }

    // ---------- the leftovers ----------
    function aftermath(g, dt) {
        g.left -= dt
        if (!g.rotted && g.left <= C.after.rot) {
            g.rotted = true
            R.soil(g).forEach(function(t) { if (t.food > 0) rot(g, t) })
        }
        if (g.left > 0) return
        if (R.rotten(g) >= C.mold.limit) { finish(g, -1, 'mold'); return }
        if (g.round === C.rounds - 1) {
            var a = g.players[0].hp, b = g.players[1].hp
            finish(g, a === b ? -1 : a > b ? 0 : 1, 'time')
            return
        }
        note(g)
        g.round++
        g.stage = 'grow'; g.left = C.patience
        g.units = []
        emit(g, 'stage', { key: 'grow', round: g.round })
        g.players.forEach(function(pl, p) { allow(g, p, C.drops.round); for (var i = 0; i < (pl.strains.dew || 0); i++) C.primaries.forEach(function(c) { earn(pl, c, 1) }) })
        feed(g, C.food.pairs)
        g.players.forEach(function(pl) { offer(g, pl) })
    }

    // Continuous part: called once per store.tick() with a fixed step.
    function update(dt) {
        var g = store.state.petri
        if (!g || g.phase !== 'play') return
        g.time += dt
        g.tiles.forEach(function(t) { if (t.mold > 0) t.mold = Math.min(1, t.mold + dt / C.mold.grow) })
        if (g.stage === 'fight') { battle(g, dt); return }
        if (g.stage === 'mold') { aftermath(g, dt); return }
        var a = g.players[0], b = g.players[1]
        // Friends do not wait for each other for ever.
        if (g.mode === 'room' && a.ready !== b.ready && (g.left -= dt) <= 0) a.ready = b.ready = true
        if (a.ready && b.ready) deploy(g)
    }

    function on(type, fn) {
        store.register(type, function(state, a) {
            var g = state.petri
            if (g.phase === 'play' && a && g.players[a.o]) fn(g, g.players[a.o], a)
        }, 'petri')
    }
    function place(a) {
        if (!isFinite(a.x) || !isFinite(a.z) || a.x === null || a.z === null) return null
        var spot = { x: Number(a.x), z: Number(a.z) }
        R.inside(spot)
        return spot
    }

    function init() {
        store.state.petri = { phase: 'setup', events: [], eventId: 0 }
        store.register('P_START', function(state, a) { state.petri = create(a && a.mode, a && a.level) }, 'petri')
        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) { if (a && a.game) state.petri = a.game }, 'petri')

        // Poke one of three: it costs its drops, hops into the dish, and three new ones come.
        on('P_PICK', function(g, pl, a) {
            var one = R.turn(g, a.o) === 'pick' && pl.offer.list[a.i]
            if (!one || !R.can(pl, one)) return
            R.price(one).forEach(function(c) { pl.drops[c]-- })
            if (one.strain) { pl.strains[one.strain] = (pl.strains[one.strain] || 0) + 1; emit(g, 'potion', { o: a.o, i: a.i, strain: one.strain }) }
            else plant(g, a.o, one, a.i)
            offer(g, pl)
        })
        // Two places of the dish change their mushrooms.
        on('P_MOVE', function(g, pl, a) {
            if (g.stage !== 'grow' || pl.ready || a.a === a.b || !pl.cells[a.a] || pl.cells[a.b] === undefined) return
            var m = pl.cells[a.a]
            pl.cells[a.a] = pl.cells[a.b]
            pl.cells[a.b] = m
            emit(g, 'move', { o: a.o })
        })
        on('P_READY', function(g, pl, a) { if (R.turn(g, a.o) !== 'wait') { pl.ready = true; emit(g, 'ready', { o: a.o }) } })
        // Warmth: the lamp stands where I point, before a fight and in it.
        on('P_LAMP', function(g, pl, a) {
            var spot = g.stage !== 'mold' && place(a)
            if (!spot) return
            pl.lamp = { id: ++g.nextId, x: spot.x, z: spot.z }
            emit(g, 'lamp', { o: a.o, x: spot.x, z: spot.z })
        })
        // Cold: one flask of ice in a fight.
        on('P_THROW', function(g, pl, a) {
            var spot = g.stage === 'fight' && pl.ice > 0 && place(a)
            if (!spot) return
            pl.ice--
            g.throws.push({ o: a.o, x: spot.x, z: spot.z, left: C.ice.fly })
            emit(g, 'throw', { o: a.o, x: spot.x, z: spot.z })
        })
    }

    window.petriSystem = { init: init, update: update }
})()
