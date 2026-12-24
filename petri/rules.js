// The table, prices, mutations and whose turn it is. Pure queries, no state writes.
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
    function rotten(g) { return soil(g).filter(function(t) { return t.mold > 0 }).length }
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

    // ---------- prices ----------
    function bits(mask) { return C.primaries.filter(function(b) { return mask & b }) }
    // What an offer costs, as a list of colours.
    function price(one) { return one.strain ? C.primaries : bits(one.c) }
    // Colours that are missing for it.
    function lack(pl, one) { return price(one).filter(function(c) { return pl.drops[c] < 1 }) }
    // What would happen to my dish, or null when there is no room. A flask needs no room.
    function outcome(pl, one) { return one.strain ? { path: [], kicked: null } : D.add(pl.cells, one.v, one.c, 0) }
    function can(pl, one) { return !lack(pl, one).length && !!outcome(pl, one) }

    // What a player is expected to do now: 'pick', 'ready' when nothing can be taken, or 'wait'.
    function turn(g, p) {
        var pl = g.players[p]
        if (g.phase !== 'play' || g.stage !== 'grow' || pl.ready) return 'wait'
        return pl.offer.list.some(function(one) { return can(pl, one) }) ? 'pick' : 'ready'
    }
    // A beginner's rival gets fewer drops.
    function share(g, p) { return g.mode === 'solo' && p === 1 ? C.levels[Math.min(C.levels.length - 1, g.level)].drops : 1 }

    // ---------- mutations and warmth ----------
    // Everything that changes the numbers of one side, added up. Equal mutations stack. Mold has none.
    function boost(g, p) {
        var b = { hit: 1, hp: 1, speed: 1, blow: 1, spike: 0, leech: 0, bang: 0, broom: 0 }, own = p < 2 ? g.players[p].strains : {}
        Object.keys(own).forEach(function(k) { Object.keys(C.strains[k].gives).forEach(function(x) { b[x] += C.strains[k].gives[x] * own[k] }) })
        return b
    }
    function lit(lamp, at) { return !!lamp && Math.hypot(at.x - lamp.x, at.z - lamp.z) < C.lamp.radius }

    window.petriRules = {
        CELLS: CELLS, inside: inside, mirror: mirror, soil: soil, rotten: rotten, under: under, post: post,
        bits: bits, price: price, lack: lack, outcome: outcome, can: can, turn: turn, share: share, boost: boost, lit: lit
    }
})()
