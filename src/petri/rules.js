// The table: three places between two mothers. Pure queries, no state writes.
// g.tiles holds the three places first, then both mothers. `owner` and `unit` say who stands there.
;(function() {
    'use strict'
    var C = petriConfig

    function places(g) { return g.tiles.slice(0, C.places.length) }
    function mother(g, p) { return g.tiles[g.bases[p]].unit }
    // Rolling on costs more and more within one turn: 1, 1, 1, 2, 2, 2...
    function price(g, p) { return 1 + Math.floor(g.players[p].rolled / C.cheapRolls) }

    // Cells that a roll will clear: the smallest mushrooms, only as many as there is no room for.
    function leaving(cells) {
        var full = cells.map(function(c, i) { return i }).filter(function(i) { return cells[i] }), extra = Math.max(0, full.length + C.rollSize - cells.length)
        return full.sort(function(a, b) { return cells[a].v - cells[b].v || a - b }).slice(0, extra)
    }

    // Is this colour a trump against that one? A hybrid carries both of its colours.
    function hunts(a, b) { return C.classes.some(function(c) { return a & c && b & C.beats[c] }) }

    // The number an attacker of this colour needs to throw the holder out: the same with a trump, otherwise twice as much.
    function need(mask, unit) { return hunts(mask, unit.mask) ? unit.mass : unit.mass * 2 }
    function beats(c, unit) { return c.v >= need(c.c, unit) }

    // What happens if this dish mushroom goes to this place: put, attack, merge, swap or nothing.
    function deed(p, c, tile) {
        if (!tile.unit) return 'put'
        if (tile.unit.owner !== p) return beats(c, tile.unit) ? 'attack' : null
        var own = { v: tile.unit.mass, c: tile.unit.mask }
        return petriDish.canMerge(c, own) ? 'merge' : c.v > own.v ? 'swap' : null
    }

    function beadText(n) {
        var one = n % 10 === 1 && n % 100 !== 11, few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
        return '+' + n + (one ? ' бусина' : few ? ' бусины' : ' бусин')
    }

    window.petriRules = { places: places, mother: mother, price: price, leaving: leaving, hunts: hunts, need: need, beats: beats, deed: deed, beadText: beadText }
})()
