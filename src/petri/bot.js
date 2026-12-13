// The rival. Plays by the same actions as the human and sees only public state.
// `style` switches single habits off, so tests can measure whether the decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules

    // What one payment of this place is worth. Bites matter more as the end comes closer.
    function worth(g, p, t) {
        if (t.kind === 'beads') return 7 - Math.min(4, g.round * 0.3)
        if (t.kind === 'gift') return 7 - Math.min(4, g.round * 0.25)
        return 5 + (C.hearts - Math.min(R.mother(g, 0).mass, R.mother(g, 1).mass)) * 0.35
    }
    // Could the rival throw this mushroom out with what lies in the rival dish now, or after one merge?
    function risk(g, p, unit) {
        var cells = g.players[1 - p].cells.filter(Boolean)
        if (cells.some(function(c) { return R.beats(c, unit) })) return 0.75
        return cells.some(function(c, i) { return cells.some(function(o, j) { return j !== i && D.canMerge(c, o) && R.beats({ v: c.v * 2, c: c.c | o.c }, unit) }) }) ? 0.4 : 0.15
    }

    function choosePlant(g, p, style) {
        var cells = g.players[p].cells, best = null
        cells.forEach(function(c, i) {
            if (!c) return
            R.places(g).forEach(function(t) {
                if (style.only !== undefined && style.only !== t.id) return
                var what = R.deed(p, c, t)
                if (!what) return
                if (style.blind && what === 'attack' && c.v < t.unit.mass * 2) return
                var unit = what === 'merge' ? { mass: c.v * 2, mask: c.c | t.unit.mask } : { mass: c.v, mask: c.c }, keep = 1 - risk(g, p, unit), price = c.v * 0.14, s
                if (what === 'put') s = worth(g, p, t) * keep * 1.6 - price
                // Throwing the rival out also cancels the rival's next payment.
                else if (what === 'attack') s = worth(g, p, t) * (1 + keep * 1.4) - price
                else { s = worth(g, p, t) * (keep - 1 + risk(g, p, t.unit)) * 1.6 - (what === 'merge' ? price * 0.5 : price * 0.6); if (s <= 0.8) return }
                if (style.greedy) s = 1 + (g.round * 7 + t.id * 5) % 3
                if (s > 0 && (!best || s > best.s)) best = { s: s, cell: i, tile: t.id }
            })
        })
        return best && { type: 'P_PLANT', cell: best.cell, tile: best.tile }
    }

    function choose(g, style) {
        style = style || {}
        var p = g.active, pl = g.players[p], free = pl.cells.filter(function(c) { return !c }).length
        var way = style.lazy ? null : D.path(pl.cells, 3)
        if (way) return { type: 'P_SLIDE', dir: way[0] }
        // Expensive rolls wait: cheap ones come back next turn.
        var price = R.price(g, p), limit = style.limit || (g.round < 2 || pl.beads > 8 ? 2 : 1), can = pl.beads >= price && price <= limit
        if (can && free >= C.rollSize) return { type: 'P_ROLL' }
        var plant = pl.sent < C.plants && choosePlant(g, p, style)
        if (plant) return plant
        var gone = R.leaving(pl.cells), spare = gone.every(function(i) { return pl.cells[i].v < 16 })
        if (can && spare) return { type: 'P_ROLL' }
        return { type: 'P_END' }
    }

    window.petriBot = { choose: choose }
})()
