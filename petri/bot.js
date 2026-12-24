// The rival. Plays by the same three actions as the human and sees only what the human sees.
// main.js asks it for one action every `pace` seconds. `style` switches habits, so tests can measure whether decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, K = C.kinds

    // A stable little number for choices that must look random but do not touch the game's own chance.
    function hash(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x) }

    // One push ahead: what fuses now and what could fuse next.
    function push(cells, style) {
        var best = null
        function gain(s) { return s.merges.reduce(function(sum, m) { return sum + Math.sqrt(m.v) + (style.pure && m.mixed ? -3 : 0) }, 0) }
        D.DIRS.forEach(function(dir, i) {
            var s = D.slide(cells, dir)
            if (!s.changed) return
            var now = gain(s), v = now + 0.5 * Math.max.apply(null, D.DIRS.map(function(d) { return gain(D.slide(s.cells, d)) })) - i * 0.01
            if (!best || v > best.v) best = { v: v, dir: dir, fuse: s.merges.length }
        })
        return best
    }

    // The colour that beats what the rival has most of.
    function answer(g, p) {
        var sum = { 1: 0, 2: 0, 4: 0 }
        g.units.forEach(function(u) { if (u.o !== p && sum[u.c] !== undefined) sum[u.c] += u.n * 1.5 })
        g.players[1 - p].cells.forEach(function(m) { if (m && sum[m.c] !== undefined) sum[m.c] += m.v })
        sum[R.favourite(g.players[1 - p].heat)] += 6
        var top = C.primaries.reduce(function(a, b) { return sum[b] > sum[a] ? b : a })
        return C.primaries.find(function(c) { return K[c].beats === top })
    }

    function choose(g, p, level, style) {
        style = style || {}
        var L = C.levels[Math.max(0, Math.min(C.levels.length - 1, level || 0))], pl = g.players[p], home = g.tiles[g.bases[p]]
        var list = pl.cells.map(function(m, i) { return m && { cell: i, v: m.v, c: m.c } }).filter(Boolean).sort(function(a, b) { return b.v - a.v }), top = list[0]
        var move = push(pl.cells, style)
        function send(m) { return { type: 'P_SEND', o: p, cell: m.cell } }

        // Guests at the mother: the biggest ones go out first.
        var danger = 0, help = 0
        g.units.forEach(function(u) { if (Math.hypot(u.x - home.x, u.z - home.z) < 4.6) { if (u.o === p) help += u.n; else danger += u.n } })
        if (top && danger > help * 1.1 && !style.deaf) return send(top)

        // The thermostat: now and then, following the rival or a mood of the day.
        var spell = Math.floor(g.time / 9), wits = style.wits === undefined ? L.wits : style.wits
        var want = style.heat !== undefined ? style.heat : R.heatOf(hash(spell + g.mood, p + 3) < wits ? answer(g, p) : C.primaries[Math.floor(hash(Math.floor(g.time / 27) + g.mood, p + 9) * 3)])
        if (Math.abs(want - pl.heat) > 0.12) return { type: 'P_HEAT', o: p, heat: want }

        // No drops, no pushes; pushes that fuse nothing wait for better times.
        if (pl.food < 1) move = null
        if (move && move.fuse && !style.lazy) return { type: 'P_SLIDE', o: p, dir: move.dir }
        // Barter whatever is cheap to give away.
        var deal = style.poor ? null : g.market.find(function(m) { var cells = m && petriBreed.pay(pl.cells, m.price); return cells && cells.reduce(function(s, i) { return s + pl.cells[i].v }, 0) <= (m.strain ? 22 : m.give.v * 0.9) })
        if (deal && hash(Math.floor(g.time) + g.mood, p + 40) < 0.25 + wits * 0.6) return { type: 'P_BUY', o: p, id: deal.id }
        // Enough grown: attack. Sometimes it swarms, sometimes it saves up for giants.
        var big = style.big || C.appetite[Math.floor(hash(Math.floor(g.time / 30) + g.mood, p + 21) * C.appetite.length)]
        if (top && (top.v >= big || list.length >= L.full)) return send(top)
        if (move && list.length > 4 && pl.food > C.food.max * 0.4 && !style.lazy) return { type: 'P_SLIDE', o: p, dir: move.dir }
        return null
    }

    window.petriBot = { choose: choose, answer: answer }
})()
