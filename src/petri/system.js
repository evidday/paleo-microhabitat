// State of a match. Discrete actions come through store handlers, fights and mold through update().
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
    // One of the keys of { key: chance }.
    function roll(odds) { var k = Object.keys(odds), left = chance(), i = 0; while (i < k.length - 1 && left >= odds[k[i]]) left -= odds[k[i++]]; return Number(k[i]) }
    function free(cells) { return cells.map(function(m, i) { return m ? -1 : i }).filter(function(i) { return i >= 0 }) }
    function plant(g, p, cell, c, v, how) {
        var pl = g.players[p]
        pl.cells[cell] = { id: ++g.nextId, v: v, c: c }
        pl.best = Math.max(pl.best, v)
        emit(g, 'sprout', { o: p, cell: cell, c: c, v: v, how: how })
    }

    function create(mode, level) {
        var g = {
            phase: 'play', mode: mode === 'room' ? 'room' : 'solo', level: level || 0, mood: store.prng.next(0, 999), time: 0, round: 0, stage: 'grow', left: C.patience, victor: -1,
            bases: C.bases.slice(), nextId: 0, tiles: [], units: [], vials: [], throws: [], players: [], drop: 0, spore: 0, spores: 0, log: [], winner: null, cause: '', events: [], eventId: 0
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
            g.players.push({ cells: [], heat: 0.5, food: 0, hp: C.mother, best: 2, wins: 0, mixes: 0, strains: {}, kin: [], offer: null, gifts: null, ready: false, ice: 1 })
            for (var i = 0; i < C.dishSize * C.dishSize; i++) g.players[p].cells.push(null)
            g.players[p].food = Math.round(C.food.start * R.share(g, p))
        })
        // The same handful for both, on the same cells.
        for (var i = 0; i < C.startWith; i++) {
            var cell = pick(free(g.players[0].cells)), c = C.primaries[i % 3], v = i % 2 ? 4 : 2
            plant(g, 0, cell, c, v, 'start'); plant(g, 1, cell, c, v, 'start')
        }
        note(g)
        return g
    }
    // The lab journal: hexes of both sides from time to time.
    function note(g) { g.log.push([R.land(g, 0), R.land(g, 1), R.rotten(g)]) }

    function finish(g, winner, cause) {
        note(g)
        g.phase = 'over'
        g.winner = winner
        g.cause = cause
        emit(g, 'over', { winner: winner })
    }

    // ---------- growth ----------
    // Three spores to choose from, never two equal ones and never all of one colour. In the cold they are still frozen.
    function offer(g, pl) {
        var k = R.climate(pl.heat), list = []
        while (list.length < C.offers) {
            var c = chance() < C.rare ? pick([3, 5, 6]) : pick(C.primaries), v = roll(k.odds)
            if (list.some(function(x) { return x.c === c && x.v === v }) || list.length === 2 && list.every(function(x) { return x.c === c })) continue
            list.push({ c: c, v: v })
        }
        pl.offer = { id: ++g.nextId, count: k.count, wait: k.wait, list: list, cells: [] }
        if (!pl.offer.wait) aim(pl)
    }
    // The cells are marked before the choice, so one can count ahead.
    function aim(pl) {
        var open = free(pl.cells)
        pl.offer.cells = []
        while (open.length && pl.offer.cells.length < pl.offer.count) pl.offer.cells.push(open.splice(store.prng.next(0, open.length - 1), 1)[0])
    }
    // Two different mutations and an exchange of mushrooms for a mushroom.
    function gifts(g, pl) {
        var keys = Object.keys(C.strains), out = []
        while (out.length < 2) out.push({ id: ++g.nextId, strain: keys.splice(store.prng.next(0, keys.length - 1), 1)[0], price: [], give: null })
        var one = { id: ++g.nextId, strain: '', price: [], give: { v: chance() < C.swap[0][1] ? C.swap[0][0] : C.swap[1][0], c: pick([6, 5, 3, 7]) } }
        while (one.price.length < (one.give.v > C.swap[0][0] ? C.price : C.price - 1)) one.price.push(pick(C.primaries))
        one.price.sort()
        pl.gifts = out.concat(one)
    }
    // A new step of a class and a secret set are announced when they gather in the dish.
    function gather(g) {
        g.players.forEach(function(pl, p) {
            var now = E.kin(pl.cells)
            now.forEach(function(k) { if (C.sets[k] ? pl.kin.indexOf(k) < 0 : E.level(pl.kin, k[0]) < Number(k[2])) emit(g, 'kin', { o: p, key: k }) })
            pl.kin = now
        })
    }

    // ---------- the fight ----------
    // Everybody jumps out of the dishes and stands on the field as in the dish.
    function deploy(g) {
        gather(g)
        g.stage = 'fight'; g.left = C.fight.time; g.units = []; g.vials = []; g.throws = []; g.victor = -1; g.over = false
        g.drop = store.prng.next(C.vial.first[0] * 10, C.vial.first[1] * 10) / 10
        emit(g, 'stage', { key: 'fight', round: g.round })
        var count = [0, 0]
        for (var cell = 0; cell < C.dishSize * C.dishSize; cell++) [cell % 2, 1 - cell % 2].forEach(function(p) {
            var pl = g.players[p], m = pl.cells[cell], at = R.post(p, cell)
            if (!m) return
            emit(g, 'send', { o: p, cell: cell, unit: enter(g, p, m, at.x, at.z, m.id) })
            if (pl.strains.twin && ++count[p] % Math.max(1, 4 - pl.strains.twin) === 0) emit(g, 'send', { o: p, cell: cell, unit: enter(g, p, m, at.x + 0.4, at.z, 0) })
        })
        g.players.forEach(function(pl, p) {
            pl.ready = false
            pl.ice = 1
            pl.kin.forEach(function(k) {
                var set = C.sets[k]
                if (set && set.frost) g.units.forEach(function(w) { if (w.o !== p) w.frost = Math.max(w.frost, set.frost) })
                if (set && set.rain) shower(g, p, set.rain, 0, p ? -4 : 4)
            })
        })
    }
    // `home` ties a fighter to its place in the dish.
    function enter(g, p, m, x, z, home) { var u = B.enlist(g, p, m.v, m.c, x, z); u.home = home; return u.id }
    // A mushroom rain: helpers for one fight.
    function shower(g, p, n, x, z) {
        for (var i = 0; i < n; i++) { var a = i / n * 6.283, u = B.enlist(g, p, C.grown, pick(C.primaries), x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4); R.inside(u); emit(g, 'send', { o: p, cell: -1, unit: u.id }) }
    }
    // Whoever reaches a vial first gets a surprise.
    function crack(g, u, vial) {
        var name = pick(C.surprises), mine = g.units.filter(function(w) { return w.o === u.o })
        g.vials = g.vials.filter(function(v) { return v !== vial })
        if (name === 'rain') shower(g, u.o, C.vial.rain, u.x, u.z)
        if (name === 'double') { var low = Math.min.apply(null, mine.map(function(w) { return w.v })); mine.forEach(function(w) { if (w.v === low) { w.v *= 2; w.n *= 2 } }) }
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
            var t = g.tiles[v.tile], u = g.units.find(function(w) { return w.n > 0 && w.frost <= 0 && Math.hypot(w.x - t.x, w.z - t.z) < 0.85 })
            if (u) crack(g, u, v)
        })
        if (Math.floor(g.left / 3) !== Math.floor((g.left - dt) / 3)) note(g)
        g.left -= dt
        var alive = [0, 1].map(function(p) { return g.units.some(function(u) { return u.o === p }) })
        if (!g.over && !(alive[0] && alive[1])) {
            g.over = true
            g.victor = alive[0] ? 0 : alive[1] ? 1 : -1
            g.left = Math.min(g.left, g.victor < 0 ? 0.8 : C.fight.rout)
            emit(g, 'rout', { o: g.victor })
        }
        if (g.left <= 0) settle(g)
    }
    // The survivors leap on the mother of the beaten side; then the mold comes.
    function settle(g) {
        if (g.victor >= 0) {
            var harm = Math.ceil(g.units.reduce(function(s, u) { return s + u.n }, 0) * C.fight.harm), foe = g.players[1 - g.victor]
            // A hurt mother cries: her tears are drops for the beaten side.
            var tears = Math.min(C.food.max - foe.food, Math.floor(harm / C.food.tears))
            foe.hp = Math.max(0, foe.hp - harm)
            foe.food += tears
            emit(g, 'leap', { o: g.victor, harm: harm, tears: tears })
            if (foe.hp <= 0) { finish(g, g.victor, 'mother'); return }
        }
        g.stage = 'mold'; g.left = C.after.time; g.vials = []; g.throws = []; g.spores = C.mold.spores[g.round]; g.spore = 1.2
        emit(g, 'stage', { key: 'mold', round: g.round })
    }

    // ---------- mold and harvest ----------
    // A spore of mold lands where nobody eats, most often next to the mold that is already there.
    function rot(g) {
        var bare = R.soil(g).filter(function(t) { return !t.mold && (t.owner < 0 || t.food <= 0) && !g.units.some(function(u) { return Math.hypot(u.x - t.x, u.z - t.z) < C.hex }) })
        var next = bare.filter(function(t) { return g.tiles.some(function(w) { return w.mold > 0.4 && R.beside(t, w) }) })
        if (!bare.length) return
        var t = pick(next.length && chance() < C.mold.creep ? next : bare)
        t.mold = 0.05
        emit(g, 'mold', { tile: t.id, o: t.owner })
        t.owner = -1
    }
    // As in Catan: one colour is drawn, and every hex of it pays its owner a drop and loses a portion.
    function harvest(g) {
        var c = pick(C.primaries), gain = g.players.map(function(pl, p) { return R.income(g, p, c) })
        g.players.forEach(function(pl, p) { pl.food = Math.min(C.food.max, pl.food + gain[p]) })
        emit(g, 'harvest', { c: c, gain: gain })
        R.soil(g).forEach(function(t) { if (t.c === c && t.owner >= 0 && t.food > 0) t.food-- })
    }
    function aftermath(g, dt) {
        var last = g.round === C.rounds - 1, was = g.left
        g.left -= dt
        if (g.spores > 0 && (g.spore -= dt) <= 0) { g.spores--; g.spore += C.mold.every; rot(g) }
        if (!last && was > C.after.harvest && g.left <= C.after.harvest) harvest(g)
        if (g.left > (last ? C.after.harvest : 0)) return
        if (last) { count(g); return }
        note(g)
        g.round++
        g.stage = 'grow'; g.left = C.patience
        emit(g, 'stage', { key: 'grow', round: g.round })
        g.units = []
        g.players.forEach(function(pl) { gifts(g, pl) })
    }
    // Nobody fell: hexes decide, then the health of the mothers.
    function count(g) {
        var a = g.players[0], b = g.players[1], x = R.land(g, 0) * 1000 + a.hp, y = R.land(g, 1) * 1000 + b.hp
        if (R.rotten(g) > Math.max(R.land(g, 0), R.land(g, 1))) finish(g, -1, 'mold')
        else finish(g, x === y ? -1 : x > y ? 0 : 1, 'time')
    }

    // Continuous part: called once per store.tick() with a fixed step.
    function update(dt) {
        var g = store.state.petri
        if (!g || g.phase !== 'play') return
        g.time += dt
        g.tiles.forEach(function(t) { if (t.mold > 0 && g.stage !== 'fight') t.mold = Math.min(1, t.mold + dt / C.mold.grow) })
        if (g.stage === 'fight') { battle(g, dt); return }
        if (g.stage === 'mold') { aftermath(g, dt); return }
        gather(g)
        var a = g.players[0], b = g.players[1]
        // Friends do not wait for each other for ever.
        if (g.mode === 'room' && a.ready !== b.ready && (g.left -= dt) <= 0) a.ready = b.ready = true
        if (a.ready && b.ready) deploy(g)
    }

    function on(type, turn, fn) {
        store.register(type, function(state, a) {
            var g = state.petri
            if (g.phase !== 'play' || !a || !g.players[a.o] || turn && turn.indexOf(R.turn(g, a.o)) < 0) return
            fn(g, g.players[a.o], a)
        }, 'petri')
    }

    function init() {
        store.state.petri = { phase: 'setup', events: [], eventId: 0 }
        store.register('P_START', function(state, a) { state.petri = create(a && a.mode, a && a.level) }, 'petri')
        // A friend's browser receives whole states from the host and never computes rules itself.
        store.register('P_ROOM_STATE', function(state, a) { if (a && a.game) state.petri = a.game }, 'petri')

        // A push moves everything, fuses equal numbers, drinks a drop and wakes new spores.
        on('P_SLIDE', ['slide'], function(g, pl, a) {
            if (D.DIRS.indexOf(a.dir) < 0) return
            var r = D.slide(pl.cells, a.dir)
            if (!r.changed) return
            pl.food--
            pl.cells = r.cells
            r.merges.forEach(function(m) { pl.best = Math.max(pl.best, m.v); if (m.mixed) pl.mixes++ })
            emit(g, 'slide', { o: a.o, moves: r.moves, merges: r.merges })
            if (!pl.offer) offer(g, pl)
            else if (--pl.offer.wait <= 0) { pl.offer.wait = 0; aim(pl) }
        })
        // One of three: a mushroom while growing, a gift at the beginning of a round.
        on('P_PICK', ['pick', 'gift'], function(g, pl, a) {
            if (!pl.gifts) {
                var one = pl.offer.list[a.i], where = pl.offer
                if (!one) return
                pl.offer = null
                emit(g, 'choose', { o: a.o, i: a.i, cells: where.cells })
                where.cells.forEach(function(cell) { plant(g, a.o, cell, one.c, one.v, 'pick') })
                if (where.cells.length < where.count) emit(g, 'spill', { o: a.o, c: one.c, v: one.v })
                return
            }
            var gift = pl.gifts[a.i], paid = gift && (gift.strain ? [] : E.pay(pl.cells, gift.price))
            if (!paid) return
            var gone = paid.map(function(cell) { return { cell: cell, id: pl.cells[cell].id, c: pl.cells[cell].c } })
            paid.forEach(function(cell) { pl.cells[cell] = null })
            pl.gifts = null
            emit(g, 'gift', { o: a.o, i: a.i, strain: gift.strain, give: gift.give, paid: gone })
            if (gift.strain) pl.strains[gift.strain] = (pl.strains[gift.strain] || 0) + 1
            else plant(g, a.o, paid[0], gift.give.c, gift.give.v, 'swap')
        })
        on('P_READY', ['ready'], function(g, pl, a) { pl.ready = true; emit(g, 'ready', { o: a.o }) })
        // The only gesture in a fight: a flask of ice, one per round.
        on('P_THROW', null, function(g, pl, a) {
            if (g.stage !== 'fight' || pl.ice < 1 || !isFinite(a.x) || !isFinite(a.z) || a.x === null || a.z === null) return
            var spot = { x: Number(a.x), z: Number(a.z) }
            R.inside(spot)
            pl.ice--
            g.throws.push({ o: a.o, x: spot.x, z: spot.z, left: C.ice.fly })
            emit(g, 'throw', { o: a.o, x: spot.x, z: spot.z })
        })
        on('P_HEAT', null, function(g, pl, a) {
            if (typeof a.heat === 'number' && a.heat >= 0 && a.heat <= 1) pl.heat = Math.round(a.heat * 2) / 2
        })
    }

    window.petriSystem = { init: init, update: update }
})()
