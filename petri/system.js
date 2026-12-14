// Store handlers: the only place where game state changes. All chance comes from store.prng.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 60) g.events.shift()
    }
    function pick(list) { return list[store.prng.next(0, list.length - 1)] }

    // One grey newborn on a free cell.
    function sprout(g, p) {
        var cells = g.players[p].cells, free = []
        cells.forEach(function(c, i) { if (!c) free.push(i) })
        if (!free.length) return -1
        var cell = pick(free), luck = store.prng.next(1, 100)
        cells[cell] = { id: ++g.nextId, v: C.odds[g.players[p].heat].find(function(o) { return luck <= o[0] })[1], c: 0 }
        return cell
    }

    function create(mode) {
        var g = {
            phase: 'play', mode: ['solo', 'hotseat', 'room'].indexOf(mode) < 0 ? 'solo' : mode, round: 1, active: 0, tiles: [], players: [], bases: [17, 1], nextId: 0,
            heat: 1, log: [], winner: null, cause: '', events: [], eventId: 0
        }
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: 'soil', owner: -1, unit: null, food: null, mold: 0 }) })
        g.bases.forEach(function(id, p) {
            g.tiles[id].kind = 'mother'
            g.tiles[id].owner = p
            g.tiles[id].unit = { id: ++g.nextId, owner: p, items: [], core: true }
            g.players.push({ cells: [], heat: 1, moves: 0, best: 0, taken: 0, exact: 0, kills: 0, cleaned: 0, rotten: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
            sprout(g, p)
            sprout(g, p)
        })
        // All the nutrients of the match lie on the table from the start, the same for both sides.
        g.tiles.forEach(function(t, i) {
            var j = R.mirror(i), base = [R.near(g.bases[0]), R.near(g.bases[1])]
            if (t.kind !== 'soil' || i > j) return
            if (i === j) { t.mold = C.moldStart; return }
            var ring = base.some(function(n) { return n.indexOf(i) >= 0 }) ? 0 : R.near(i).some(function(n) { return base[0].indexOf(n) >= 0 || base[1].indexOf(n) >= 0 }) ? 1 : 2
            var need = pick(C.needs[ring])
            ;[i, j].forEach(function(k) { g.tiles[k].food = { id: ++g.nextId, need: need } })
        })
        note(g)
        return g
    }

    // The lab journal: cells of both players and of mold after every round.
    function note(g) { g.log.push([R.land(g, 0), R.land(g, 1), R.moldy(g)]) }
    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // The end of every turn: mold takes the cells it was reaching for. Both players get the same chance to steer it.
    function nature(g) {
        var list = R.creep(g)
        list.forEach(function(w) {
            var t = g.tiles[w.to]
            if (t.unit) emit(g, 'death', { tile: t.id, owner: t.owner, mask: t.unit.items[0].c, unit: t.unit.id })
            t.mold = w.n
            t.food = t.unit = null
            t.owner = -1
        })
        if (list.length) emit(g, 'mold', { list: list.map(function(w) { return w.to }) })
        if (R.moldy(g) >= C.moldLimit) finish(g, 2, 'mold')
    }

    // A hot dish that is too full at the end of the turn loses its biggest mushrooms.
    function spoil(g) {
        var pl = g.players[g.active], list = R.spoiling(pl)
        if (!list.length) return
        var lost = list.map(function(i) { return { cell: i, id: pl.cells[i].id, v: pl.cells[i].v, c: pl.cells[i].c } })
        list.forEach(function(i) { pl.cells[i] = null })
        pl.rotten += list.length
        emit(g, 'spoil', { owner: g.active, list: lost })
    }
    // Nobody turns the shared thermostat: both dishes warm it, one mark per turn.
    function drift(g) {
        var was = g.heat
        g.heat += R.pull(g)
        if (g.heat !== was) emit(g, 'heat', { owner: g.active, mark: g.heat, was: was })
    }

    function startTurn(g) {
        g.players[g.active].moves = g.round === 1 ? C.opening[g.active] : C.moves
        emit(g, 'turn', { owner: g.active, round: g.round })
    }

    function on(type, fn) {
        store.register(type, function(state, payload) {
            if (type !== 'P_START' && state.petri.phase !== 'play') return
            fn(state.petri, payload || {}, state)
        }, 'petri')
    }

    function init() {
        store.state.petri = { phase: 'setup', events: [], eventId: 0 }

        on('P_START', function(g, a, state) {
            state.petri = create(a.mode)
            startTurn(state.petri)
        })

        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) {
            if (a && a.game) state.petri = JSON.parse(JSON.stringify(a.game))
        }, 'petri')

        // A push moves everything, fuses equal numbers and lets grey mushrooms sprout: how many depends on the own thermostat and on the number of fusions. A push that moves nothing costs nothing.
        on('P_SLIDE', function(g, a) {
            var pl = g.players[g.active], gone = [], born = []
            if (D.DIRS.indexOf(a.dir) < 0 || pl.moves < 1) return
            if (D.jammed(pl.cells)) {
                gone = pl.cells.map(function(c, i) { return i }).sort(function(x, y) { return pl.cells[x].v - pl.cells[y].v || x - y }).slice(0, 2)
                gone.forEach(function(i) { pl.cells[i] = null })
            }
            var result = D.slide(pl.cells, a.dir, C.strains[pl.heat])
            if (!result.changed && !gone.length && pl.cells.some(Boolean)) return
            pl.moves--
            pl.cells = result.cells
            var grow = C.grow[pl.heat]
            for (var i = 0; i < grow[0] + grow[1] * result.merges.length; i++) { var cell = sprout(g, g.active); if (cell >= 0) born.push(cell) }
            result.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v) })
            emit(g, 'slide', { owner: g.active, mark: pl.heat, moves: result.moves, merges: result.merges, gone: gone, born: born })
        })

        // The own thermostat sets the growth, paints whatever fuses from now on and pulls the shared temperature.
        on('P_WARM', function(g, a) {
            var pl = g.players[g.active]
            if (!Number.isInteger(a.mark) || !(a.mark in C.degrees) || pl.heat === a.mark || pl.moves < 1) return
            pl.heat = a.mark
            pl.moves--
            emit(g, 'warm', { owner: g.active, mark: a.mark })
        })
        // Up to three dish mushrooms go to one cell together. A hopeless attempt is simply not allowed.
        on('P_PLANT', function(g, a) {
            var p = g.active, pl = g.players[p], t = g.tiles[a.tile], from = Array.isArray(a.cells) ? a.cells : []
            if (!Number.isInteger(a.tile) || !t || pl.moves < 1 || from.some(function(c, i) { return !pl.cells[c] || from.indexOf(c) !== i })) return
            var items = from.map(function(c) { return { v: pl.cells[c].v, c: pl.cells[c].c } }), what = R.deed(g, p, items, t)
            if (!what) return
            var sum = R.total(items, g.heat), need = R.number(g, t), even = what !== 'add' && R.exact(g, items, t), was = t.unit
            from.forEach(function(c) { pl.cells[c] = null })
            if (!even) pl.moves--
            if (what === 'attack' || what === 'clean') {
                var foe = was ? was.items : [{ v: need, c: 0 }]
                emit(g, 'battle', { to: t.id, what: what, list: petriBattle.muster(p, items, was ? was.owner : 2, foe, g.heat), force: petriBattle.power(sum, need) })
                emit(g, 'death', { tile: t.id, owner: was ? was.owner : 2, mask: foe[0].c, unit: was ? was.id : -2 })
            }
            t.unit = what === 'add' ? { id: was.id, owner: p, items: was.items.concat(items), core: false } : { id: ++g.nextId, owner: p, items: items, core: false }
            t.owner = p
            t.mold = 0
            t.food = null
            if (what !== 'add') pl.taken++
            if (even) pl.exact++
            if (what === 'attack') pl.kills++
            if (what === 'clean') pl.cleaned++
            emit(g, 'plant', { owner: p, cells: from, tile: t.id, unit: t.unit.id, what: what, sum: sum, exact: even })
            if (R.land(g, p) >= C.goal) finish(g, p, 'land')
        })

        // Sent by main.js when the moves are over, a moment later, so everybody sees the last one.
        on('P_END', function(g) {
            spoil(g)
            nature(g)
            if (g.phase !== 'play') return
            if (g.active === 1) {
                if (g.round >= C.maxRounds) {
                    var a = R.land(g, 0), b = R.land(g, 1)
                    finish(g, a === b ? -1 : a > b ? 0 : 1, 'time')
                    return
                }
                note(g)
                g.round++
            }
            drift(g)
            g.players[g.active].moves = 0
            g.active = 1 - g.active
            startTurn(g)
        })
    }

    window.petriSystem = { init: init }
})()
