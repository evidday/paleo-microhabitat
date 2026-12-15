// The rival. Plays by the same actions as the human and never reads the other sealed order.
// `style` switches single habits off, so tests can measure whether the decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules
    var W = { star: 3, store: 1.6, broth: 1.3, deny: 0.8, cost: 0.012, defend: 1.1, risk: 1.35, heat: 0.5, chill: 0.4, squads: 3 }

    // Every set of one, two or three dish mushrooms, one per distinct set of numbers.
    function sets(cells) {
        var at = [], out = [], seen = {}
        cells.forEach(function(c, i) { if (c) at.push(i) })
        function add(list) {
            var key = list.map(function(i) { return cells[i].v }).sort().join()
            if (!seen[key]) { seen[key] = true; out.push({ cells: list, items: list.map(function(i) { return cells[i] }) }) }
        }
        at.forEach(function(a, i) { add([a]); at.slice(i + 1).forEach(function(b, j) { add([a, b]); at.slice(i + j + 2).forEach(function(c) { add([a, b, c]) }) }) })
        return out
    }
    // A stable little number for choices that must look random but stay replayable.
    function hash(g, p, k) { var x = Math.sin((g.round * 31 + p * 17 + k * 7 + g.eventId) * 12.9898) * 43758.5453; return x - Math.floor(x) }

    // What a cell is worth to hold.
    function value(t) { return W[t.type] || 1 }

    // One push ahead: fuse as much as possible and look what it opens.
    function push(cells, style) {
        var best = null
        function gain(s) { return s.merges.reduce(function(sum, m) { return sum + m.v + 5 }, 0) }
        D.DIRS.forEach(function(dir) {
            var s = D.slide(cells, dir), v
            if (!s.changed && cells.some(Boolean)) return
            v = gain(s)
            if (style.lazy) v = -v
            else v += 0.6 * Math.max.apply(null, D.DIRS.map(function(d) { return gain(D.slide(s.cells, d)) }))
            if (!best || v > best.v) best = { v: v, dir: dir }
        })
        return best || { v: 0, dir: 'left' }
    }

    // Every worthwhile squad: where to go, with whom, and how much it is worth.
    function hikes(g, p, style) {
        var pl = g.players[p], options = sets(pl.cells), foe = 1 - p, out = []
        R.soil(g).forEach(function(t) {
            if (!R.open(g, p, t)) return
            var need = R.number(g, t), mine = t.owner === p, theirs = t.owner === foe, threat = R.near(t.id).some(function(n) { return g.tiles[n].owner === foe })
            options.forEach(function(o) {
                var sum = R.total(o.items), s, attack = !mine
                if (mine) {
                    if (style.calm === 2 || !threat || t.unit.items.length >= C.squad) return
                    s = W.defend * value(t) * Math.min(1, sum / Math.max(8, need)) * 0.6
                } else if (theirs) {
                    if (style.calm) return
                    s = sum >= need * W.risk ? value(t) * (1 + W.deny) : sum * C.edge > need ? value(t) * 0.5 : -1
                } else {
                    // Heat may be needed to take it; a cell the rival can reach as well may be contested.
                    if (sum * C.edge < need) return
                    s = value(t) * (R.open(g, foe, t) ? 0.75 : 1) * (sum >= need ? 1 : 0.7)
                }
                s -= (sum - (mine ? 0 : need)) * W.cost
                if (style.blind) s = 1
                if (style.wild) s = hash(g, p, t.id + o.cells[0] * 13)
                if (s > 0) out.push({ s: s, cells: o.cells, tile: t.id, attack: attack, short: !mine && !t.unit && sum < need })
            })
        })
        return out.sort(function(a, b) { return b.s - a.s })
    }

    // The plan: up to two squads that do not share mushrooms or cells, and a turn of the thermostat where it helps.
    function order(g, p, style) {
        var list = hikes(g, p, style), chosen = []
        list.forEach(function(h) {
            if (chosen.length >= W.squads || chosen.some(function(c) { return c.tile === h.tile || c.cells.some(function(x) { return h.cells.indexOf(x) >= 0 }) })) return
            chosen.push(h)
        })
        var attack = chosen.some(function(h) { return h.attack }), short = chosen.some(function(h) { return h.short }), r = hash(g, p, 77)
        // Heat helps every attack, the rival's too: warm up only for an attack that needs it, then cool down again.
        var threat = R.soil(g).some(function(t) { return t.owner === p && R.near(t.id).some(function(n) { return g.tiles[n].owner === 1 - p }) })
        var hot = !style.cool && (short || attack && r < W.heat), cold = !style.cool && !hot && !attack && threat && r < W.chill
        if (!hot) chosen = chosen.filter(function(h) { return !h.short })
        var steps = chosen.map(function(h) { return { cells: h.cells, tile: h.tile } })
        if (hot) {
            var strike = chosen.findIndex(function(h) { return h.attack })
            steps = [{ mark: 2 }, steps[strike]].concat(threat && !style.stay ? [{ mark: 0 }] : [], steps.filter(function(s, i) { return i !== strike }))
        } else if (cold) steps.unshift({ mark: 0 })
        return { type: 'P_ORDER', steps: steps.slice(0, C.steps) }
    }

    // Reagents: grow the biggest, fill a gap, keep a tonic for an attack.
    function use(g, p, style) {
        if (style.dry) return null
        var pl = g.players[p], free = pl.cells.filter(function(c) { return !c }).length, top = -1
        pl.cells.forEach(function(c, i) { if (c && (top < 0 || c.v > pl.cells[top].v)) top = i })
        for (var i = 0; i < pl.items.length; i++) {
            var n = pl.items[i]
            if (n === 'catalyst' && top >= 0 && pl.cells[top].v * 2 <= C.maxValue) return { type: 'P_USE', item: i, cell: top }
            if (n === 'pipette' && free) return { type: 'P_USE', item: i }
            if (n === 'tonic' && !pl.tonic && pl.moves === 0) return { type: 'P_USE', item: i }
            if (n === 'scalpel' && free && top >= 0 && pl.cells[top].v >= 16 && pl.moves === 0) return { type: 'P_USE', item: i, cell: top }
        }
        return null
    }

    function choose(g, style) {
        style = style || {}
        var p = g.active, pl = g.players[p]
        var item = use(g, p, style)
        if (item) return item
        if (pl.moves > 0) return { type: 'P_SLIDE', dir: push(pl.cells, style).dir }
        return order(g, p, style)
    }

    window.petriBot = { choose: choose, sets: sets, weights: W }
})()
