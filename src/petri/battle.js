// Mushrooms on the shared dish: they walk, take hexes and fight by themselves. One call is one step of time.
// Mutates only g.units, g.tiles[].owner and the mothers' health. No chance in here: the same state always gives the same step.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, K = C.kinds

    function far(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) }
    // A mushroom's number is its health; v is the size it had, so a wounded one still hits like a big one.
    function enlist(g, o, v, c, x, z) {
        var u = { id: ++g.nextId, o: o, v: v, n: v, c: c, x: x, z: z, cool: 0.25, frost: 0, think: 0, to: -1, by: 0, foe: 0 }
        g.units.push(u)
        return u
    }
    // How quick a mushroom of this size is: 8 is the middle.
    function quick(v, power) { return v < C.nimble.from ? C.nimble.baby : Math.pow(2, (3 - Math.log2(v)) * power) }
    function width(v) { return 0.3 + Math.log2(v) * 0.055 }

    // Where to go when nobody is around: a vial, the nearest hex that is not mine, the rival's mother.
    function plan(g, u) {
        var best = null, open = 0
        function offer(cost, x, z, to) { if (!best || cost < best.cost) best = { cost: cost, x: x, z: z, to: to } }
        var soil = R.soil(g)
        // Equal choices are settled the same way for both sides of the table.
        if (!u.o) soil.reverse()
        soil.forEach(function(t) {
            if (t.owner === u.o) return
            open++
            // Friends spread out instead of walking in a pack.
            var busy = g.units.filter(function(w) { return w.o === u.o && w.id !== u.id && w.to === t.id }).length
            offer(far(u, t) + busy * 1.6, t.x, t.z, t.id)
        })
        g.vials.forEach(function(v) { var t = g.tiles[v.tile]; offer(far(u, t) * 0.55, t.x, t.z, -1) })
        var m = g.tiles[g.bases[1 - u.o]]
        offer(far(u, m) + (open ? C.greed : 0), m.x, m.z, -1)
        // A healer walks behind the nearest friend.
        if (K[u.c].power === 'heal') {
            var friend = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && K[w.c].power !== 'heal' && (!friend || far(u, w) < far(u, friend))) friend = w })
            if (friend) best = { x: friend.x, z: friend.z + (u.o ? -0.9 : 0.9), to: -1 }
        }
        u.gx = best.x; u.gz = best.z; u.to = best.to
        u.think = 0.35
    }

    function walk(u, x, z, dt) {
        var d = Math.hypot(x - u.x, z - u.z), step = K[u.c].speed * quick(u.v, C.nimble.walk) * dt
        if (d < 0.05) return
        u.x += (x - u.x) / d * Math.min(step, d)
        u.z += (z - u.z) / d * Math.min(step, d)
        u.x = Math.max(-R.HALF[0], Math.min(R.HALF[0], u.x))
        u.z = Math.max(-R.HALF[1], Math.min(R.HALF[1], u.z))
    }

    // Everybody near feels the blast; a bomb that was shot down goes off at half strength.
    function blast(g, u, share, emit) {
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0 && far(u, w) < C.boom.radius) { w.n -= u.v * C.boom.hit * share / K[w.c].hp; w.by = u.id } })
        var m = g.tiles[g.bases[1 - u.o]]
        if (far(u, m) < C.boom.radius) g.players[1 - u.o].hp -= u.v * 0.7 * share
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
                if (u.cool <= 0) { hurt.n = Math.min(hurt.v, hurt.n + u.v * C.heal); u.cool = C.blow / quick(u.v, C.nimble.blow); emit(g, 'heal', { a: u.id, b: hurt.id }) }
                return
            }
        }
        if (foe && near <= k.reach + width(foe.v)) {
            if (u.cool > 0) return
            u.cool = C.blow / quick(u.v, C.nimble.blow)
            if (k.power === 'boom') { blast(g, u, 1, emit); u.n = 0; u.by = -1; return }
            foe.n -= u.v * C.bite * k.hit * R.strength(u.c, foe.c) / K[foe.c].hp
            foe.by = u.id
            emit(g, 'blow', { a: u.id, b: foe.id, strong: R.strength(u.c, foe.c) > 1 })
            return
        }
        if (foe) { walk(u, foe.x, foe.z, dt); return }
        var m = g.tiles[g.bases[1 - u.o]]
        if (far(u, m) <= k.reach + 0.75) {
            if (u.cool > 0) return
            u.cool = C.blow / quick(u.v, C.nimble.blow)
            if (k.power === 'boom') { blast(g, u, 1, emit); u.n = 0; u.by = -1; return }
            g.players[1 - u.o].hp -= u.v * C.bite * k.hit
            emit(g, 'blow', { a: u.id, b: -1 - (1 - u.o) })
            return
        }
        u.think -= dt
        if (u.think <= 0 || u.gx === undefined) plan(g, u)
        walk(u, u.gx, u.gz, dt)
    }

    // A mother spits at the nearest guest.
    function guard(g, p, dt, emit) {
        var pl = g.players[p], m = g.tiles[g.bases[p]], foe = null, near = C.mother.reach
        pl.cool -= dt
        g.units.forEach(function(w) { if (w.o !== p && w.n > 0) { var d = far(m, w); if (d < near) { near = d; foe = w } } })
        if (!foe || pl.cool > 0) return
        pl.cool = C.blow
        foe.n -= C.mother.hit / K[foe.c].hp
        foe.by = 0
        emit(g, 'blow', { a: -1 - p, b: foe.id })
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
            if (!t || t.kind !== 'soil' || t.owner === u.o) return
            if (g.units.some(function(w) { return w.o !== u.o && w.n > 0 && far(w, t) < 1.3 })) return
            t.owner = u.o
            emit(g, 'take', { o: u.o, tile: t.id })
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
            if (power === 'split' && u.v >= 8) C.primaries.forEach(function(c, i) { enlist(g, u.o, Math.max(2, u.v / 4), c, u.x + (i - 1) * 0.5, u.z) })
            if (killer && K[killer.c].power === 'charm') {
                var w = enlist(g, killer.o, u.v, u.c, u.x, u.z)
                w.n = Math.max(1, u.v * C.charm)
                emit(g, 'charm', { o: killer.o, unit: w.id, x: u.x, z: u.z })
            }
        })
        g.units = g.units.filter(function(u) { return u.n > 0 })
    }

    function step(g, dt, emit) {
        g.units.slice().forEach(function(u) {
            if (u.frost > 0) { u.frost -= dt; return }
            u.cool -= dt
            if (u.n > 0) act(g, u, dt, emit)
        })
        guard(g, 0, dt, emit)
        guard(g, 1, dt, emit)
        spread(g)
        claim(g, emit)
        bury(g, emit)
    }

    window.petriBattle = { step: step, enlist: enlist, width: width, quick: quick }
})()
