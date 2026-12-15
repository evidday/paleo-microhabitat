// Store handlers: the only place where game state changes. All chance comes from store.prng.
// A round: the first scientist works in the lab and seals an order, then the second one, then the orders open at once.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // Visual layers read these records; rules never do.
    function emit(g, kind, data) {
        g.events.push(Object.assign({ id: ++g.eventId, kind: kind }, data))
        if (g.events.length > 80) g.events.shift()
    }
    function pick(list) { return list[store.prng.next(0, list.length - 1)] }

    // One newborn on a free cell of a dish.
    function sprout(g, p, v) {
        var cells = g.players[p].cells, free = []
        cells.forEach(function(c, i) { if (!c) free.push(i) })
        if (!free.length) return -1
        var cell = pick(free), luck = store.prng.next(1, 100)
        v = v || C.odds.find(function(o) { return luck <= o[0] })[1]
        cells[cell] = { id: ++g.nextId, v: v, c: D.hue(v) }
        return cell
    }
    function gift(g, p) {
        var pl = g.players[p]
        if (pl.items.length >= C.shelf) return null
        var name = pick(C.reagents)
        pl.items.push(name)
        return name
    }

    function create(mode) {
        var g = {
            phase: 'play', mode: ['solo', 'hotseat', 'room'].indexOf(mode) < 0 ? 'solo' : mode, round: 1, active: 0, tiles: [], players: [], bases: C.bases.slice(), nextId: 0,
            heat: 1, log: [], winner: null, cause: '', events: [], eventId: 0
        }
        R.CELLS.forEach(function(at, i) { g.tiles.push({ id: i, x: at.x, z: at.z, kind: 'soil', type: C.types[i] || '', owner: -1, unit: null, food: null, mold: 0 }) })
        g.bases.forEach(function(id, p) {
            g.tiles[id].kind = 'mother'
            g.tiles[id].owner = p
            g.tiles[id].unit = { id: ++g.nextId, owner: p, items: [], core: true }
            g.players.push({ cells: [], items: [], stars: 0, moves: 0, plan: null, sealed: false, best: 0, taken: 0, kills: 0, lost: 0 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
            sprout(g, p); sprout(g, p); sprout(g, p)
        })
        // Wild guards are the same for both sides; mold sits on the middle star.
        g.tiles.forEach(function(t, i) {
            var j = R.mirror(i)
            if (t.kind !== 'soil' || i > j) return
            if (i === j) { t.mold = C.moldStart; return }
            var need = pick(C.guards[t.type])
            ;[i, j].forEach(function(k) { g.tiles[k].food = { id: ++g.nextId, need: need } })
        })
        note(g)
        return g
    }

    // The lab journal: stars of both players after every round.
    function note(g) { g.log.push([g.players[0].stars, g.players[1].stars, R.moldy(g)]) }
    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // Who starts a round alternates, and so does who goes first in every step of the plans.
    function first(g) { return (g.round + 1) % 2 }
    function startLab(g) {
        g.players[g.active].moves = C.pushes
        emit(g, 'turn', { owner: g.active, round: g.round })
    }

    // A cell changes hands: the new garrison stands there.
    function occupy(g, t, p, items, what) {
        t.owner = p
        t.unit = { id: ++g.nextId, owner: p, items: items.sort(function(a, b) { return b.v - a.v }).slice(0, C.squad), core: false }
        t.food = null
        t.mold = 0
        g.players[p].taken++
        emit(g, 'plant', { owner: p, tile: t.id, unit: t.unit.id, what: what, sum: R.total(t.unit.items) })
    }
    function kill(g, t, owner, items) {
        if (owner < 2) g.players[owner].lost += items.length
        emit(g, 'death', { tile: t.id, owner: owner, mask: items.length ? items[0].c : 0, unit: t.unit && t.unit.owner === owner ? t.unit.id : -2 })
    }
    // One fight, shown by the arena. Returns the side that wins; a draw goes to the second one, the defender.
    function fight(g, t, a, b) {
        var pa = R.power(a.items, 'attack', g.heat, a.tonic), pb = R.power(b.items, b.hold ? 'hold' : 'attack', g.heat, b.tonic), win = pa > pb ? 0 : 1
        emit(g, 'battle', { to: t.id, what: b.owner === 2 ? 'clean' : 'attack', heat: g.heat, list: petriBattle.muster(a.owner, a.items, b.owner, b.items), force: [{ own: Math.round(pa), total: pa }, { own: Math.round(pb), total: pb + (win ? 0.001 : 0) }], winner: win })
        return win
    }

    // One step of both plans. Every cell somebody sent a squad to is settled on its own.
    function march(g, orders, step) {
        var done = {}
        orders.forEach(function(o) {
            if (!o || done[o.tile]) return
            done[o.tile] = true
            var t = g.tiles[o.tile], here = orders.filter(function(x) { return x && x.tile === o.tile }), mine = t.owner >= 0 && t.owner < 2 ? t.owner : -1
            var home = here.find(function(x) { return x.owner === mine }), guests = here.filter(function(x) { return x.owner !== mine })
            // The owner of the cell defends with the garrison and whatever came to help.
            if (home && !guests.length) { t.unit.items = t.unit.items.concat(home.items).sort(function(a, b) { return b.v - a.v }).slice(0, C.squad); emit(g, 'plant', { owner: mine, tile: t.id, unit: t.unit.id, what: 'add', sum: R.total(t.unit.items) }); return }
            var guest = guests[0]
            if (mine >= 0) {
                var guard = { owner: mine, items: t.unit.items.concat(home ? home.items : []), hold: true, tonic: home && home.tonic }
                if (fight(g, t, guest, guard) === 0) { kill(g, t, mine, guard.items); g.players[guest.owner].kills++; occupy(g, t, guest.owner, guest.items, 'attack') }
                else { kill(g, t, guest.owner, guest.items); t.unit.items = guard.items.sort(function(a, b) { return b.v - a.v }).slice(0, C.squad) }
                return
            }
            // A free cell: if both came, they fight first, then the winner meets the wild guard. Heat helps against it too.
            var winner = guests[0]
            if (guests.length > 1) {
                var w = fight(g, t, guests[0], guests[1])
                winner = guests[w]
                kill(g, t, guests[1 - w].owner, guests[1 - w].items)
            }
            if (R.power(winner.items, 'attack', g.heat, winner.tonic) >= R.number(g, t)) { if (t.mold) emit(g, 'death', { tile: t.id, owner: 2, mask: 0, unit: -2 }); occupy(g, t, winner.owner, winner.items, t.mold ? 'clean' : 'take') }
            else kill(g, t, winner.owner, winner.items)
        })
    }
    // Both plans open at once and run step by step: first the thermostat, then the squads.
    function resolve(g) {
        var plans = g.players.map(function(pl) { return pl.plan || [] })
        emit(g, 'reveal', { plans: plans.map(function(list) { return list.map(function(s) { return s.tile !== undefined ? { tile: s.tile, sum: R.total(s.items) } : s.mark !== undefined ? { mark: s.mark } : null }) }) })
        for (var k = 0; k < C.steps; k++) {
            var marks = plans.map(function(list) { return list[k] && list[k].mark !== undefined ? list[k].mark : -1 }).filter(function(m) { return m >= 0 })
            if (marks.length) {
                // Two hands on one thermostat: if they disagree, it stays in the middle.
                var was = g.heat
                g.heat = marks.length === 2 && marks[0] !== marks[1] ? 1 : marks[0]
                emit(g, 'heat', { step: k, mark: g.heat, was: was })
            }
            var squads = plans.map(function(list, p) { var s = list[k]; return s && s.tile !== undefined ? Object.assign({ owner: p }, s) : null })
            if (first(g)) squads.reverse()
            march(g, squads, k)
        }
        g.players.forEach(function(pl) { pl.plan = null; pl.sealed = false })
    }

    // Every held cell gives something; whoever holds less gets a reagent to catch up.
    function harvest(g) {
        g.players.forEach(function(pl, p) {
            var got = { owner: p, born: [], items: [], stars: 0 }
            R.soil(g).forEach(function(t) {
                if (t.owner !== p) return
                if (t.type === 'broth') { var c = sprout(g, p); if (c >= 0) got.born.push(c) }
                if (t.type === 'store' && g.round % C.storeEvery === 0) { var n = gift(g, p); if (n) got.items.push(n) }
                if (t.type === 'star') got.stars++
            })
            if (R.land(g, p) < R.land(g, 1 - p)) { var catchup = gift(g, p); if (catchup) got.items.push(catchup) }
            pl.stars += got.stars
            emit(g, 'harvest', got)
        })
    }
    function nature(g) {
        var list = R.creep(g)
        list.forEach(function(id) {
            var t = g.tiles[id]
            if (t.unit) kill(g, t, t.owner, t.unit.items)
            t.mold = R.number(g, t) || C.moldStart
            t.food = t.unit = null
            t.owner = -1
        })
        if (list.length) emit(g, 'mold', { list: list })
    }

    function endRound(g) {
        resolve(g)
        harvest(g)
        nature(g)
        // The shared dish cools down to the middle mark: heat has to be planned every round anew.
        if (C.settle && g.heat !== 1) { emit(g, 'heat', { step: -1, mark: 1, was: g.heat }); g.heat = 1 }
        var s = [g.players[0].stars, g.players[1].stars]
        if (Math.max(s[0], s[1]) >= C.goal || g.round >= C.maxRounds) {
            var a = s[0] * 100 + R.land(g, 0), b = s[1] * 100 + R.land(g, 1)
            finish(g, a === b ? -1 : a > b ? 0 : 1, Math.max(s[0], s[1]) >= C.goal ? 'stars' : 'time')
            return
        }
        note(g)
        g.round++
        g.active = first(g)
        startLab(g)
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
            startLab(state.petri)
        })

        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) {
            if (a && a.game) state.petri = JSON.parse(JSON.stringify(a.game))
        }, 'petri')

        // A push moves everything, fuses equal numbers and lets one mushroom sprout. A push that moves nothing costs nothing.
        on('P_SLIDE', function(g, a) {
            var pl = g.players[g.active], gone = [], born = []
            if (D.DIRS.indexOf(a.dir) < 0 || pl.moves < 1) return
            if (D.jammed(pl.cells)) {
                gone = pl.cells.map(function(c, i) { return i }).sort(function(x, y) { return pl.cells[x].v - pl.cells[y].v || x - y }).slice(0, 2)
                gone.forEach(function(i) { pl.cells[i] = null })
            }
            var result = D.slide(pl.cells, a.dir)
            if (!result.changed && !gone.length && pl.cells.some(Boolean)) return
            pl.moves--
            pl.cells = result.cells
            var cell = sprout(g, g.active)
            if (cell >= 0) born.push(cell)
            result.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v) })
            emit(g, 'slide', { owner: g.active, moves: result.moves, merges: result.merges, gone: gone, born: born })
        })

        // Reagents from the shelf: free, at any time of the own lab.
        on('P_USE', function(g, a) {
            var pl = g.players[g.active], name = pl.items[a.item], m = pl.cells[a.cell]
            if (!name || pl.sealed) return
            if (name === 'catalyst') { if (!m || m.v * 2 > C.maxValue) return; m.v *= 2; m.c = D.hue(m.v); pl.best = Math.max(pl.best, m.v) }
            else if (name === 'scalpel') {
                if (!m || m.v < 4) return
                var free = pl.cells.findIndex(function(c) { return !c })
                if (free < 0) return
                m.v /= 2; m.c = D.hue(m.v)
                pl.cells[free] = { id: ++g.nextId, v: m.v, c: m.c }
            }
            else if (name === 'pipette') { if (sprout(g, g.active, C.pipette) < 0) return }
            else if (name === 'tonic') { if (pl.tonic) return; pl.tonic = true }
            pl.items.splice(a.item, 1)
            emit(g, 'item', { owner: g.active, name: name, cell: a.cell })
        })

        // The sealed plan: up to three steps, each a squad going somewhere or a turn of the shared thermostat.
        on('P_ORDER', function(g, a) {
            var p = g.active, pl = g.players[p], steps = Array.isArray(a.steps) ? a.steps.slice(0, C.steps) : [], used = [], plan = []
            if (pl.sealed) return
            for (var k = 0; k < steps.length; k++) {
                var s = steps[k] || {}
                if (s.mark !== undefined) { if (!(s.mark in C.degrees) || !Number.isInteger(s.mark)) return; plan.push({ mark: s.mark }); continue }
                var from = Array.isArray(s.cells) ? s.cells : []
                if (!from.length) { plan.push(null); continue }
                var t = g.tiles[s.tile]
                if (!Number.isInteger(s.tile) || !t || from.some(function(c, i) { return !pl.cells[c] || from.indexOf(c) !== i || used.indexOf(c) >= 0 })) return
                var items = from.map(function(c) { return { v: pl.cells[c].v, c: pl.cells[c].c } })
                if (!R.open(g, p, t) || items.length > C.squad || !t.unit && t.owner !== p && R.power(items, 'attack', 2) < R.number(g, t)) return
                used = used.concat(from)
                plan.push({ tile: s.tile, items: items, tonic: !!pl.tonic && !plan.some(function(x) { return x && x.tonic }) })
            }
            used.forEach(function(c) { pl.cells[c] = null })
            if (plan.some(function(x) { return x && x.tonic })) pl.tonic = false
            pl.plan = plan
            pl.sealed = true
            pl.moves = 0
            emit(g, 'seal', { owner: p, steps: plan.length })
            if (p === first(g)) { g.active = 1 - p; startLab(g) }
            else endRound(g)
        })
    }

    window.petriSystem = { init: init }
})()
