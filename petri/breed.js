// Mutations, families and barter: what makes two armies of the same numbers different. Pure queries, no state writes, no chance.
;(function() {
    'use strict'
    var C = petriConfig

    // --- barter: a price is a list of colours; one mushroom pays one of them if that colour is in it, whatever its number ---
    // Returns the cells that pay, the cheapest ones, or null.
    function pay(cells, price) {
        var best = null
        function go(i, used, cost) {
            if (best && cost >= best.cost) return
            if (i === price.length) { best = { cost: cost, cells: used }; return }
            cells.forEach(function(m, at) {
                if (m && m.v >= C.grown && m.c & price[i] && used.indexOf(at) < 0) go(i + 1, used.concat(at), cost + m.v + (m.c === price[i] ? 0 : m.v * 0.5 + 1))
            })
        }
        go(0, [], 0)
        return best && best.cells
    }
    // Which beads of a price are covered already, for the picture.
    function covered(cells, price) {
        var used = []
        return price.map(function(c) {
            var at = -1
            cells.forEach(function(m, i) { if (m && m.v >= C.grown && m.c & c && used.indexOf(i) < 0 && (at < 0 || m.c === c && cells[at].c !== c)) at = i })
            if (at >= 0) used.push(at)
            return at >= 0
        })
    }

    // --- families and secret sets ---
    function census(g, p) {
        var n = {}
        g.units.forEach(function(u) { if (u.o === p && u.n > 0 && u.v >= C.grown) n[u.c] = (n[u.c] || 0) + 1 })
        return n
    }
    function families(g, p) {
        var n = census(g, p)
        return Object.keys(C.families).filter(function(c) { return (n[c] || 0) >= C.families[c].need }).map(Number)
    }
    function sets(g, p) {
        var n = census(g, p)
        return Object.keys(C.sets).filter(function(key) { return C.sets[key].of.every(function(c) { return n[c] }) })
    }

    // Everything that changes the numbers of one side, added up. Equal mutations stack.
    function boost(g, p) {
        var b = { hit: 1, hp: 1, speed: 1, blow: 1, reach: 0, spike: 0, leech: 0, bang: 0, boom: 1, heal: 1, charm: 0, rest: 0, broom: 0, dew: 0, kin: {} }
        function add(x) { Object.keys(x.gives).forEach(function(k) { b[k] += x.gives[k] }) }
        var own = g.players[p].strains
        Object.keys(own).forEach(function(k) { for (var i = 0; i < own[k]; i++) add(C.strains[k]) })
        sets(g, p).forEach(function(k) { add(C.sets[k]) })
        families(g, p).forEach(function(c) { b.kin[c] = C.families[c].gives })
        return b
    }
    // One number of a mushroom: what its side has plus what its family gives.
    function of(b, u, key) { return b[key] + (b.kin[u.c] && b.kin[u.c][key] || 0) }

    window.petriBreed = { pay: pay, covered: covered, families: families, sets: sets, boost: boost, of: of }
})()
