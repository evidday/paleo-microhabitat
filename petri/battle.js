// Mushrooms and mold on the shared dish: they walk, eat and fight by themselves. One call is one step of time.
// Sides 0 and 1 are the players, side 2 is the mold. Mutates only g.units, g.tiles and the players' drops and counters.
// No chance in here: the same state always gives the same step.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, K = C.kinds, MOLD = 2, S = null   // S: the sums of mutations of all sides, new every step

    function far(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) }
    // A mushroom's number is its health; v is the size it had, so a wounded one still hits like a big one.
    function enlist(g, o, v, c, x, z) {
        var u = { id: ++g.nextId, o: o, v: v, n: v, c: c, x: x, z: z, cool: 0.25, frost: 0, think: 0, to: -1, by: 0, foe: 0, heard: 0, home: -1 }
        g.units.push(u)
        return u
    }
    // How quick a mushroom of this size is: 8 is the middle.
    function quick(v, power) { return v < C.nimble.from ? C.nimble.baby : Math.pow(2, (3 - Math.log2(v)) * power) }
    function width(v) { return 0.42 + Math.log2(v) * 0.07 }
    // How far a blow of u reaches: arms are measured from the belly, and big ones have big bellies.
    function reach(u, foe) { return K[u.c].reach + width(foe.v) + width(u.v) - 0.5 }
    function warm(g, u) { return u.o < 2 && R.lit(g.players[u.o].lamp, u) }
    function pause(g, u) { return C.blow / quick(u.v, C.nimble.blow) / S[u.o].blow / (warm(g, u) ? C.lamp.blow : 1) }
    // Every fusion makes a mushroom stronger than the two it was made of.
    function might(v) { return 1 + C.might * Math.max(0, Math.log2(v) - 2) }
    function power(u, foe) { return u.v * C.bite * might(u.v) * K[u.c].hit * S[u.o].hit * (foe.o === MOLD ? 1 + S[u.o].broom : 1) }
    function skin(u) { return might(u.v) * K[u.c].hp * S[u.o].hp }

    // The lamp calls: until a mushroom has come to the light it chases nobody, but whoever stands in its way gets a blow.
    function called(g, u) { var l = u.o < 2 && g.players[u.o].lamp; return l && u.heard !== l.id ? l : null }

    // Where to go when nobody is near. By itself a mushroom walks at the nearest rival and sees only the food under its nose;
    // to the food that lies aside it is led by the warmth. When the rivals are gone, everybody eats what is left.
    function plan(g, u) {
        var best = null, foes = 0, lamp = called(g, u), alone = !g.units.some(function(w) { return w.o !== u.o && w.o < 2 && w.n > 0 })
        var food = R.soil(g).filter(function(t) { return t.food > 0 && (lamp ? R.lit(lamp, t) : alone || u.o === MOLD || far(u, t) < C.food.smell) })
        function offer(cost, x, z, to) { if (!best || cost < best.cost) best = { cost: cost, x: x, z: z, to: to } }
        if (!lamp) g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0) { foes++; offer(far(u, w) + (w.o === MOLD ? 1 : 0), w.x, w.z, -1) } })
        // Equal choices are settled the same way for both sides of the table.
        if (!u.o) food.reverse()
        food.forEach(function(t) {
            // Friends spread out instead of walking in a pack.
            var busy = g.units.filter(function(w) { return w.o === u.o && w.id !== u.id && w.to === t.id }).length
            offer(far(u, t) + busy * 1.8 - (foes ? C.food.taste : 0), t.x, t.z, t.id)
        })
        if (u.o < 2) g.vials.forEach(function(v) { var t = g.tiles[v.tile]; if (!lamp || R.lit(lamp, t)) offer(far(u, t) * 0.7, t.x, t.z, -1) })
        if (lamp && !best) {
            // Nothing to eat in the light: it comes to the lamp and is free again.
            if (far(u, lamp) < C.lamp.near) { u.heard = lamp.id; u.gx = u.x; u.gz = u.z; u.to = -1; u.think = 0; return }
            best = { x: lamp.x, z: lamp.z, to: -1 }
        }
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

    function walk(g, u, x, z, dt) {
        var d = Math.hypot(x - u.x, z - u.z), step = K[u.c].speed * quick(u.v, C.nimble.walk) * S[u.o].speed * dt * (warm(g, u) ? C.lamp.speed : 1)
        if (d < 0.05) return
        u.x += (x - u.x) / d * Math.min(step, d)
        u.z += (z - u.z) / d * Math.min(step, d)
        R.inside(u)
    }

    // Everybody near feels the blast; a bomb that was shot down goes off at half strength.
    function blast(g, u, share, emit) {
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0 && far(u, w) < C.boom.radius) { w.n -= u.v * C.boom.hit * share / skin(w); w.by = u.id } })
        emit(g, 'boom', { o: u.o, x: u.x, z: u.z, v: u.v })
    }

    function act(g, u, dt, emit) {
        var k = K[u.c], foe = null, near = C.sight, lamp = called(g, u)
        g.units.forEach(function(w) { if (w.o !== u.o && w.n > 0) { var d = far(u, w); if (d < near) { near = d; foe = w } } })
        u.foe = foe ? foe.id : 0
        if (k.power === 'heal') {
            var hurt = null
            g.units.forEach(function(w) { if (w.o === u.o && w.id !== u.id && w.n > 0 && w.n < w.v * 0.95 && far(u, w) < k.reach + 0.4 && (!hurt || w.n / w.v < hurt.n / hurt.v)) hurt = w })
            if (hurt) {
                if (u.cool <= 0) { hurt.n = Math.min(hurt.v, hurt.n + u.v * C.heal); u.cool = pause(g, u); emit(g, 'heal', { a: u.id, b: hurt.id }) }
                return
            }
        }
        if (foe && near <= reach(u, foe)) {
            if (u.cool <= 0) {
                u.cool = pause(g, u)
                if (k.power === 'boom') { blast(g, u, 1, emit); u.n = 0; u.by = -1; return }
                strike(g, u, foe, emit)
            }
            return
        } else if (foe && !lamp) { walk(g, u, foe.x, foe.z, dt); return }
        u.think -= dt
        if (u.think <= 0 || u.gx === undefined || u.to >= 0 && g.tiles[u.to].food <= 0) plan(g, u)
        walk(g, u, u.gx, u.gz, dt)
    }
    function strike(g, u, foe, emit) {
        var harm = power(u, foe) / skin(foe), mine = S[u.o], his = S[foe.o]
        foe.n -= harm
        foe.by = u.id
        if (mine.leech) u.n = Math.min(u.v, u.n + harm * mine.leech)
        if (his.spike && K[u.c].reach < 1) { u.n -= harm * his.spike; if (u.n <= 0) u.by = foe.id }
        emit(g, 'blow', { a: u.id, b: foe.id, strong: harm > foe.v * C.strong })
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

    // Whoever stands on food eats it: a mushroom gets a drop for its dish, mold turns the hex into mold.
    function eat(g, dt, emit) {
        g.units.forEach(function(u) {
            if (u.n <= 0 || u.frost > 0) return
            var t = R.under(g, u.x, u.z)
            if (!t || !(t.food > 0)) return
            t.food -= dt / (u.o === MOLD ? C.mold.chew : C.food.chew)
            if (t.food > 0) return
            t.food = 0
            if (u.o === MOLD) { t.mold = 0.05; emit(g, 'rot', { tile: t.id }); return }
            var pl = g.players[u.o]
            pl.drops[t.c] = Math.min(C.drops.max, pl.drops[t.c] + 1)
            pl.eaten++
            emit(g, 'gain', { o: u.o, tile: t.id, c: t.c })
        })
    }

    function bury(g, emit) {
        var gone = g.units.filter(function(u) { return u.n <= 0 })
        if (!gone.length) return
        gone.forEach(function(u) {
            var killer = g.units.find(function(w) { return w.id === u.by }), power = K[u.c].power, t
            emit(g, 'fall', { unit: u.id, o: u.o, v: u.v, c: u.c, x: u.x, z: u.z })
            if (killer && killer.o < 2) g.players[killer.o].wins++
            // A beaten lump of mold gives its hex back, with fresh food on it.
            if (u.o === MOLD) { t = g.tiles[u.home]; if (t) { t.mold = 0; t.food = 1; t.life = C.food.life[1]; emit(g, 'food', { tile: t.id }) } return }
            if (power === 'boom' && u.by !== -1) blast(g, u, 0.5, emit)
            if (S[u.o].bang && power !== 'boom') blast(g, u, S[u.o].bang, emit)
            // An heir is a child; children leave nobody.
            var heirs = g.players[u.o].strains.heir
            if (heirs && u.v >= 8) enlist(g, u.o, Math.max(2, u.v / 4) * Math.min(2, heirs), u.c, u.x, u.z)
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
        S = [R.boost(g, 0), R.boost(g, 1), R.boost(g, MOLD)]
        g.units.slice().forEach(function(u) {
            if (u.frost > 0) { u.frost -= dt; return }
            u.cool -= dt
            if (u.n > 0) act(g, u, dt, emit)
        })
        spread(g)
        eat(g, dt, emit)
        bury(g, emit)
    }

    window.petriBattle = { step: step, enlist: enlist, width: width, reach: reach, quick: quick, MOLD: MOLD }
})()
