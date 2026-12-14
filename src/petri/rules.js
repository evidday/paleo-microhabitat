// The shared dish: 19 hexes, two of them hold the mothers. Pure queries, no state writes.
// A cell is empty, holds a meal with a number, or is moldy. Up to three mushrooms stand on a meal and their numbers add up.
;(function() {
    'use strict'
    var C = petriConfig, W = Math.sqrt(3) * C.hex, NEAR = []

    // Cells are listed so that cell i and cell 18 - i are mirror images.
    var CELLS = (function() {
        var out = []
        for (var r = -2; r <= 2; r++) for (var q = Math.max(-2, -2 - r); q <= Math.min(2, 2 - r); q++) out.push({ x: W * (q + r / 2), z: 1.5 * C.hex * r })
        return out
    })()
    CELLS.forEach(function(a, i) { NEAR.push(CELLS.map(function(b, j) { return j }).filter(function(j) { return j !== i && Math.hypot(a.x - CELLS[j].x, a.z - CELLS[j].z) < W * 1.1 })) })

    function near(id) { return NEAR[id] }
    function mirror(id) { return CELLS.length - 1 - id }
    function mother(g, p) { return g.tiles[g.bases[p]].unit }
    function soil(g) { return g.tiles.filter(function(t) { return t.kind === 'soil' }) }
    function moldy(g) { return g.tiles.filter(function(t) { return t.mold }).length }
    function land(g, p) { return soil(g).filter(function(t) { return t.owner === p }).length }
    function income(g, p) { return C.income + Math.floor(land(g, p) / C.landPerRoll) }
    function total(list) { return list.reduce(function(sum, c) { return sum + c.v }, 0) }
    function mask(list) { return list.reduce(function(m, c) { return m | c.c }, 0) }

    // Cells that a roll will clear: the smallest mushrooms, only as many as there is no room for.
    function leaving(cells) {
        var full = cells.map(function(c, i) { return i }).filter(function(i) { return cells[i] }), extra = Math.max(0, full.length + C.rollSize - cells.length)
        return full.sort(function(a, b) { return cells[a].v - cells[b].v || a - b }).slice(0, extra)
    }

    // A colony reaches only the cells that touch its mother or its land.
    function open(g, p, t) { return t.kind === 'soil' && (!!t.unit && t.unit.owner === p || near(t.id).some(function(n) { return g.tiles[n].owner === p })) }
    // The number written on the cell: how much has to be collected to eat, to clean or to throw out.
    function number(t) { return t.unit && !t.unit.core ? t.unit.mass : t.mold || (t.food ? t.food.need : 0) }

    // What happens if these dish mushrooms go to this cell: put, add, clean, attack or nothing.
    function deed(g, p, list, t) {
        if (!list.length || list.length > C.squad || !open(g, p, t)) return null
        var sum = total(list), own = t.unit && t.unit.owner === p
        if (t.unit && !own) return sum > t.unit.mass ? 'attack' : null
        if (t.mold) return sum >= t.mold ? 'clean' : null
        if (!t.food) return null
        var count = list.length + (own ? t.unit.items.length : 0)
        // Three mushrooms that are still not enough would be stuck there for ever.
        if (count > C.squad || count === C.squad && sum + (own ? t.unit.mass : 0) < t.food.need) return null
        return own ? 'add' : 'put'
    }
    // What the cell pays when its mushrooms are still there next turn. Null if they are too few.
    function portion(g, food) { return Math.max(1, food.count + C.yield[g.heat]) }
    function meal(g, food, sum, colours) {
        if (!food || sum < food.need) return null
        var exact = sum === food.need
        return { kind: food.kind, exact: exact, salad: C.classes.every(function(c) { return colours & c }), amount: portion(g, food) * (exact ? C.exact : 1) }
    }

    // Mold sleeps in the cold and runs in the heat, so only a part of its plans comes true.
    function creeping(g) { return g.creep.slice(0, Math.ceil(moldy(g) / C.creep) * C.pace[g.heat]) }
    // Where mold could go after this round at full heat: to nutrients first, then to somebody's land, then anywhere.
    function creep(g, pick) {
        var from = g.tiles.filter(function(t) { return t.mold }), count = Math.ceil(from.length / C.creep) * C.pace[2], taken = {}, out = []
        while (out.length < count) {
            var ways = []
            from.forEach(function(t) { near(t.id).forEach(function(n) { var to = g.tiles[n]; if (to.kind === 'soil' && !to.unit && !to.mold && !taken[n]) ways.push({ from: t.id, to: n, taste: to.food ? 2 : to.owner >= 0 ? 1 : 0 }) }) })
            var best = Math.max.apply(null, ways.map(function(w) { return w.taste }))
            ways = ways.filter(function(w) { return w.taste === best })
            if (!ways.length) break
            var w = ways[pick(ways.length)]
            taken[w.to] = true
            out.push({ from: w.from, to: w.to })
        }
        return out
    }

    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }

    window.petriRules = {
        CELLS: CELLS, near: near, mirror: mirror, mother: mother, soil: soil, moldy: moldy, land: land, income: income, total: total, mask: mask, leaving: leaving,
        open: open, number: number, deed: deed, meal: meal, portion: portion, creep: creep, creeping: creeping, plural: plural
    }
})()
