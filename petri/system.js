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

    function drop(g, p) {
        var cells = g.players[p].cells, free = []
        cells.forEach(function(c, i) { if (!c) free.push(i) })
        if (!free.length) return null
        var cell = pick(free), luck = store.prng.next(1, 100)
        var loved = C.strains[g.players[p].heat], strain = store.prng.next(1, 100) <= C.favour ? loved : pick(C.classes.filter(function(c) { return c !== loved }))
        cells[cell] = { id: ++g.nextId, v: C.odds.find(function(o) { return luck <= o[0] })[1], c: strain }
        return { id: cells[cell].id, cell: cell }
    }

    function create(mode) {
        var g = {
            phase: 'play', mode: ['solo', 'hotseat', 'room'].indexOf(mode) < 0 ? 'solo' : mode, round: 1, active: 0, tiles: [], players: [], bases: [17, 1], nextId: 0,
            heat: 1, heatBy: -1, log: [[0, 0, 0]], creep: [], twins: [], winner: null, cause: '', events: [], eventId: 0
        }
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: 'soil', owner: -1, unit: null, food: null, mold: 0 }) })
        ;[0, 1].forEach(function(p) {
            var home = g.tiles[g.bases[p]]
            home.kind = 'mother'
            home.owner = p
            home.unit = { id: ++g.nextId, owner: p, mask: 0, mass: 0, max: C.goal, items: [], core: true }
            g.players.push({ cells: [], heat: 1, rolls: C.startRolls + (p ? C.secondPlayerBonus : 0), best: 0, sent: 0, kills: 0, eaten: 0, exact: 0, cleaned: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
        })
        // The first meal is always within reach.
        for (var n = 0; n < C.first; n++) serve(g, n ? null : R.near(g.bases[0]))
        twins(g)
        return g
    }

    function free(g) { return R.soil(g).filter(function(t) { return !t.food && !t.mold && !t.unit }) }
    function lay(g, t, kind, need) {
        t.food = { id: ++g.nextId, kind: kind, need: need, count: Math.ceil(need / C.portion) + (kind === 'rolls' ? C.rollBonus : 0), life: C.fresh }
        emit(g, 'drip', { tile: t.id })
    }
    // One meal falls now; its twin falls on the mirrored cell before the other player's turn. Luck favours nobody.
    function serve(g, near) {
        var spots = free(g).filter(function(t) { return !near || near.indexOf(t.id) >= 0 }), needs = C.needs[Math.min(C.needs.length - 1, Math.floor((g.round - 1) / C.step))]
        if (!spots.length) return
        var t = pick(spots), kind = near ? 'grow' : pick(C.kinds), need = pick(needs)
        lay(g, t, kind, need)
        g.twins.push({ tile: R.mirror(t.id), kind: kind, need: need })
    }
    function twins(g) {
        g.twins.forEach(function(w) {
            var t = g.tiles[w.tile], spots = free(g)
            if (t.food || t.mold || t.unit || t.kind !== 'soil') { if (!spots.length) return; t = pick(spots) }
            lay(g, t, w.kind, w.need)
        })
        g.twins = []
    }

    // The end of a round: mold takes the cells it was reaching for, old meals rot, new ones fall.
    function nature(g) {
        var grown = []
        function spoil(t, need) { t.mold = need; t.food = null; t.owner = -1; grown.push(t.id) }
        R.creeping(g).forEach(function(w) { var a = g.tiles[w.from], b = g.tiles[w.to]; if (a.mold && !b.unit && !b.mold) spoil(b, b.food ? b.food.need : a.mold) })
        // Mushrooms keep their meal from rotting.
        g.tiles.forEach(function(t) { if (t.food && !t.unit && (t.food.life -= C.pace[g.heat]) <= 0) spoil(t, t.food.need) })
        if (grown.length) emit(g, 'mold', { list: grown })
        if (R.moldy(g) >= C.moldLimit) { finish(g, 2, 'mold'); return }
        for (var n = 0; n < C.drip; n++) serve(g)
        g.creep = R.creep(g, function(n) { return store.prng.next(0, n - 1) })
    }

    // The lab journal: both mothers and mold after every round.
    function note(g) { g.log.push([R.mother(g, 0).mass, R.mother(g, 1).mass, R.moldy(g)]) }
    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }
    function grow(g, p, n) {
        var m = R.mother(g, p)
        m.mass = Math.min(C.goal, m.mass + n)
        if (m.mass >= C.goal) finish(g, p, 'fed')
    }

    // Mushrooms eat, carry the food home and leave the cell to their colony.
    function eat(g, p, t) {
        var u = t.unit, pay = R.meal(g, t.food, u.mass, u.mask), pl = g.players[p]
        var need = t.food.need, dinner = t.food.id
        t.food = t.unit = null
        t.owner = p
        pl.eaten++
        if (pay.exact) pl.exact++
        pl.rolls += (pay.kind === 'rolls' ? pay.amount : 0) + (pay.salad ? C.salad : 0)
        emit(g, 'pay', { owner: p, tile: t.id, what: pay.kind, amount: pay.amount, exact: pay.exact, salad: pay.salad, spare: u.mass - need, unit: u.id, meal: dinner })
        if (pay.kind === 'grow') grow(g, p, pay.amount)
    }

    function startTurn(g) {
        var p = g.active
        g.players[p].sent = 0
        if (g.round > 1) g.players[p].rolls += R.income(g, p)
        emit(g, 'turn', { owner: p, round: g.round })
        g.tiles.forEach(function(t) { if (g.phase === 'play' && t.unit && !t.unit.core && t.unit.owner === p && R.meal(g, t.food, t.unit.mass, t.unit.mask)) eat(g, p, t) })
        // After a full circle the dish is back at room temperature.
        if (g.heatBy === p && g.phase === 'play') { g.heat = 1; g.heatBy = -1; emit(g, 'heat', { owner: -1, mark: 1, by: 0 }) }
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

        // Three random mushrooms. When the dish is crowded, the smallest ones leave it first.
        on('P_ROLL', function(g) {
            var pl = g.players[g.active], list = []
            if (pl.rolls < 1) return
            pl.rolls--
            R.leaving(pl.cells).forEach(function(cell) { pl.cells[cell] = null })
            for (var i = 0; i < C.rollSize; i++) { var s = drop(g, g.active); if (s) list.push(s) }
            emit(g, 'roll', { owner: g.active, list: list })
        })

        on('P_SLIDE', function(g, a) {
            var pl = g.players[g.active]
            if (['left', 'right', 'up', 'down'].indexOf(a.dir) < 0) return
            var result = D.slide(pl.cells, a.dir)
            if (!result.changed) return
            pl.cells = result.cells
            result.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v) })
            emit(g, 'slide', { owner: g.active, moves: result.moves, merges: result.merges })
        })

        // Up to three dish mushrooms go to one cell together. A hopeless attempt is simply not allowed.
        on('P_PLANT', function(g, a) {
            var p = g.active, pl = g.players[p], t = g.tiles[a.tile], from = Array.isArray(a.cells) ? a.cells : []
            if (!Number.isInteger(a.tile) || !t || pl.sent >= C.throws || from.some(function(c, i) { return !pl.cells[c] || from.indexOf(c) !== i })) return
            var items = from.map(function(c) { return { v: pl.cells[c].v, c: pl.cells[c].c } }), what = R.deed(g, p, items, t)
            if (!what) return
            var was = t.unit, sum = R.total(items), unit = { id: ++g.nextId, owner: p, mask: R.mask(items), mass: sum, items: items, core: false }
            from.forEach(function(c) { pl.cells[c] = null })
            pl.sent++
            if (what === 'add') { unit.id = was.id; unit.items = was.items.concat(items); unit.mass += was.mass; unit.mask |= was.mask }
            if (what === 'attack' || what === 'clean') {
                // A fight is a subtraction: the bigger sum wins and keeps the difference.
                var foe = what === 'attack' ? was : { id: -2, owner: 2, mask: 0, mass: t.mold }
                emit(g, 'battle', { to: t.id, list: petriBattle.muster(unit, foe, t), force: petriBattle.power(sum, foe.mass) })
                emit(g, 'death', { tile: t.id, owner: foe.owner, mask: foe.mask, unit: foe.id })
                var strongest = items.reduce(function(b, c) { return c.v > b.v ? c : b })
                unit.mass = sum - foe.mass
                unit.items = [{ v: unit.mass, c: strongest.c }]
                unit.mask = strongest.c
            }
            emit(g, 'plant', { owner: p, cells: from, tile: t.id, unit: unit.id, what: what, sum: sum })
            if (what !== 'clean') {
                t.unit = unit
                if (what === 'attack') pl.kills++
                return
            }
            // Nothing to eat here, so the winners go home. The cell is theirs.
            t.mold = 0
            t.owner = p
            pl.cleaned++
            g.creep = g.creep.filter(function(w) { return w.from !== t.id })
            grow(g, p, C.cleanGrow)
        })

        // The own thermostat is free: it only decides which strain sprouts more often.
        on('P_WARM', function(g, a) {
            var pl = g.players[g.active]
            if (!Number.isInteger(a.mark) || !(a.mark in C.degrees) || pl.heat === a.mark) return
            pl.heat = a.mark
            emit(g, 'warm', { owner: g.active, mark: a.mark })
        })
        // The shared one belongs to both, and moving it costs an action.
        on('P_HEAT', function(g, a) {
            var pl = g.players[g.active], to = g.heat + a.by
            if (Math.abs(a.by) !== 1 || !(to in C.degrees) || pl.sent >= C.throws) return
            g.heat = to
            g.heatBy = to === 1 ? -1 : g.active
            pl.sent++
            emit(g, 'heat', { owner: g.active, mark: to, by: a.by })
        })

        on('P_END', function(g) {
            if (g.active === 1) {
                if (++g.round > C.maxRounds) {
                    var a = R.mother(g, 0).mass, b = R.mother(g, 1).mass
                    finish(g, a === b ? -1 : a > b ? 0 : 1, 'time')
                    return
                }
                nature(g)
                if (g.phase !== 'play') return
                note(g)
            } else twins(g)
            g.active = 1 - g.active
            startTurn(g)
        })
    }

    window.petriSystem = { init: init }
})()
