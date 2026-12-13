// Store handlers: the only place where game state changes. All chance comes from store.prng.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 60) g.events.shift()
    }

    function drop(g, p, value) {
        var cells = g.players[p].cells, free = []
        cells.forEach(function(c, i) { if (!c) free.push(i) })
        if (!free.length) return null
        var cell = free[store.prng.next(0, free.length - 1)], luck = store.prng.next(1, 100)
        cells[cell] = { id: ++g.nextId, v: value || C.odds.find(function(o) { return luck <= o[0] })[1], c: C.classes[store.prng.next(0, C.classes.length - 1)] }
        return { id: cells[cell].id, cell: cell }
    }

    function create(mode) {
        var g = {
            phase: 'play', mode: ['solo', 'hotseat', 'room'].indexOf(mode) < 0 ? 'solo' : mode, round: 1, active: 0, tiles: [], players: [], bases: [], nextId: 0,
            winner: null, cause: '', events: [], eventId: 0
        }
        C.places.forEach(function(s, i) { g.tiles.push({ id: i, x: s.x, z: s.z, kind: s.kind, amount: s.amount, owner: -1, tint: 0, unit: null }) })
        ;[0, 1].forEach(function(p) {
            g.bases.push(g.tiles.length)
            g.tiles.push({ id: g.tiles.length, x: 0, z: p ? -C.mother : C.mother, kind: 'mother', amount: 0, owner: p, tint: 0, unit: { id: ++g.nextId, owner: p, mask: 0, mass: C.hearts, max: C.hearts, core: true } })
            g.players.push({ cells: [], beads: C.startBeads + (p ? C.secondPlayerBonus : 0), best: 0, planted: 0, rolled: 0, sent: 0, kills: 0, rolls: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
        })
        return g
    }

    function finish(g, winner, cause) {
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // Whoever still holds a place when the turn comes back is paid.
    function pay(g, p) {
        for (var i = 0; i < C.places.length; i++) {
            var t = g.tiles[i], pl = g.players[p], fallen = null
            if (t.owner !== p) continue
            if (t.kind === 'beads') pl.beads += t.amount
            if (t.kind === 'gift') fallen = drop(g, p, t.amount)
            if (t.kind === 'bite') { var m = R.mother(g, 1 - p); m.mass = Math.max(0, m.mass - t.amount) }
            emit(g, 'pay', { owner: p, tile: i, what: t.kind, amount: t.amount, unit: t.unit.id, cell: fallen ? fallen.cell : -1, item: fallen ? fallen.id : 0 })
            if (!R.mother(g, 1 - p).mass) { finish(g, p, 'core'); return }
        }
    }

    function startTurn(g) {
        var p = g.active
        g.players[p].rolled = g.players[p].sent = 0
        if (g.round > 1) g.players[p].beads += C.income
        emit(g, 'turn', { owner: p, round: g.round })
        pay(g, p)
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

        // Three random mushrooms for a few beads. When the dish is crowded, the smallest ones leave it first.
        on('P_ROLL', function(g) {
            var pl = g.players[g.active], list = [], cost = R.price(g, g.active)
            if (pl.beads < cost) return
            pl.beads -= cost
            pl.rolled++
            pl.rolls++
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

        // A mushroom from the dish goes to one of the places. An attack that cannot win is simply not allowed.
        on('P_PLANT', function(g, a) {
            var p = g.active, pl = g.players[p], c = pl.cells[a.cell], t = a.tile >= 0 && a.tile < C.places.length ? g.tiles[a.tile] : null, what = c && t && R.deed(p, c, t)
            if (!what || pl.sent >= C.plants) return
            var was = t.unit, unit = { id: ++g.nextId, owner: p, mask: c.c, mass: c.v, max: c.v, core: false }
            pl.cells[a.cell] = null
            pl.planted++
            pl.sent++
            if (what === 'merge') { unit.mass = unit.max = c.v * 2; unit.mask = c.c | was.mask; pl.best = Math.max(pl.best, unit.mass) }
            if (what === 'swap') pl.cells[a.cell] = { id: ++g.nextId, v: was.mass, c: was.mask }
            if (what === 'attack') {
                emit(g, 'battle', { from: -1, to: t.id, list: petriBattle.muster({ id: -1, unit: unit }, t), force: petriBattle.power(unit, was), winner: 0 })
                pl.kills++
            }
            t.unit = unit
            t.owner = p
            t.tint = unit.mask
            if (what === 'attack') emit(g, 'death', { tile: t.id, owner: was.owner, mask: was.mask, unit: was.id })
            emit(g, 'plant', { owner: p, cell: a.cell, tile: t.id, unit: unit.id, what: what })
        })

        on('P_END', function(g) {
            if (g.active === 1 && ++g.round > C.maxRounds) {
                var a = R.mother(g, 0).mass, b = R.mother(g, 1).mass
                finish(g, a === b ? -1 : a > b ? 0 : 1, 'time')
                return
            }
            g.active = 1 - g.active
            startTurn(g)
        })
    }

    window.petriSystem = { init: init }
})()
