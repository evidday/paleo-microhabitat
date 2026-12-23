// State of a match. Discrete actions come through store handlers, continuous growth and fighting through update().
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

    // One newborn on a free cell. Colour and number are given or rolled by the temperature.
    function sprout(g, p, how, c, v) {
        var pl = g.players[p], free = [], roll, odds
        pl.cells.forEach(function(x, i) { if (!x) free.push(i) })
        if (!free.length) return -1
        if (!c) {
            odds = R.chances(pl.heat); roll = chance()
            c = roll < odds[1] ? 1 : roll < odds[1] + odds[4] ? 4 : 2
        }
        if (!v) { roll = chance(); v = roll < C.grow.lucky ? 8 : roll < C.grow.lucky + R.between(C.grow.four, pl.heat) ? 4 : 2 }
        var cell = pick(free)
        pl.cells[cell] = { id: ++g.nextId, v: v, c: c }
        emit(g, 'sprout', Object.assign({ o: p, cell: cell, c: c, v: v }, how))
        return cell
    }

    function create(mode, level) {
        var g = {
            phase: 'play', mode: mode === 'room' ? 'room' : 'solo', level: level || 0, mood: store.prng.next(0, 999), time: 0, bases: C.bases.slice(), nextId: 0,
            tiles: [], units: [], vials: [], players: [], bloom: C.bloom * 2, drop: C.vial.first, log: [], winner: null, cause: '', events: [], eventId: 0
        }
        // Every hex has the colour of its mushrooms. The colours are new in every match and mirrored for both sides.
        var bag = []
        while (bag.length < 6) bag = bag.concat(C.primaries)
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: g.bases.indexOf(i) >= 0 ? 'mother' : 'soil', c: 0, owner: -1 }) })
        g.tiles.forEach(function(t, i) {
            if (t.kind !== 'soil' || i > R.mirror(i)) return
            var c = bag.splice(store.prng.next(0, bag.length - 1), 1)[0]
            t.c = g.tiles[R.mirror(i)].c = c
        })
        g.bases.forEach(function(id, p) {
            g.tiles[id].owner = p
            g.players.push({ cells: [], heat: 0.5, grow: 1, hp: C.mother.hp, cool: 0, best: 2, sent: 0, wins: 0, mixes: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
        })
        for (var i = 0; i < C.startWith; i++) { var c = C.primaries[i % 3], v = i % 2 ? 4 : 2; sprout(g, 0, { how: 'grow' }, c, v); sprout(g, 1, { how: 'grow' }, c, v) }
        note(g)
        return g
    }
    // The lab journal: hexes of both sides every few seconds.
    function note(g) { g.log.push([R.land(g, 0), R.land(g, 1)]) }

    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // A random hex blooms; its owner gets a mushroom of its colour.
    function bloom(g) {
        var t = pick(R.soil(g))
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
        var before = g.time, speed = R.rushing(g) ? 2 : 1
        g.time += dt
        if (before < C.length - C.rush && g.time >= C.length - C.rush) emit(g, 'rush', {})
        g.players.forEach(function(pl, p) {
            pl.grow -= dt * speed
            if (pl.grow > 0) return
            pl.grow += R.between(C.grow.every, pl.heat) * R.hunger(g, p)
            sprout(g, p, { how: 'grow' })
        })
        g.bloom -= dt * speed
        if (g.bloom <= 0) { g.bloom += C.bloom; bloom(g) }
        g.drop -= dt
        if (g.drop <= 0) {
            g.drop += store.prng.next(C.vial.every[0], C.vial.every[1])
            var spot = pick(R.soil(g))
            if (!g.vials.some(function(v) { return v.tile === spot.id })) { g.vials.push({ id: ++g.nextId, tile: spot.id }); emit(g, 'vial', { tile: spot.id }) }
        }
        B.step(g, dt, emit)
        g.vials.slice().forEach(function(v) {
            var t = g.tiles[v.tile], u = g.units.find(function(w) { return w.n > 0 && w.frost <= 0 && Math.hypot(w.x - t.x, w.z - t.z) < 0.85 })
            if (u) crack(g, u, v)
        })
        if (Math.floor(before / 5) !== Math.floor(g.time / 5)) note(g)
        var a = g.players[0], b = g.players[1]
        if (a.hp <= 0 || b.hp <= 0) { finish(g, a.hp <= 0 && b.hp <= 0 ? -1 : a.hp > 0 ? 0 : 1, 'mother'); return }
        if (g.time >= C.length) {
            var x = R.land(g, 0) * 1000 + a.hp, y = R.land(g, 1) * 1000 + b.hp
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

        // A push moves everything and fuses equal numbers; it is free and may be repeated at any pace.
        on('P_SLIDE', function(g, pl, a) {
            if (D.DIRS.indexOf(a.dir) < 0) return
            var r = D.slide(pl.cells, a.dir)
            if (!r.changed) return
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
            })
        })
        on('P_HEAT', function(g, pl, a) {
            if (typeof a.heat === 'number' && a.heat >= 0 && a.heat <= 1) pl.heat = Math.round(a.heat * 100) / 100
        })
    }

    window.petriSystem = { init: init, update: update }
})()
