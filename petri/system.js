// Store handlers: the only place where game state changes. All chance comes from store.prng.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 60) g.events.shift()
    }

    function shuffle(list) {
        for (var i = list.length - 1; i > 0; i--) {
            var j = store.prng.next(0, i), t = list[i]
            list[i] = list[j]
            list[j] = t
        }
        return list
    }

    function makeTiles() {
        var tiles = [], rad = C.radius
        for (var r = -rad; r <= rad; r++) for (var q = -rad; q <= rad; q++) {
            if (Math.abs(q + r) <= rad) tiles.push({ id: tiles.length, q: q, r: r, kind: 'plain', owner: -1, tint: 0, unit: null })
        }
        function mirror(t) { return tiles.find(function(n) { return n.q === -t.q && n.r === -t.r }) }
        // Point symmetry keeps both colonies equal. One nutrient is guaranteed beside each mother.
        var half = tiles.filter(function(t) { return (t.q < 0 || t.q === 0 && t.r < 0) && !(t.q === -rad && t.r === 0) })
        var base = { q: -rad, r: 0 }
        shuffle(half)
        half.sort(function(a, b) { return (R.distance(a, base) === 1 ? 0 : 1) - (R.distance(b, base) === 1 ? 0 : 1) })
        var rest = half.slice(1), bag = []
        Object.keys(C.perHalf).forEach(function(kind) {
            for (var n = kind === 'sugar' ? 1 : 0; n < C.perHalf[kind]; n++) bag.push(kind)
        })
        half[0].kind = 'sugar'
        shuffle(rest).slice(0, bag.length).forEach(function(t, i) { t.kind = bag[i] })
        half.forEach(function(t) { mirror(t).kind = t.kind })
        return tiles
    }

    function spawn(g, p) {
        var cells = g.players[p].cells, free = []
        cells.forEach(function(c, i) { if (!c) free.push(i) })
        if (!free.length) return null
        var cell = free[store.prng.next(0, free.length - 1)]
        cells[cell] = { id: ++g.nextId, v: store.prng.next(1, 100) <= C.fourChance ? 4 : 2, c: 0 }
        return { id: cells[cell].id, cell: cell }
    }

    function create(mode) {
        var tiles = makeTiles(), rad = C.radius
        var g = {
            phase: 'play', mode: ['solo', 'hotseat', 'room'].indexOf(mode) < 0 ? 'solo' : mode, round: 1, active: 0, tiles: tiles, players: [], bases: [], nextId: 0,
            contamination: 0, waves: 0, winner: null, cause: '', events: [], eventId: 0
        }
        ;[-rad, rad].forEach(function(q, p) {
            var base = tiles.find(function(t) { return t.q === q && t.r === 0 })
            g.bases.push(base.id)
            base.kind = 'base'
            base.owner = p
            base.unit = { id: ++g.nextId, owner: p, mask: 0, mass: C.coreMass, max: C.coreMass, core: true, acted: true }
            R.neighbours(g, base).forEach(function(t) { t.owner = p })
            g.players.push({ cells: [], moves: 0, paint: C.startPaint, best: 0, planted: 0, kills: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
            for (var s = 0; s < C.startSpores; s++) spawn(g, p)
        })
        g.players[0].moves = C.startMoves
        return g
    }

    function finish(g, winner, cause) {
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    function killed(g, tile, by) {
        var u = tile.unit
        tile.unit = null
        if (by === 0 || by === 1) g.players[by].kills++
        emit(g, 'death', { tile: tile.id, owner: u.owner, mask: u.mask, unit: u.id })
        if (u.core) finish(g, by === 2 ? 1 - u.owner : by, by === 2 ? 'mold' : 'core')
    }

    function claim(tile, unit) {
        tile.owner = unit.owner
        tile.tint = unit.mask
    }

    // Fresh soil gives its thing at once; from the next turn on it comes with the rest of the income.
    function grab(g, t, p) {
        var amount = C.yields[t.kind]
        if (!amount) return
        if (t.kind === 'sugar') g.players[p].moves += amount
        if (t.kind === 'water') g.players[p].paint = Math.min(C.maxPaint, g.players[p].paint + amount)
        emit(g, 'grab', { tile: t.id, owner: p, what: t.kind, amount: amount })
    }

    function startTurn(g) {
        var p = g.active, pl = g.players[p]
        var gain = R.income(g, p)
        pl.moves = g.round === 1 ? C.startMoves + (p ? C.secondPlayerBonus : 0) : C.moves + gain.sugar
        if (g.round > 1) {
            pl.paint = Math.min(C.maxPaint, pl.paint + C.paint + gain.water)
            emit(g, 'income', { owner: p, sugar: gain.sugar, water: gain.water, yeast: gain.yeast, from: gain.from })
        }
        var healing = R.heals(g, p)
        g.tiles.forEach(function(t) {
            var u = t.unit
            if (!u || u.owner !== p) return
            u.acted = !!u.core
            if (u.core) u.mass = Math.min(u.max, u.mass + C.coreRegen)
        })
        healing.forEach(function(h) {
            g.tiles[h.to].unit.mass += h.amount
            emit(g, 'heal', { from: h.from, tile: h.to, amount: h.amount })
        })
        emit(g, 'turn', { owner: p, round: g.round })
    }

    function moldSpawn(g, tile, mass) {
        tile.unit = { id: ++g.nextId, owner: 2, mask: 0, mass: mass, max: C.mold.maxMass, core: false, acted: true }
        tile.owner = 2
        tile.tint = 0
        emit(g, 'mold', { tile: tile.id })
    }

    // The third player. It wakes up when the match drags on and nutrients pile up.
    function moldTurn(g) {
        var M = C.mold
        g.contamination += R.contamination(g)
        var colonies = g.tiles.filter(function(t) { return t.unit && t.unit.owner === 2 })
        colonies.forEach(function(t) { t.unit.mass = Math.min(M.maxMass, t.unit.mass + M.growth + g.waves) })
        for (var i = 0; i < g.waves && g.phase === 'play'; i++) {
            colonies = g.tiles.filter(function(t) { return t.unit && t.unit.owner === 2 })
            if (!colonies.length) break
            var from = colonies[store.prng.next(0, colonies.length - 1)]
            var targets = R.neighbours(g, from).filter(function(t) { return !t.unit || t.unit.owner !== 2 })
            if (!targets.length) continue
            // It smells food: nutrient soil first.
            var rich = targets.filter(function(t) { return t.kind !== 'plain' })
            var pool = rich.length ? rich : targets
            var to = pool[store.prng.next(0, pool.length - 1)]
            if (!to.unit) { moldSpawn(g, to, M.spawnMass + g.waves * 2); continue }
            emit(g, 'attack', { from: from.id, to: to.id, unit: from.unit.id, owner: 2, mask: 0, target: to.unit.owner, tmask: to.unit.mask })
            if (from.unit.mass > to.unit.mass * R.defenceFactor(to.unit) + R.land(g, to.unit.owner)) {
                killed(g, to, 2)
                if (g.phase === 'play') moldSpawn(g, to, M.spawnMass + g.waves * 2)
            } else {
                var bite = Math.max(1, Math.round(from.unit.mass / 4 / R.defenceFactor(to.unit)))
                if (bite >= to.unit.mass) killed(g, to, 2)
                else to.unit.mass -= bite
                emit(g, 'hurt', { tile: to.id, amount: bite })
            }
        }
        if (g.phase === 'play' && g.contamination >= 100) {
            g.contamination -= 100
            wave(g)
        }
    }

    // A new colony as close to the centre as it can get.
    function wave(g) {
        g.waves++
        var free = g.tiles.filter(function(t) { return !t.unit && t.kind !== 'base' })
        free.sort(function(a, b) { return R.distance(a, { q: 0, r: 0 }) - R.distance(b, { q: 0, r: 0 }) || a.id - b.id })
        if (free.length) moldSpawn(g, free[0], C.mold.mass + C.mold.massPerWave * (g.waves - 1))
        emit(g, 'wave', { wave: g.waves })
    }

    function act(g, a) {
        var from = g.tiles[a.from], to = g.tiles[a.to]
        if (!from || !to || !from.unit || from.unit.owner !== g.active) return
        var action = R.actions(g, from).find(function(x) { return x.to === a.to })
        if (!action) return
        var u = from.unit
        u.acted = true
        if (action.kind === 'move') {
            from.unit = null
            to.unit = u
            var fresh = to.owner !== u.owner
            claim(to, u)
            emit(g, 'move', { from: from.id, to: to.id, unit: u.id, fresh: fresh })
            if (fresh) grab(g, to, u.owner)
        } else if (action.kind === 'join') {
            from.unit = null
            to.unit.mass += u.mass
            to.unit.max = Math.max(to.unit.max, to.unit.mass)
            emit(g, 'join', { from: from.id, to: to.id, unit: u.id, into: to.unit.id })
        } else battle(g, from, to)
    }

    // The attacker comes either from a hex or straight from the dish; then `from` is not a tile of the field.
    function battle(g, from, to) {
        var list = petriBattle.muster(g, from, to), force = petriBattle.power(g, list), result = petriBattle.fight(list, force), attacker = from.unit, defender = to.unit
        emit(g, 'battle', { from: from.id, to: to.id, list: list, force: force, winner: result.winner })
        list.forEach(function(x) {
            var t = x.tile < 0 ? from : g.tiles[x.tile], u = t.unit, mass = Math.round(u.mass - x.share + result.left[x.id])
            if (mass >= 1) u.mass = mass
            else if (x.tile < 0) t.unit = null
            else killed(g, t, x.side ? attacker.owner : defender.owner)
        })
        if (result.winner === 0 && !to.unit && g.phase === 'play') {
            // The attacker marches in; if it died, the soil still goes to its colony.
            to.owner = attacker.owner
            to.tint = attacker.mask
            if (from.unit) { from.unit = null; to.unit = attacker }
            grab(g, to, attacker.owner)
        }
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
            emit(state.petri, 'turn', { owner: 0, round: 1 })
        })

        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) {
            if (a && a.game) state.petri = JSON.parse(JSON.stringify(a.game))
        }, 'petri')

        on('P_SLIDE', function(g, a) {
            var pl = g.players[g.active]
            if (pl.moves < 1 || ['left', 'right', 'up', 'down'].indexOf(a.dir) < 0) return
            var result = D.slide(pl.cells, a.dir)
            if (!result.changed) {
                if (result.blocked.length) emit(g, 'blocked', { owner: g.active, pairs: result.blocked })
                return
            }
            pl.cells = result.cells
            pl.moves--
            result.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v) })
            var spore = spawn(g, g.active)
            emit(g, 'slide', { owner: g.active, moves: result.moves, merges: result.merges, spawn: spore, blocked: result.blocked })
        })

        on('P_PAINT', function(g, a) {
            if (C.classes.indexOf(a.color) < 0 || R.paintReason(g, g.active, a.cell)) return
            var pl = g.players[g.active], tile = pl.cells[a.cell]
            if (tile.c === a.color) return
            var was = tile.c
            tile.c = a.color
            pl.paint--
            emit(g, 'paint', { owner: g.active, cell: a.cell, tile: tile.id, color: a.color, was: was })
        })

        on('P_BIN', function(g, a) {
            var pl = g.players[g.active]
            if (!pl.cells[a.cell] || pl.moves < 1) return
            emit(g, 'bin', { owner: g.active, cell: a.cell })
            pl.cells[a.cell] = null
            pl.moves--
        })

        on('P_PLANT', function(g, a) {
            var pl = g.players[g.active], tile = pl.cells[a.cell]
            if (!tile || tile.v < C.minPlant) return
            var goal = R.drops(g, g.active, tile).find(function(x) { return x.to === a.tile })
            if (!goal) return
            var spot = g.tiles[a.tile], unit = { id: ++g.nextId, owner: g.active, mask: tile.c, mass: tile.v, max: tile.v, core: false, acted: true }
            pl.cells[a.cell] = null
            pl.planted++
            if (goal.kind === 'attack') { battle(g, { id: -1, unit: unit }, spot); return }
            if (goal.kind === 'join') {
                spot.unit.mass += tile.v
                spot.unit.max = Math.max(spot.unit.max, spot.unit.mass)
                emit(g, 'join', { from: -1, to: spot.id, unit: unit.id, into: spot.unit.id })
                return
            }
            var fresh = spot.owner !== g.active
            spot.unit = unit
            claim(spot, unit)
            emit(g, 'plant', { owner: g.active, cell: a.cell, tile: spot.id, unit: unit.id })
            if (fresh) grab(g, spot, g.active)
        })

        on('P_ACT', act)

        on('P_END', function(g) {
            if (g.active === 1) {
                moldTurn(g)
                if (g.phase !== 'play') return
                g.round++
                if (g.round > C.maxRounds) {
                    var a = R.count(g, 0), b = R.count(g, 1)
                    finish(g, a === b ? -1 : a > b ? 0 : 1, 'time')
                    return
                }
            }
            g.active = 1 - g.active
            startTurn(g)
        })
    }

    window.petriSystem = { init: init }
})()
