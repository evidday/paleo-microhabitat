// The rival. Plays by the same actions as the human and sees only what the human sees.
// main.js asks it for one action every `pace` seconds. `style` switches habits, so tests can measure whether decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // A stable little number for choices that must look random but do not touch the game's own chance.
    function hash(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x) }

    // How good a dish is, in drops. Grown tricks count more, helpers are worth as much as the big ones they help, crowds cost places.
    function value(cells, round, style) {
        var list = cells.filter(Boolean), big = list.reduce(function(s, m) { return Math.max(s, m.v) }, 2), helpers = 0, sum = 0, pairs = {}
        list.forEach(function(m) {
            var k = C.kinds[m.c], on = R.star(m)
            if (k.power === 'heal' || k.power === 'sleep') { helpers++; sum += m.v + (helpers < 4 ? Math.min(big, 48) * 0.22 + 1.5 : 0); return }
            var grown = { boom: 1.35, guard: 1.3, sweep: 1.45, fan: 1.3, wake: 2.4 }[k.power]
            // A sleepyhead is a promise: the nearer to the goal and the earlier in the match, the better.
            if (k.power === 'wake' && !on) { sum += m.v * Math.max(0, (m.v >= 8 ? 1.05 : 0.8) - round * 0.08); return }
            sum += m.v * (1 + Math.log2(m.v) * 0.05) * (on ? grown : 1)
        })
        if (style.dull) sum = list.reduce(function(s, m) { return s + m.v }, 0)
        // Equal ones wait for each other.
        list.forEach(function(m) { var key = m.c + ':' + m.v; pairs[key] = (pairs[key] || 0) + 1 })
        Object.keys(pairs).forEach(function(key) { if (pairs[key] > 1) sum += 0.4 })
        var extra = D.heat(cells), price = round >= C.rounds - 2 ? 0.25 : 1
        return sum - (style.hoard ? 0 : (extra * 2.2 + extra * extra * 0.9) * price * (1 + round * 0.35))
    }
    function put(cells, one, at) { var c = cells.slice(); c[at] = one; return c }

    // The dish after all equal ones have fused, as it will stand after the next step.
    function folded(cells, style) {
        var c = cells.slice(), i, t
        if (style.lazy) return c
        for (i = 0; i < c.length; i++) while (c[i] && (t = D.twin(c, i)) >= 0) { c[t] = null; c[i] = { id: 0, v: c[i].v * 2, c: c[i].c } }
        return c
    }

    // The shop: what makes the dish better for its drops. Nothing good and enough drops: five new ones.
    function shop(g, p, style) {
        var pl = g.players[p], now = value(folded(pl.cells, style), g.round, style), top = 0.15, found = null
        pl.shelf.forEach(function(one, i) {
            if (R.no(pl, one)) return
            var seat = D.seat(pl.cells, pl.rot, one), c = seat < 0 ? null : put(pl.cells, { id: -1 - i, v: one.v, c: one.c }, seat), gain = c ? value(folded(c, style), g.round, style) - now - one.v + (style.love === one.c ? 6 : 0) + 0.35 : 0.2
            gain /= Math.sqrt(one.v)
            if (gain > top) { top = gain; found = { type: 'P_BUY', o: p, i: i } }
        })
        if (found) return found
        return !style.stiff && pl.drops >= C.shake + 2 + g.round * 1.5 ? { type: 'P_SHAKE', o: p } : { type: 'P_DISH', o: p }
    }
    // The dish: fuse whoever is worth more together, send back whoever only makes it hot.
    function dish(g, p, style) {
        var pl = g.players[p], now = value(pl.cells, g.round, style), top = 0.15, found = { type: 'P_READY', o: p }
        function offer(gain, action) { if (gain > top) { top = gain; found = action } }
        pl.cells.forEach(function(m, i) {
            if (!m) return
            var t = D.twin(pl.cells, i)
            if (t > i && !style.lazy) offer(value(put(put(pl.cells, null, t), { id: 0, v: m.v * 2, c: m.c }, i), g.round, style) - now + (style.eager ? 99 : 0), { type: 'P_FUSE', o: p, a: t, b: i })
            if (!style.keeps) offer(value(put(pl.cells, null, i), g.round, style) - now + m.v * (g.round < C.rounds - 1 ? 0.8 : 0) - 0.6, { type: 'P_SELL', o: p, a: i })
        })
        return found
    }

    // Which pool: the strong go for the richest, the weak take what nobody fights for.
    function aim(g, p, style, luck) {
        var own = p ? 3 : 0, rich = g.pools[1].food >= g.pools[2].food ? 1 : 2, other = 3 - rich, k = R.force(g, p) / Math.max(1, R.force(g, 1 - p))
        if (style.aim === 'near') return own
        if (style.aim === 'rich') return rich
        if (style.aim === 'other') return other
        if (style.aim === 'far') return 3 - own
        if (style.aim === 'any') return Math.floor(luck * 4)
        // Never always the same, or it would be easy to guess.
        if (k > 1.12) return luck < 0.5 ? rich : luck < 0.75 ? other : 3 - own
        if (k < 0.88) return luck < 0.45 ? other : luck < 0.8 ? own : rich
        return luck < 0.35 ? rich : luck < 0.7 ? other : luck < 0.85 ? own : 3 - own
    }

    function choose(g, p, level, style) {
        style = style || {}
        var L = C.levels[Math.max(0, Math.min(C.levels.length - 1, level || 0))], pl = g.players[p], wits = style.wits === undefined ? L.wits : style.wits, luck = hash(g.nextId + g.mood + pl.drops, p + g.round * 7), sharp = !style.blind && luck < 0.3 + wits * 0.7
        if (R.aims(g, p)) { luck = hash(g.mood + g.round * 3.7, p * 5.1 + g.nextId); return { type: 'P_AIM', o: p, i: aim(g, p, luck * 7 % 1 < 0.35 + wits * 0.65 ? style : { aim: style.aim || 'any' }, luck) } }
        if (R.at(g, p, 'gift')) return { type: 'P_GIFT', o: p, i: Math.floor(luck * 997) % pl.gifts.length }
        if (R.at(g, p, 'pick')) {
            if (sharp) return shop(g, p, style)
            // A beginner pokes whatever it can afford.
            var open = pl.shelf.map(function(one, i) { return i }).filter(function(i) { return !R.no(pl, pl.shelf[i]) })
            return open.length && D.count(pl.cells) < D.ALL - 3 ? { type: 'P_BUY', o: p, i: open[Math.floor(luck * 997) % open.length] } : { type: 'P_DISH', o: p }
        }
        if (R.at(g, p, 'dish')) {
            if (sharp) return dish(g, p, style)
            var pair = pl.cells.findIndex(function(m, i) { return m && D.twin(pl.cells, i) >= 0 })
            return pair >= 0 && luck * 7 % 1 < 0.85 ? { type: 'P_FUSE', o: p, b: pair } : { type: 'P_READY', o: p }
        }
        return null
    }

    window.petriBot = { choose: choose, value: value }
})()
