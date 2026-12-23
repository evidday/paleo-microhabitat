// The table and the thermostat. Pure queries, no state writes.
// Coordinates belong to the first player: the own side has positive z.
;(function() {
    'use strict'
    var C = petriConfig, W = Math.sqrt(3) * C.hex, HALF = [4.35, 6.7]

    // Hexes are listed so that hex i and the same one from the end are mirror images.
    var CELLS = (function() {
        var out = []
        C.rows.forEach(function(n, r) { for (var i = 0; i < n; i++) out.push({ x: W * (i - (n - 1) / 2), z: 1.5 * C.hex * (r - (C.rows.length - 1) / 2) }) })
        return out
    })()

    function mirror(id) { return CELLS.length - 1 - id }
    function soil(g) { return g.tiles.filter(function(t) { return t.kind === 'soil' }) }
    function land(g, p) { return soil(g).filter(function(t) { return t.owner === p }).length }
    // The hex under a point, or null between the hexes.
    function under(g, x, z) {
        var best = null, bd = W * W * 0.27
        g.tiles.forEach(function(t) { var d = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z); if (d < bd) { bd = d; best = t } })
        return best
    }
    // Where a mushroom from a dish column enters the table.
    function gate(p, column) { var x = (column - (C.dishSize - 1) / 2) * 2.3; return p ? { x: -x, z: -HALF[1] + 0.3 } : { x: x, z: HALF[1] - 0.3 } }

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
    function rushing(g) { return g.time >= C.length - C.rush }

    window.petriRules = {
        CELLS: CELLS, HALF: HALF, mirror: mirror, soil: soil, land: land, under: under, gate: gate, flock: flock,
        chances: chances, between: between, favourite: favourite, heatOf: heatOf, strength: strength, hunger: hunger, rushing: rushing
    }
})()
