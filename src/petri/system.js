// State of a match. Discrete actions come through store handlers, continuous growth and fighting through update().
// All chance comes from store.prng, so a list of actions with their ticks replays a match exactly.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, B = petriBattle, E = petriBreed

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 90) g.events.shift()
    }
    function pick(list) { return list[store.prng.next(0, list.length - 1)] }
    function chance() { return store.prng.next(0, 9999) / 10000 }

    // One newborn on a free cell. Colour and number are given or rolled by the temperature.
    function sprout(g, p, how, c, v) {
        var pl = g.players[p], free = [], roll, odds
        pl.cells.forEach(function(x, i) { if (!x) free.push(i) })
        if (!free.length) return -1
        if (!c) {
            odds = R.chances(pl.heat); roll = chance()
            c = roll < odds[1] ? 1 : roll < odds[1] + odds[4] ? 4 : 2
        }
        if (!v) { roll = chance(); odds = R.between(C.grow.eight, pl.heat); v = roll < odds ? 8 : roll < odds + R.between(C.grow.four, pl.heat) ? 4 : 2 }
        var cell = pick(free)
        pl.cells[cell] = { id: ++g.nextId, v: v, c: c }
        emit(g, 'sprout', Object.assign({ o: p, cell: cell, c: c, v: v }, how))
        return cell
    }

    function create(mode, level) {
        var g = {
            phase: 'play', mode: mode === 'room' ? 'room' : 'solo', level: level || 0, mood: store.prng.next(0, 999), time: 0, bases: C.bases.slice(), nextId: 0,
            tiles: [], units: [], vials: [], players: [], bloom: C.bloom * 2, spore: 0, drop: C.vial.first, log: [], winner: null, cause: '', events: [], eventId: 0, market: [null, null], wait: [0, 0]
        }
        // Every hex has the colour of its mushrooms. The colours are new in every match and mirrored for both sides.
        var bag = []
        while (bag.length < R.CELLS.length / 2) bag = bag.concat(C.primaries)
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: g.bases.indexOf(i) >= 0 ? 'mother' : 'soil', c: 0, owner: -1, food: C.food.portions, mold: 0 }) })
        g.tiles.forEach(function(t, i) {
            if (t.kind !== 'soil' || i > R.mirror(i)) return
            var c = bag.splice(store.prng.next(0, bag.length - 1), 1)[0]
            t.c = g.tiles[R.mirror(i)].c = c
        })
        g.bases.forEach(function(id, p) {
            g.tiles[id].owner = p
            g.players.push({ cells: [], heat: 0.5, grow: 1, food: C.food.start, hp: C.mother.hp, cool: 0, best: 2, sent: 0, wins: 0, mixes: 0, strains: {}, kin: [] })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
        })
        for (var i = 0; i < C.startWith; i++) { var c = C.primaries[i % 3], v = i % 2 ? 4 : 2; sprout(g, 0, { how: 'grow' }, c, v); sprout(g, 1, { how: 'grow' }, c, v) }
        note(g)
        stock(g, 0); stock(g, 1)
        return g
    }
    // The lab journal: hexes of both sides every few seconds.
    function note(g) { g.log.push([R.land(g, 0), R.land(g, 1), R.rotten(g)]) }

    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // A new sample: on the first place a mutation, on the second one a mushroom for mushrooms.
    function stock(g, i) {
        var one = { id: ++g.nextId, price: [], strain: '', give: null }, n = C.market.price
        if (!i) one.strain = pick(Object.keys(C.strains))
        else {
            var roll = chance(), at = 0
            while (at < C.market.swap.length - 1 && roll >= C.market.swap[at][1]) roll -= C.market.swap[at++][1]
            one.give = { v: C.market.swap[at][0], c: pick([6, 5, 3, 7]) }
            if (one.give.v <= 16) n--
        }
        while (one.price.length < n) one.price.push(pick(C.primaries))
        one.price.sort()
        g.market[i] = one
        g.wait[i] = C.market.again
    }
    // Families and secret sets are announced when they gather; a set works once a round.
    function gather(g) {
        g.players.forEach(function(pl, p) {
            var now = E.families(g, p).map(String).concat(E.sets(g, p)), round = R.phase(g).round
            now.forEach(function(k) {
                if (pl.kin.indexOf(k) >= 0) return
                emit(g, 'kin', { o: p, key: k })
                var set = C.sets[k]
                if (!set || pl[k] === round) return
                pl[k] = round
                if (set.frost) g.units.forEach(function(w) { if (w.o !== p) w.frost = Math.max(w.frost, set.frost) })
                if (set.rain) for (var i = 0; i < set.rain; i++) sprout(g, p, { how: 'rain' })
            })
            pl.kin = now
        })
    }

    // A new round: every hex that still has something pays its owner in pushes and loses a portion.
    function harvest(g) {
        g.players.forEach(function(pl, p) {
            var gain = R.income(g, p)
            pl.food = Math.min(C.food.max, pl.food + gain)
            emit(g, 'harvest', { o: p, gain: gain })
        })
        R.soil(g).forEach(function(t) { if (t.owner >= 0 && t.food > 0) t.food-- })
    }
    // A spore of mold lands where nobody eats, most often next to the mold that is already there.
    function rot(g) {
        var free = R.soil(g).filter(function(t) { return !t.mold && (t.owner < 0 || t.food <= 0) && !g.units.some(function(u) { return Math.hypot(u.x - t.x, u.z - t.z) < C.hex }) })
        var next = free.filter(function(t) { return g.tiles.some(function(w) { return w.mold > 0.4 && R.beside(t, w) }) })
        if (!free.length) return
        var t = pick(next.length && chance() < C.mold.creep ? next : free)
        t.mold = 0.05
        emit(g, 'mold', { tile: t.id, o: t.owner })
        t.owner = -1
    }

    // A random hex blooms; its owner gets a mushroom of its colour.
    function bloom(g) {
        var t = pick(R.soil(g))
        if (t.mold > 0 || t.food <= 0) return
        emit(g, 'bloom', { tile: t.id, o: t.owner })
        if (t.owner >= 0) sprout(g, t.owner, { how: 'bloom', tile: t.id }, t.c, t.id === C.middle ? C.bloomValue.middle : C.bloomValue.side)
    }

    // Whoever reaches a vial first gets a surprise.
    function crack(g, u, vial) {
        var name = pick(C.surprises), pl = g.players[u.o]
        g.vials = g.vials.filter(function(v) { return v !== vial })
        if (name === 'rain') for (var i = 0; i < C.vial.rain; i++) sprout(g, u.o, { how: 'rain' })
        if (name === 'double') {
            var low = Math.min.apply(null, pl.cells.filter(Boolean).map(function(c) { return c.v }).concat(C.maxValue))
            pl.cells.forEach(function(c) { if (c && c.v === low && low < C.maxValue) c.v *= 2 })
        }
        if (name === 'giant') { u.v *= 2; u.n = u.v }
        if (name === 'clone') B.enlist(g, u.o, u.v, u.c, u.x + 0.4, u.z).n = u.n
        if (name === 'frost') g.units.forEach(function(w) { if (w.o !== u.o) w.frost = C.vial.frost })
        if (name === 'rainbow') { u.c = 7; u.n = u.v }
        emit(g, 'crack', { o: u.o, tile: vial.tile, name: name, unit: u.id })
    }

    // Continuous part: called once per store.tick() with a fixed step.
    function update(dt) {
        var g = store.state.petri
        if (!g || g.phase !== 'play') return
        var before = g.time, was = R.phase(g), now
        g.time += dt
        now = R.phase(g)
        var speed = now.pace * (R.rushing(g) ? 1.4 : 1)
        if (now.index !== was.index || now.round !== was.round) {
            emit(g, 'phase', { key: now.key, round: now.round })
            if (now.key === 'grow') { harvest(g); stock(g, 0); stock(g, 1) }
            g.spore = C.mold.every
        }
        g.players.forEach(function(pl, p) {
            pl.food = Math.max(0, pl.food - C.food.dry * Math.max(0, pl.heat * 2 - 1) * dt)
            pl.grow -= dt * speed
            if (pl.grow > 0) return
            pl.grow += R.between(C.grow.every, pl.heat) * R.hunger(g, p)
            sprout(g, p, { how: 'grow' })
        })
        g.bloom -= dt * speed
        if (g.bloom <= 0) { g.bloom += C.bloom; bloom(g) }
        g.tiles.forEach(function(t) { if (t.mold > 0) t.mold = Math.min(1, t.mold + dt / C.mold.grow) })
        if (now.key === 'mold') g.spore -= dt
        if (g.spore <= 0) { g.spore += C.mold.every; rot(g) }
        g.drop -= dt
        if (g.drop <= 0) {
            g.drop += store.prng.next(C.vial.every[0], C.vial.every[1])
            var spot = pick(R.soil(g))
            if (!g.vials.some(function(v) { return v.tile === spot.id })) { g.vials.push({ id: ++g.nextId, tile: spot.id }); emit(g, 'vial', { tile: spot.id }) }
        }
        B.step(g, dt, emit)
        gather(g)
        g.market.forEach(function(m, i) { if (!m && (g.wait[i] -= dt) <= 0) stock(g, i) })
        g.vials.slice().forEach(function(v) {
            var t = g.tiles[v.tile], u = g.units.find(function(w) { return w.n > 0 && w.frost <= 0 && Math.hypot(w.x - t.x, w.z - t.z) < 0.85 })
            if (u) crack(g, u, v)
        })
        if (Math.floor(before / 5) !== Math.floor(g.time / 5)) note(g)
        var a = g.players[0], b = g.players[1]
        if (a.hp <= 0 || b.hp <= 0) { finish(g, a.hp <= 0 && b.hp <= 0 ? -1 : a.hp > 0 ? 0 : 1, 'mother'); return }
        if (g.time >= C.length) {
            var x = R.land(g, 0) * 1000 + a.hp, y = R.land(g, 1) * 1000 + b.hp
            // Two who fought and forgot the dish both lose it.
            if (R.rotten(g) > Math.max(R.land(g, 0), R.land(g, 1))) { finish(g, -1, 'mold'); return }
            finish(g, x === y ? -1 : x > y ? 0 : 1, 'time')
        }
    }

    function on(type, fn) {
        store.register(type, function(state, a) {
            var g = state.petri
            if (g.phase !== 'play' || !a || !g.players[a.o]) return
            fn(g, g.players[a.o], a)
        }, 'petri')
    }

    function init() {
        store.state.petri = { phase: 'setup', events: [], eventId: 0 }
        store.register('P_START', function(state, a) { state.petri = create(a && a.mode, a && a.level) }, 'petri')
        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) { if (a && a.game) state.petri = a.game }, 'petri')

        // A push moves everything, fuses equal numbers and drinks a drop. With no drops the dish does not move.
        on('P_SLIDE', function(g, pl, a) {
            if (D.DIRS.indexOf(a.dir) < 0) return
            var r = D.slide(pl.cells, a.dir)
            if (!r.changed) return
            if (pl.food < 1) { emit(g, 'dry', { o: a.o }); return }
            pl.food--
            pl.cells = r.cells
            r.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v); if (m.mixed) pl.mixes++ })
            emit(g, 'slide', { o: a.o, moves: r.moves, merges: r.merges })
        })
        // A mushroom leaves the dish and enters the table on the side where it stood. Small ones leave as a flock.
        on('P_SEND', function(g, pl, a) {
            var m = pl.cells[a.cell]
            if (!m) return
            R.flock(pl.cells, a.cell).forEach(function(cell) {
                var at = R.gate(a.o, cell % C.dishSize), one = pl.cells[cell], u = B.enlist(g, a.o, one.v, one.c, at.x, at.z)
                pl.cells[cell] = null
                pl.sent++
                emit(g, 'send', { o: a.o, cell: cell, unit: u.id })
                if (pl.strains.twin && pl.sent % Math.max(1, 4 - pl.strains.twin) === 0) { var w = B.enlist(g, a.o, one.v, one.c, at.x + 0.3, at.z); emit(g, 'send', { o: a.o, cell: cell, unit: w.id }) }
            })
        })
        // Barter: whoever pays first gets the flask.
        on('P_BUY', function(g, pl, a) {
            var one = g.market.find(function(m) { return m && m.id === a.id }), paid = one && E.pay(pl.cells, one.price)
            if (!paid) return
            var gone = paid.map(function(cell) { return { cell: cell, id: pl.cells[cell].id, c: pl.cells[cell].c } })
            paid.forEach(function(cell) { pl.cells[cell] = null })
            g.market[g.market.indexOf(one)] = null
            emit(g, 'buy', { o: a.o, flask: one.id, strain: one.strain, give: one.give, paid: gone })
            if (one.strain) pl.strains[one.strain] = (pl.strains[one.strain] || 0) + 1
            else { sprout(g, a.o, { how: 'swap' }, one.give.c, one.give.v); pl.best = Math.max(pl.best, one.give.v) }
        })
        on('P_HEAT', function(g, pl, a) {
            if (typeof a.heat === 'number' && a.heat >= 0 && a.heat <= 1) pl.heat = Math.round(a.heat * 100) / 100
        })
    }

    window.petriSystem = { init: init, update: update }
})()
