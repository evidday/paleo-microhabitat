// Mushrooms on the shared dish: they fight, take hexes and scrub mold by themselves. One call is one step of time.
// Mutates only g.units, g.tiles and players[].wins. No chance in here: the same state always gives the same step.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, E = petriBreed, K = C.kinds, S = null   // S: the sums of mutations and families of both sides, new every step

    function far(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) }
    // A mushroom's number is its health; v is the size it had, so a wounded one still hits like a big one.
    function enlist(g, o, v, c, x, z) {
        var u = { id: ++g.nextId, o: o, v: v, n: v, c: c, x: x, z: z, cool: 0.25, frost: 0, think: 0, to: -1, by: 0, foe: 0 }
        g.units.push(u)
        return u
    }
    // How quick a mushroom of this size is: 8 is the middle.
    function quick(v, power) { return v < C.nimble.from ? C.nimble.baby : Math.pow(2, (3 - Math.log2(v)) * power) }
    function width(v) { return 0.42 + Math.log2(v) * 0.07 }
    // How far a blow of u reaches: arms are measured from the belly, and big ones have big bellies.
    function reach(u, foe) { return K[u.c].reach + (S && K[u.c].reach > 1 ? E.of(S[u.o], u, 'reach') : 0) + width(foe.v) + width(u.v) - 0.5 }
    function pause(u) { return C.blow / quick(u.v, C.nimble.blow) / E.of(S[u.o], u, 'blow') }
    // Every fusion makes a mushroom stronger than the two it was made of.
    function might(v) { return 1 + C.might * Math.max(0, Math.log2(v) - 2) }
    function power(u) { return u.v * C.bite * might(u.v) * K[u.c].hit * E.of(S[u.o], u, 'hit') }
    function skin(u) { return might(u.v) * K[u.c].hp * E.of(S[u.o], u, 'hp') }

    // Where to go when nobody is near: to the nearest enemy, a vial, a hex that is not mine; when all is done, home to rest.
    function plan(g, u) {
        var best = null, foes = 0
        function offer(cost, x, z, to) { if (!best || cost < best.cost) best = { cost: cost, x: x, z: z, to: to } }
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0) { foes++; offer(far(u, w) - (R.strength(u.c, w.c) > 1 ? C.taste : 0), w.x, w.z, -1) } })
        var soil = R.soil(g)
        // Equal choices are settled the same way for both sides of the table.
        if (!u.o) soil.reverse()
        soil.forEach(function(t) {
            if (t.owner === u.o) return
            // Friends spread out instead of walking in a pack.
            var busy = g.units.filter(function(w) { return w.o === u.o && w.id !== u.id && w.to === t.id }).length
            offer(far(u, t) + busy * 1.6 + (t.mold > 0 ? C.mold.dread : 0) + (foes ? C.fight.duty : 0), t.x, t.z, t.id)
        })
        g.vials.forEach(function(v) { var t = g.tiles[v.tile]; offer(far(u, t) * 0.7, t.x, t.z, -1) })
        // A healer walks behind the nearest friend.
        if (foes && K[u.c].power === 'heal') {
            var friend = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && K[w.c].power !== 'heal' && (!friend || far(u, w) < far(u, friend))) friend = w })
            if (friend) best = { x: friend.x, z: friend.z + (u.o ? -0.9 : 0.9), to: -1 }
        }
        if (!best) best = { x: u.x, z: u.z, to: -1 }
        u.gx = best.x; u.gz = best.z; u.to = best.to
        u.think = 0.35
    }

    function walk(u, x, z, dt) {
        var d = Math.hypot(x - u.x, z - u.z), step = K[u.c].speed * quick(u.v, C.nimble.walk) * S[u.o].speed * dt * (u.stuck ? C.mold.slow : 1)
        if (d < 0.05) return
        u.x += (x - u.x) / d * Math.min(step, d)
        u.z += (z - u.z) / d * Math.min(step, d)
        R.inside(u)
    }

    // Everybody near feels the blast; a bomb that was shot down goes off at half strength.
    function blast(g, u, share, emit) {
        share *= E.of(S[u.o], u, 'boom')
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0 && far(u, w) < C.boom.radius) { w.n -= u.v * C.boom.hit * share / skin(w); w.by = u.id } })
        emit(g, 'boom', { o: u.o, x: u.x, z: u.z, v: u.v })
    }

    function act(g, u, dt, emit) {
        var k = K[u.c], foe = null, near = C.sight, taste = C.sight
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0) {
            // It would rather fight somebody it is strong against.
            var d = far(u, w), like = d - (R.strength(u.c, w.c) > 1 ? C.taste : 0)
            if (d < C.sight && like < taste) { taste = like; near = d; foe = w }
        } })
        u.foe = foe ? foe.id : 0
        if (k.power === 'heal') {
            var hurt = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && w.n > 0 && w.n < w.v * 0.95 && far(u, w) < k.reach + 0.4 && (!hurt || w.n / w.v < hurt.n / hurt.v)) hurt = w })
            if (hurt) {
                if (u.cool <= 0) { hurt.n = Math.min(hurt.v, hurt.n + u.v * C.heal * E.of(S[u.o], u, 'heal')); u.cool = pause(u); emit(g, 'heal', { a: u.id, b: hurt.id }) }
                return
            }
        }
        if (foe && near <= reach(u, foe)) {
            if (u.cool > 0) return
            u.cool = pause(u)
            if (k.power === 'boom') { blast(g, u, 1, emit); u.n = 0; u.by = -1; return }
            var harm = power(u) * R.strength(u.c, foe.c) / skin(foe), mine = S[u.o], his = S[foe.o]
            foe.n -= harm
            foe.by = u.id
            if (mine.leech) u.n = Math.min(u.v, u.n + harm * mine.leech)
            if (his.spike && k.reach < 1) { u.n -= harm * his.spike; if (u.n <= 0) u.by = foe.id }
            emit(g, 'blow', { a: u.id, b: foe.id, strong: R.strength(u.c, foe.c) > 1 })
            return
        }
        if (foe) { walk(u, foe.x, foe.z, dt); return }
        u.think -= dt
        if (u.think <= 0 || u.gx === undefined) plan(g, u)
        walk(u, u.gx, u.gz, dt)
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

    // Whoever steps on a hex with no enemy around takes it.
    function claim(g, emit) {
        g.units.forEach(function(u) {
            if (u.n <= 0) return
            var t = R.under(g, u.x, u.z)
            if (!t || t.kind !== 'soil' || t.owner === u.o || t.mold > 0) return
            if (g.units.some(function(w) { return w.o !== u.o && w.n > 0 && far(w, t) < 1.3 })) return
            t.owner = u.o
            emit(g, 'take', { o: u.o, tile: t.id })
        })
    }

    // Mold is scrubbed off where a mushroom stands, for some of its strength.
    function live(g, dt, emit) {
        g.units.forEach(function(u) {
            if (u.n <= 0 || u.frost > 0) return
            var t = R.under(g, u.x, u.z), rot = !!t && t.mold > 0
            u.stuck = rot
            if (S[u.o].rest) u.n = Math.max(u.n, Math.min(u.v, u.n + u.v * S[u.o].rest * dt))
            if (!rot) return
            // Mold tires, but it never finishes anybody off.
            u.n = Math.max(Math.min(1, u.n), u.n - C.mold.bite * dt / (1 + S[u.o].broom))
            t.mold -= dt / C.mold.clean * (1 + S[u.o].broom)
            if (t.mold > 0) return
            t.mold = 0; t.food = C.food.portions; t.owner = u.o
            emit(g, 'take', { o: u.o, tile: t.id, fresh: true })
        })
    }

    function bury(g, emit) {
        var gone = g.units.filter(function(u) { return u.n <= 0 })
        if (!gone.length) return
        gone.forEach(function(u) {
            var killer = g.units.find(function(w) { return w.id === u.by }), power = K[u.c].power
            emit(g, 'fall', { unit: u.id, o: u.o, v: u.v, c: u.c, x: u.x, z: u.z })
            if (u.by > 0) g.players[1 - u.o].wins++
            if (power === 'boom' && u.by !== -1) blast(g, u, 0.5, emit)
            if (S[u.o].bang && power !== 'boom') blast(g, u, S[u.o].bang, emit)
            // An heir is a child; children leave nobody.
            if (g.players[u.o].strains.heir && u.v >= 8) enlist(g, u.o, 2 * Math.pow(2, Math.min(3, g.players[u.o].strains.heir) - 1), u.c, u.x, u.z)
            if (power === 'split' && u.v >= 8) C.primaries.forEach(function(c, i) { enlist(g, u.o, Math.max(2, u.v / 4), c, u.x + (i - 1) * 0.5, u.z) })
            if (killer && K[killer.c].power === 'charm') {
                var w = enlist(g, killer.o, u.v, u.c, u.x, u.z)
                w.n = Math.max(1, u.v * (C.charm + E.of(S[killer.o], killer, 'charm')))
                emit(g, 'charm', { o: killer.o, unit: w.id, x: u.x, z: u.z })
            }
        })
        g.units = g.units.filter(function(u) { return u.n > 0 })
    }

    function step(g, dt, emit) {
        S = [E.boost(g, 0), E.boost(g, 1)]
        g.units.slice().forEach(function(u) {
            if (u.frost > 0) { u.frost -= dt; return }
            u.cool -= dt
            if (u.n > 0) act(g, u, dt, emit)
        })
        spread(g)
        live(g, dt, emit)
        claim(g, emit)
        bury(g, emit)
    }

    window.petriBattle = { step: step, enlist: enlist, width: width, reach: reach, quick: quick }
})()
