// Mushrooms and mold on the shared dish: they walk, drink and fight by themselves. One call is one step of time.
// Sides 0 and 1 are the players, side 2 is the mold. Mutates only g.units, g.pools and the players' drops and counters.
// No chance in here: the same state always gives the same step.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, K = C.kinds, MOLD = 2, S = null   // S: the sums of mutations of all sides, new every step

    function far(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) }
    // A mushroom's number is its health; v is the size it had, so a wounded one still hits like a big one.
    // `frost` are seconds it cannot move, `nap` says that it is asleep and not frozen, `woke` are seconds nobody can lull it again.
    function enlist(g, o, v, c, x, z) {
        var u = { id: ++g.nextId, o: o, v: v, n: v, c: c, x: x, z: z, cool: 0.25, frost: 0, nap: false, woke: 0, think: 0, by: 0, foe: 0, heard: 0, home: -1 }
        g.units.push(u)
        return u
    }
    // How quick a mushroom of this size is: 8 is the middle.
    function quick(v, power) { return v < C.nimble.from ? C.nimble.baby : Math.pow(2, (3 - Math.log2(v)) * power) }
    function width(v) { return 0.42 + Math.log2(Math.max(2, v)) * 0.07 }
    // How far a blow of u reaches: arms are measured from the belly, and big ones have big bellies.
    function reach(u, foe) { return K[u.c].reach + width(foe.v) + width(u.v) - 0.5 }
    // The trick of the species, if the mushroom has grown up to it.
    function trick(u) { return u.o < MOLD && R.star(u) ? K[u.c].power : '' }
    function pause(u) { return C.blow / quick(u.v, C.nimble.blow) / S[u.o].blow }
    function might(v) { return 1 + C.might * Math.max(0, Math.log2(Math.max(2, v)) - 1) }
    function power(u, foe) { return u.v * C.bite * might(u.v) * K[u.c].hit * S[u.o].hit * (u.o === MOLD ? C.mold.might : 1) * (foe.o === MOLD ? 1 + S[u.o].broom : 1) }
    function skin(u) { return might(u.v) * K[u.c].hp * S[u.o].hp * (trick(u) === 'guard' ? C.guard.skin : 1) }

    // The squad was sent to a pool: until a mushroom has come there it chases nobody, but whoever stands in its way gets a blow.
    function called(g, u) { var l = u.o < MOLD && g.players[u.o].call; return l && u.heard !== l.id ? l : null }

    // Where to go when nobody is near: to the nearest pool with something in it, then to the nearest rival.
    function plan(g, u) {
        var best = null, call = called(g, u), list = g.pools.filter(function(q) { return q.food > 0 && (!call || far(q, call) < C.pools.radius + 1) })
        function offer(cost, x, z) { if (!best || cost < best.cost) best = { cost: cost, x: x, z: z } }
        // Equal choices are settled the same way for both sides of the table.
        if (u.o === 1) list.reverse()
        list.forEach(function(q) {
            var d = far(u, q)
            // Whoever is already in the pool drinks where he stands.
            if (d < C.pools.radius * 0.72) offer(-9, u.x, u.z)
            else offer(d - C.pools.taste, q.x, q.z)
        })
        if (!call) g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0) offer(far(u, w) + (w.o === MOLD ? 1 : 0), w.x, w.z) })
        if (call && !best) {
            // Nothing to drink there: it comes to the place and is free again.
            if (far(u, call) < C.call.near) { u.heard = call.id; u.gx = u.x; u.gz = u.z; u.think = 0; return }
            best = { x: call.x, z: call.z }
        }
        // A healer walks behind the nearest friend.
        if (!call && trick(u) === 'heal') {
            var friend = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && w.n > 0 && K[w.c].power !== 'heal' && (!friend || far(u, w) < far(u, friend))) friend = w })
            if (friend) best = { x: friend.x, z: friend.z + (u.o ? -1.1 : 1.1) }
        }
        if (!best) best = { x: u.x, z: u.z }
        u.gx = best.x; u.gz = best.z
        u.think = 0.35
    }

    function walk(u, x, z, dt, hurry) {
        var d = Math.hypot(x - u.x, z - u.z), step = K[u.c].speed * quick(u.v, C.nimble.walk) * S[u.o].speed * (hurry ? C.call.speed : 1) * dt
        if (d < 0.05) return
        u.x += (x - u.x) / d * Math.min(step, d)
        u.z += (z - u.z) / d * Math.min(step, d)
        R.inside(u)
    }

    // Everybody near feels the blast; a bomb that was shot down goes off at half strength.
    function blast(g, u, share, emit) {
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0 && far(u, w) < C.boom.radius) { w.n -= u.v * C.boom.hit * might(u.v) * share / skin(w); w.by = u.id } })
        emit(g, 'boom', { o: u.o, x: u.x, z: u.z, v: u.v })
    }

    // The rival to strike: the nearest one, but whoever is close to a guard sees only the guard.
    function rival(g, u) {
        var foe = null, near = C.sight, shield = null, close = C.guard.far
        g.units.forEach(function(w) {
            if (w.o === u.o || w.n <= 0) return
            var d = far(u, w)
            if (d < near) { near = d; foe = w }
            if (d < close && trick(w) === 'guard') { close = d; shield = w }
        })
        return shield || foe
    }
    function act(g, u, dt, emit) {
        var does = trick(u), foe = rival(g, u), call = called(g, u)
        u.foe = foe ? foe.id : 0
        if (does === 'heal') {
            var hurt = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && w.n > 0 && w.n < w.v * 0.95 && far(u, w) < C.heal.far + width(w.v) && (!hurt || w.v - w.n > hurt.v - hurt.n)) hurt = w })
            if (hurt) {
                if (u.cool <= 0) { hurt.n = Math.min(hurt.v, hurt.n + Math.max(C.heal.least, hurt.v * C.heal.part)); u.cool = pause(u); emit(g, 'heal', { a: u.id, b: hurt.id }) }
                return
            }
        }
        if (does === 'sleep' && u.cool <= 0) {
            // It lulls the biggest one it can reach.
            var big = null
            g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0 && w.frost <= 0 && w.woke <= 0 && far(u, w) <= reach(u, w) && (!big || w.v > big.v)) big = w })
            if (big) { big.frost = C.sleep.time; big.nap = true; big.woke = C.sleep.time + C.sleep.awake; u.cool = pause(u) * 1.6; emit(g, 'lull', { a: u.id, b: big.id }); return }
        }
        if (foe && far(u, foe) <= reach(u, foe)) {
            if (u.cool <= 0) {
                u.cool = pause(u)
                if (does === 'boom') { blast(g, u, 1, emit); u.n = 0; u.by = -1; return }
                strike(g, u, foe, 1, emit)
                if (does === 'fan') g.units.filter(function(w) { return w.o !== u.o && w !== foe && w.n > 0 && far(u, w) <= reach(u, w) }).slice(0, C.fan.more).forEach(function(w) { strike(g, u, w, C.fan.part, emit) })
                if (does === 'sweep' || does === 'wake') sweep(g, u, foe, emit)
            }
            return
        } else if (foe && !call) { walk(u, foe.x, foe.z, dt); return }
        u.think -= dt
        if (u.think <= 0 || u.gx === undefined) plan(g, u)
        walk(u, u.gx, u.gz, dt, call)
    }
    function strike(g, u, foe, part, emit) {
        var harm = power(u, foe) * part / skin(foe), mine = S[u.o], his = S[foe.o]
        foe.n -= harm
        foe.by = u.id
        if (mine.leech) u.n = Math.min(u.v, u.n + harm * mine.leech)
        if (his.spike && K[u.c].reach < 1) { u.n -= harm * his.spike; if (u.n <= 0) u.by = foe.id }
        emit(g, 'blow', { a: u.id, b: foe.id, strong: harm > foe.v * C.strong })
    }
    // A blow that throws everybody around aside.
    function sweep(g, u, foe, emit) {
        g.units.forEach(function(w) {
            if (w.o === u.o || w.n <= 0) return
            var d = far(u, w), room = C.sweep.radius + width(w.v) * 0.5
            if (d > room) return
            if (w !== foe) strike(g, u, w, C.sweep.part, emit)
            if (w.v < u.v * 2) { w.x += (w.x - u.x) / Math.max(0.1, d) * 0.55; w.z += (w.z - u.z) / Math.max(0.1, d) * 0.55; R.inside(w) }
        })
        emit(g, 'sweep', { o: u.o, x: u.x, z: u.z, v: u.v })
    }

    function spread(g) {
        for (var i = 0; i < g.units.length; i++) for (var j = i + 1; j < g.units.length; j++) {
            var a = g.units[i], b = g.units[j], d = far(a, b), want = width(a.v) + width(b.v)
            if (d >= want) continue
            // Exactly the same place: part by number, so the step stays predictable.
            var nx = d > 0.001 ? (b.x - a.x) / d : a.id % 2 ? 1 : -1, nz = d > 0.001 ? (b.z - a.z) / d : 0.3, push = (want - d) * 0.35
            a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push
        }
    }

    // A pool feeds only one side at a time: while rivals stand in it too, nobody drinks. Sleepers do not count.
    function drink(g, dt, emit) {
        g.pools.forEach(function(q) {
            if (!(q.food > 0)) return
            var there = g.units.filter(function(u) { return u.n > 0 && u.frost <= 0 && far(u, q) < C.pools.radius }), o = there.length ? there[0].o : -1
            q.who = o < 0 ? -1 : there.some(function(u) { return u.o !== o }) ? 3 : o
            if (q.who < 0 || q.who > 2) return
            var was = Math.ceil(q.food)
            q.food = Math.max(0, q.food - (o === MOLD ? C.mold.sip : C.pools.sip * Math.min(C.pools.crowd, there.length)) * dt)
            if (q.food < 0.001) q.food = 0
            var got = was - Math.ceil(q.food)
            if (!got) return
            if (o === MOLD) { there[0].v += got; there[0].n += got; emit(g, 'slurp', { unit: there[0].id }); return }
            g.players[o].drops += got
            g.players[o].eaten += got
            emit(g, 'gain', { o: o, x: q.x, z: q.z, n: got })
        })
    }

    function bury(g, emit) {
        var gone = g.units.filter(function(u) { return u.n <= 0 })
        if (!gone.length) return
        gone.forEach(function(u) {
            var killer = g.units.find(function(w) { return w.id === u.by }), does = trick(u)
            emit(g, 'fall', { unit: u.id, o: u.o, v: u.v, c: u.c, x: u.x, z: u.z })
            if (killer && killer.o < 2) g.players[killer.o].wins++
            // Beaten mold gives back a part of what it is made of.
            if (u.o === MOLD) { spill(g, u.x, u.z, Math.max(1, Math.round(u.v * C.mold.back)), emit); return }
            if (does === 'boom' && u.by !== -1) blast(g, u, 0.5, emit)
            if (S[u.o].bang && does !== 'boom') blast(g, u, S[u.o].bang, emit)
            // An heir is a child; children leave nobody.
            var heirs = g.players[u.o].strains.heir
            if (heirs && u.v >= 8) enlist(g, u.o, Math.max(2, u.v / 4) * Math.min(2, heirs), C.kinds[u.c].power === 'wake' ? C.RED : u.c, u.x, u.z)
        })
        g.units = g.units.filter(function(u) { return u.n > 0 })
    }
    // Spilt broth joins a pool that is close, so there are few numbers on the field.
    function spill(g, x, z, food, emit) {
        var q = g.pools.filter(function(w) { return w.food > 0 && far(w, { x: x, z: z }) < C.pools.merge })[0]
        if (q) { q.food += food; q.full = Math.max(q.full, q.food); q.life = Math.max(q.life, C.pools.rot / 2) }
        else g.pools.push({ id: ++g.nextId, x: x, z: z, food: food, full: food, life: C.pools.rot, who: -1 })
        emit(g, 'food', { x: x, z: z })
    }

    function step(g, dt, emit) {
        S = [R.boost(g, 0), R.boost(g, 1), R.boost(g, MOLD)]
        g.units.slice().forEach(function(u) {
            if (u.woke > 0) u.woke -= dt
            if (u.frost > 0) { u.frost -= dt; if (u.frost <= 0) u.nap = false; return }
            u.cool -= dt
            if (u.n > 0) act(g, u, dt, emit)
        })
        spread(g)
        drink(g, dt, emit)
        bury(g, emit)
    }

    window.petriBattle = { step: step, enlist: enlist, spill: spill, width: width, reach: reach, quick: quick, MOLD: MOLD }
})()
