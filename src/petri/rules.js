// The shared dish: 13 hexes, two of them hold the mothers. Pure queries, no state writes.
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
    function total(list) { return list.reduce(function(sum, c) { return sum + c.v }, 0) }
    // The number written on a cell: its garrison, its wild guard or its mold.
    function number(g, t) { return t.unit && !t.unit.core ? total(t.unit.items) : t.mold || (t.food ? t.food.need : 0) }

    // A player may send a squad to an own cell or to any cell next to the own land.
    function open(g, p, t) { return t.kind === 'soil' && (t.owner === p || near(t.id).some(function(n) { return g.tiles[n].owner === p })) }

    // What a squad does on a cell if nobody else comes: take, clean, attack, reinforce or nothing.
    function deed(g, p, list, t) {
        if (!list.length || list.length > C.squad || !open(g, p, t)) return null
        if (t.owner === p) return 'add'
        var sum = total(list), need = number(g, t)
        if (t.unit) return 'attack'
        return sum < need ? null : t.mold ? 'clean' : 'take'
    }

    // Strength in a fight: the sum; heat helps who attacks, cold helps who holds; a tonic helps anyone.
    function power(list, role, heat, tonic) {
        return total(list) * (role === 'attack' && heat === 2 || role === 'hold' && heat === 0 ? C.edge : 1) * (tonic ? C.tonic : 1)
    }
    // Mold moves at the end of a round when the temperature lets it.
    function moldTurn(g) { var every = C.moldPace[g.heat]; return every > 0 && g.round % every === 0 }

    // Where mold goes: next to itself, the leader's weakest cell first, then the weakest free one.
    function creep(g) {
        var lead = land(g, 0) === land(g, 1) ? -1 : land(g, 0) > land(g, 1) ? 0 : 1, best = null
        soil(g).forEach(function(t) {
            if (t.mold || !near(t.id).some(function(n) { return g.tiles[n].mold })) return
            var score = (t.owner === lead ? -1000 : t.owner >= 0 ? 500 : 0) + number(g, t) + (g.round % 2 ? t.id : -t.id) * 0.001
            if (!best || score < best.score) best = { to: t.id, score: score }
        })
        return best && moldTurn(g) ? [best.to] : []
    }

    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }

    window.petriRules = {
        CELLS: CELLS, near: near, mirror: mirror, soil: soil, land: land, moldy: moldy, total: total, number: number,
        open: open, deed: deed, power: power, moldTurn: moldTurn, creep: creep, plural: plural
    }
})()
