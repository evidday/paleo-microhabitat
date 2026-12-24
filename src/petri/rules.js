// The table and the thermostat. Pure queries, no state writes.
// Coordinates belong to the first player: the own side has positive z.
;(function() {
    'use strict'
    var C = petriConfig, W = Math.sqrt(3) * C.hex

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
    // Where a mushroom from a dish column enters the table: every column has its own hex in front of the mother.
    function gate(p, column) { var x = (column - (C.dishSize - 1) / 2) * W, z = 5.4 * C.hex; return p ? { x: -x, z: -z } : { x: x, z: z } }
    // The glass wall is round.
    function inside(u) { var d = Math.hypot(u.x, u.z); if (d > C.round) { u.x *= C.round / d; u.z *= C.round / d } }

    // Cells that leave together with this one.
    function flock(cells, cell) {
        var m = cells[cell]
        if (!m || m.v > C.flock) return m ? [cell] : []
        return cells.map(function(x, i) { return x && x.v === m.v ? i : -1 }).filter(function(i) { return i >= 0 })
    }

    // Chances of blue, yellow and red newborns at a temperature between 0 and 1.
    function chances(heat) {
        var blue = Math.max(0, 1 - heat * 2), red = Math.max(0, heat * 2 - 1), yellow = 1 - blue - red, s = C.grow.stray
        function dirty(k) { return k * (1 - s * 3) + s }
        return { 1: dirty(blue), 4: dirty(yellow), 2: dirty(red) }
    }
    function between(pair, heat) { return pair[0] + (pair[1] - pair[0]) * heat }
    // The colour a temperature is about.
    function favourite(heat) { return heat < 0.3 ? C.BLUE : heat > 0.7 ? C.RED : C.YELLOW }
    function heatOf(colour) { return colour === C.BLUE ? 0.05 : colour === C.RED ? 0.95 : 0.5 }

    function strength(a, b) { return C.kinds[a].beats === b ? C.counter : 1 }
    // Whoever has fewer hexes grows faster, so a lost battle is not a lost match. A beginner's rival grows slower.
    function hunger(g, p) {
        var behind = Math.max(0, land(g, 1 - p) - land(g, p)) / (CELLS.length - 2)
        return (1 - C.grow.mercy * behind) * (g.mode === 'solo' && p === 1 ? C.levels[Math.min(C.levels.length - 1, g.level)].lag : 1)
    }
    // Where the match is now: round from 0, phase, seconds left in it. Follows from the time alone.
    var CIRCLE = C.phases.reduce(function(s, p) { return s + p.time }, 0)
    function phase(g) {
        var round = Math.min(C.rounds - 1, Math.floor(g.time / CIRCLE + 1e-9)), at = g.time - round * CIRCLE, i = 0
        while (i < C.phases.length - 1 && at >= C.phases[i].time - 1e-9) at -= C.phases[i++].time
        return { round: round, index: i, key: C.phases[i].key, name: C.phases[i].name, pace: C.phases[i].pace, left: C.phases[i].time - at }
    }
    function covered(g) { return phase(g).round < C.siege }
    // Pushes that the next round will bring.
    function income(g, p) { return C.food.base + (g.players[p].strains.dew || 0) * C.strains.dew.gives.dew + Math.floor(soil(g).filter(function(t) { return t.owner === p && t.food > 0 }).length * C.food.share) }
    function rushing(g) { return g.time >= C.length - C.rush }

    window.petriRules = {
        CELLS: CELLS, inside: inside, mirror: mirror, soil: soil, land: land, rotten: rotten, beside: beside, under: under, gate: gate, flock: flock,
        chances: chances, between: between, favourite: favourite, heatOf: heatOf, strength: strength, hunger: hunger, rushing: rushing, covered: covered, phase: phase, income: income
    }
})()
