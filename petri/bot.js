// The rival. Plays by the same actions as the human and sees only what the human sees.
// main.js asks it for one action every `pace` seconds. `style` switches habits, so tests can measure whether decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules

    // A stable little number for choices that must look random but do not touch the game's own chance.
    function hash(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x) }

    // What an offer is worth to this dish.
    function worth(g, p, one, style) {
        var pl = g.players[p], cost = R.price(one).length, r = R.outcome(pl, one)
        if (one.strain) return style.plain ? -1 : (one.strain === 'dew' ? 12 - g.round * 3 : 5 + g.round * 1.5) - cost
        var power = one.v / (C.startWith + g.round * 2) * 3, chain = r.path.length ? 2 + r.path.length * 1.5 + Math.log2(r.v) * 0.4 : 0
        // Every fusion also frees a place for others.
        if (style.lazy) chain = -chain
        return power + chain - cost - (r.kicked ? r.kicked.v / (C.startWith + g.round * 2) * 2 : 0) + (style.love && one.c === style.love ? 4 : 0)
    }

    // The warm place: where my mushrooms already fight, or food that lies together, not too far and not in the arms of a stronger crowd.
    function shine(g, p, style) {
        var mine = g.units.filter(function(u) { return u.o === p }), foes = g.units.filter(function(u) { return u.o !== p }), best = null
        if (!mine.length) return null
        var cx = mine.reduce(function(s, u) { return s + u.x }, 0) / mine.length, cz = mine.reduce(function(s, u) { return s + u.z }, 0) / mine.length
        function sum(list, x, z, r) { return list.reduce(function(s, u) { return s + (Math.hypot(u.x - x, u.z - z) < r ? u.n : 0) }, 0) }
        function offer(v, x, z) { if (!best || v > best.v) best = { v: v, x: x, z: z } }
        var all = sum(mine, 0, 0, 99), food = R.soil(g).filter(function(t) { return t.food > 0 }), rivals = foes.some(function(u) { return u.o < 2 })
        food.forEach(function(t) {
            var near = food.filter(function(w) { return Math.hypot(w.x - t.x, w.z - t.z) < C.lamp.radius }), need = near.reduce(function(s, w) { return s + (g.players[p].drops[w.c] < 2 ? 1.4 : 1) }, 0)
            offer(need * (rivals ? 1 : 2) - Math.hypot(t.x - cx, t.z - cz) * 0.35 - Math.max(0, sum(foes, t.x, t.z, 4) / all - 0.8) * 4, t.x, t.z)
        })
        // Warm mushrooms strike faster, so a fight is the best place for the lamp.
        if (!style.greedy) mine.forEach(function(u) {
            var f = u.foe && foes.find(function(w) { return w.id === u.foe && w.o < 2 })
            if (f) offer(4 + sum(mine.filter(function(w) { return w.foe }), u.x, u.z, C.lamp.radius * 0.8) / all * 6, u.x, u.z)
        })
        return best
    }

    // Where the crowd of rivals is the thickest, or null.
    function crowd(g, p) {
        var spot = null
        g.units.forEach(function(u) {
            if (u.o === p || u.o > 1) return
            var sum = g.units.reduce(function(s, w) { return s + (w.o === u.o && Math.hypot(w.x - u.x, w.z - u.z) < C.ice.radius ? w.n : 0) }, 0)
            if (!spot || sum > spot.sum) spot = { sum: sum, x: u.x, z: u.z }
        })
        return spot
    }

    function choose(g, p, level, style) {
        style = style || {}
        var L = C.levels[Math.max(0, Math.min(C.levels.length - 1, level || 0))], pl = g.players[p], turn = R.turn(g, p), wits = style.wits === undefined ? L.wits : style.wits, luck = hash(g.nextId + g.mood, p + g.round * 7)
        var sharp = luck < 0.35 + wits * 0.65

        if (g.stage === 'fight') {
            // The ice goes where the crowd of enemies is the thickest.
            if (pl.ice > 0 && !g.over && g.left < C.fight.time - 4 - luck * 3 && !style.clumsy) {
                var spot = crowd(g, p)
                if (spot) return { type: 'P_THROW', o: p, x: spot.x, z: spot.z }
            }
            if (style.dark) return null
            // It looks around every few seconds and moves the lamp when there is a better place.
            var slot = Math.floor((C.fight.time - g.left) / 2), old = pl.lamp
            if (!sharp && hash(slot + g.mood, p) < 0.5) return null
            var at = style.wild ? { x: (hash(slot, g.mood) - 0.5) * 14, z: (hash(g.mood, slot) - 0.5) * 14 } : shine(g, p, style)
            return at && (!old || Math.hypot(old.x - at.x, old.z - at.z) > 1.5) ? { type: 'P_LAMP', o: p, x: at.x, z: at.z } : null
        }
        if (turn === 'pick') {
            var open = pl.offer.list.map(function(one, i) { return { i: i, one: one } }).filter(function(x) { return R.can(pl, x.one) }), best = null
            if (!sharp || style.blind) return { type: 'P_PICK', o: p, i: open[Math.floor(luck * 997) % open.length].i }
            open.forEach(function(x) { var v = worth(g, p, x.one, style); if (!best || v > best.v) best = { v: v, i: x.i } })
            return best.v < -1.5 ? { type: 'P_READY', o: p } : { type: 'P_PICK', o: p, i: best.i }
        }
        return turn === 'ready' ? { type: 'P_READY', o: p } : null
    }

    window.petriBot = { choose: choose, crowd: crowd }
})()
