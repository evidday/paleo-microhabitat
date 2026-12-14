// The shared dish: 13 hexes, two of them hold the mothers. Pure queries, no state writes.
// Every other cell has one number: nutrients, a colony or mold. Collect enough and the cell is yours.
;(function() {
    'use strict'
    var C = petriConfig, W = Math.sqrt(3) * C.hex, NEAR = []

    // Cells are listed so that cell i and the same cell from the end are mirror images.
    var CELLS = (function() {
        var out = []
        C.rows.forEach(function(n, r) { for (var i = 0; i < n; i++) out.push({ x: W * (i - (n - 1) / 2), z: 1.5 * C.hex * (r - (C.rows.length - 1) / 2) }) })
        return out
    })()
    CELLS.forEach(function(a, i) { NEAR.push(CELLS.map(function(b, j) { return j }).filter(function(j) { return j !== i && Math.hypot(a.x - CELLS[j].x, a.z - CELLS[j].z) < W * 1.1 })) })

    function near(id) { return NEAR[id] }
    function mirror(id) { return CELLS.length - 1 - id }
    function soil(g) { return g.tiles.filter(function(t) { return t.kind === 'soil' }) }
    function land(g, p) { return soil(g).filter(function(t) { return t.owner === p }).length }
    function moldy(g) { return soil(g).filter(function(t) { return t.mold }).length }

    // A mushroom whose colour is the temperature of the shared dish counts twice.
    function worth(c, heat) { return c.v * (c.c === C.strains[heat] ? C.double : 1) }
    function total(list, heat) { return list.reduce(function(sum, c) { return sum + worth(c, heat) }, 0) }
    // The number written on a cell. Colonies grow and shrink with the thermostat; nutrients and mold do not.
    function number(g, t, heat) { return t.unit && !t.unit.core ? total(t.unit.items, heat === undefined ? g.heat : heat) : t.mold || (t.food ? t.food.need : 0) }

    // A player reaches the cells that touch the mother or the land, and the land itself.
    function open(g, p, t) { return t.kind === 'soil' && (t.owner === p || near(t.id).some(function(n) { return g.tiles[n].owner === p })) }

    // What happens if these dish mushrooms go to this cell: eat, clean, attack, add or nothing.
    function deed(g, p, list, t) {
        if (!list.length || list.length > C.squad || !open(g, p, t)) return null
        if (t.owner === p) return t.unit.items.length + list.length <= C.squad ? 'add' : null
        var sum = total(list, g.heat), need = number(g, t)
        if (t.unit) return sum > need ? 'attack' : null
        return sum < need ? null : t.mold ? 'clean' : 'eat'
    }
    // An exact sum on nutrients or on mold costs no move.
    function exact(g, list, t) { return !t.unit && total(list, g.heat) === number(g, t) }

    // Cells that mold takes at the end of this turn: always the neighbour with the smallest number. When there is no mold, the biggest puddle goes bad.
    function creep(g, heat) {
        var mark = heat === undefined ? g.heat : heat, ill = g.tiles.map(function(t) { return !!t.mold }), out = []
        for (var i = 0; i < (g.round < C.moldFrom ? 0 : C.pace[mark]); i++) {
            var best = null
            if (ill.some(Boolean)) soil(g).forEach(function(t) {
                if (ill[t.id]) return
                var from = near(t.id).find(function(n) { return ill[n] }), n = number(g, t, mark)
                if (from !== undefined && (!best || n < best.n)) best = { from: from, to: t.id, n: n }
            })
            else soil(g).forEach(function(t) { if (t.food && (!best || t.food.need > best.n)) best = { from: t.id, to: t.id, n: t.food.need } })
            if (!best) break
            ill[best.to] = true
            out.push(best)
        }
        return out
    }

    // Mushrooms that will go bad if the turn ends now: the biggest ones of a crowded hot dish.
    function spoiling(pl) {
        var at = []
        pl.cells.forEach(function(c, i) { if (c) at.push(i) })
        if (pl.heat < 2 || at.length <= C.crowd) return []
        return at.sort(function(a, b) { return pl.cells[b].v - pl.cells[a].v || a - b }).slice(0, C.spoil)
    }
    // Where the shared temperature goes: -1, 0 or 1. Two dishes of the same kind win, otherwise it returns to the middle.
    function pull(g, p, mark) {
        var sum = g.players.reduce(function(n, pl, i) { return n + (i === p ? mark : pl.heat) }, 0), aim = sum < 2 ? 0 : sum > 2 ? 2 : 1
        return Math.sign(aim - g.heat)
    }

    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }

    window.petriRules = {
        CELLS: CELLS, near: near, mirror: mirror, soil: soil, land: land, moldy: moldy, worth: worth, total: total, number: number,
        open: open, deed: deed, exact: exact, creep: creep, spoiling: spoiling, pull: pull, plural: plural
    }
})()
