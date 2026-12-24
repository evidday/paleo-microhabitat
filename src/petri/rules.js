// The table, the shop, tricks, mutations and whose step it is. Pure queries, no state writes.
// Coordinates belong to the first player: the own side has positive z.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, N = C.dishSize, W = Math.sqrt(3) * C.hex

    // Hexes are listed so that hex i and the same one from the end are mirror images.
    var CELLS = (function() {
        var out = []
        C.rows.forEach(function(n, r) { for (var i = 0; i < n; i++) out.push({ x: W * (i - (n - 1) / 2), z: 1.5 * C.hex * (r - (C.rows.length - 1) / 2) }) })
        return out
    })()

    // How much mold is on the field: the sum of its numbers.
    function filth(g) { return Math.round(g.units.reduce(function(s, u) { return s + (u.o === 2 ? Math.max(0, u.n) : 0) }, 0)) }
    // Where everybody of a dish stands on the field: [{ cell, x, z }]. The big ones stand in the middle of their row.
    function posts(p) {
        var F = C.front, out = [], rows = [[], [], [], []]
        p.cells.forEach(function(m, i) { if (fights(m)) rows[C.kinds[m.c].row].push(i) })
        rows.forEach(function(row, y) {
            row.sort(function(a, b) { return p.cells[b].v - p.cells[a].v || a - b })
            row.forEach(function(cell, n) {
                var k = Math.ceil(n / 2) * (n % 2 ? 1 : -1) + (row.length % 2 ? 0 : -0.5), x = k * F.gap
                // Behind stands the mother: nobody hides under her.
                if (y > 1) x += (k < 0 ? -1 : 1) * 1.3
                out.push({ cell: cell, x: x, z: F.first + y * F.step })
            })
        })
        return out
    }
    // The glass wall is round.
    function inside(u) { var d = Math.hypot(u.x, u.z); if (d > C.round) { u.x *= C.round / d; u.z *= C.round / d } }
    // ---------- the shelf ----------
    // Why a mushroom cannot be taken for its number of drops: 'drops', 'room' or an empty line.
    function no(pl, one) {
        if (!one) return 'none'
        if (pl.drops < one.v) return 'drops'
        return D.seat(pl.cells, pl.rot, one) < 0 && !pl.cells.some(function(m) { return D.alike(m, one) }) ? 'room' : ''
    }
    // Whether the species shows its trick at this number.
    function star(m) { return m.v >= C.kinds[m.c].star }
    // A sleepyhead stays at home until it has grown up.
    function fights(m) { return !!m && (C.kinds[m.c].power !== 'wake' || star(m)) }

    // Whether a player is at this step at home: 'gift', 'pick' or 'dish'.
    function at(g, p, step) { return g.phase === 'play' && g.stage === 'grow' && g.players[p].step === step }
    // Whether he still has to choose a pool.
    function aims(g, p) { return g.phase === 'play' && g.stage === 'aim' && g.players[p].aim < 0 }
    // How strong the squad on the field is.
    function force(g, p) { return Math.round(g.units.reduce(function(s, u) { return s + (u.o === p ? u.n : 0) }, 0)) }
    // A beginner's rival gets fewer drops.
    function share(g, p) { return g.mode === 'solo' && p === 1 ? C.levels[Math.min(C.levels.length - 1, g.level)].drops : 1 }

    // ---------- mutations ----------
    // Everything that changes the numbers of one side, added up. Equal mutations stack. Mold has none.
    function boost(g, p) {
        var b = { hit: 1, hp: 1, speed: 1, blow: 1, spike: 0, leech: 0, bang: 0, broom: 0 }, own = p < 2 ? g.players[p].strains : {}
        Object.keys(own).forEach(function(k) { Object.keys(C.strains[k].gives).forEach(function(x) { b[x] += C.strains[k].gives[x] * own[k] }) })
        return b
    }

    window.petriRules = {
        CELLS: CELLS, inside: inside, filth: filth, posts: posts,
        no: no, star: star, fights: fights, at: at, aims: aims, force: force, share: share, boost: boost
    }
})()
