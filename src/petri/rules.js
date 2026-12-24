// The table, the thermostat and whose turn it is. Pure queries, no state writes.
// Coordinates belong to the first player: the own side has positive z.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, W = Math.sqrt(3) * C.hex

    // Hexes are listed so that hex i and the same one from the end are mirror images.
    var CELLS = (function() {
        var out = []
        C.rows.forEach(function(n, r) { for (var i = 0; i < n; i++) out.push({ x: W * (i - (n - 1) / 2), z: 1.5 * C.hex * (r - (C.rows.length - 1) / 2) }) })
        return out
    })()

    function mirror(id) { return CELLS.length - 1 - id }
    function soil(g) { return g.tiles.filter(function(t) { return t.kind === 'soil' }) }
    function land(g, p) { return soil(g).filter(function(t) { return t.owner === p }).length }
    function rotten(g) { return soil(g).filter(function(t) { return t.mold > 0 }).length }
    function beside(a, b) { return a !== b && Math.hypot(a.x - b.x, a.z - b.z) < W * 1.1 }
    // The hex under a point, or null between the hexes.
    function under(g, x, z) {
        var best = null, bd = W * W * 0.27
        g.tiles.forEach(function(t) { var d = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z); if (d < bd) { bd = d; best = t } })
        return best
    }
    // Where a mushroom from a cell of the dish stands when the fight begins.
    function post(p, cell) {
        var F = C.front, x = (cell % C.dishSize - (C.dishSize - 1) / 2) * F.gap, z = F.first + Math.floor(cell / C.dishSize) * F.step
        return p ? { x: -x, z: -z } : { x: x, z: z }
    }
    // The glass wall is round.
    function inside(u) { var d = Math.hypot(u.x, u.z); if (d > C.round) { u.x *= C.round / d; u.z *= C.round / d } }

    // The thermostat has three marks.
    function climate(heat) { return C.climate[Math.max(0, Math.min(2, Math.round(heat * 2)))] }
    function strength(a, b) { return C.kinds[a].beats === b ? C.counter : 1 }
    function moves(cells) { return D.DIRS.some(function(dir) { return D.slide(cells, dir).changed }) }

    // What a player is expected to do now: 'gift', 'pick', 'slide', 'ready' or 'wait'.
    function turn(g, p) {
        var pl = g.players[p]
        if (g.phase !== 'play' || g.stage !== 'grow' || pl.ready) return 'wait'
        if (pl.gifts) return 'gift'
        if (pl.offer && !pl.offer.wait) return 'pick'
        return pl.food >= 1 && moves(pl.cells) ? 'slide' : 'ready'
    }
    // Drops that a harvest of this colour would bring.
    function income(g, p, colour) {
        var extra = (g.players[p].strains.dew || 0) * C.strains.dew.gives.dew, own = soil(g).filter(function(t) { return t.owner === p && t.food > 0 && t.c === colour }).length
        return Math.round((C.food.base + extra + own) * share(g, p))
    }
    // A beginner's rival gets fewer drops.
    function share(g, p) { return g.mode === 'solo' && p === 1 ? C.levels[Math.min(C.levels.length - 1, g.level)].drops : 1 }

    window.petriRules = {
        CELLS: CELLS, inside: inside, mirror: mirror, soil: soil, land: land, rotten: rotten, beside: beside, under: under, post: post,
        climate: climate, strength: strength, moves: moves, turn: turn, income: income, share: share
    }
})()
