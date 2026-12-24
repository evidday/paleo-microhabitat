// Mutations, classes and exchange: what makes two armies of the same numbers different. Pure queries, no state writes, no chance.
;(function() {
    'use strict'
    var C = petriConfig

    // --- exchange: a price is a list of colours; one mushroom pays one of them if that colour is in it, whatever its number ---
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

    // --- classes and secret sets ---
    function bits(mask) { return C.primaries.filter(function(b) { return mask & b }) }
    // What every class has in a dish: a mix shares its number between its colours.
    function census(cells) {
        var sum = { 1: 0, 2: 0, 4: 0 }
        cells.forEach(function(m) { if (m) { var own = bits(m.c); own.forEach(function(b) { sum[b] += m.v / own.length }) } })
        return sum
    }
    function step(sum) { return C.steps.filter(function(n) { return sum >= n - 1e-9 }).length }
    // Keys of everything that has gathered: 'colour-step' for a class, a name for a secret set.
    function kin(cells) {
        var sum = census(cells), has = {}
        cells.forEach(function(m) { if (m && m.v >= C.member) has[m.c] = true })
        return Object.keys(C.classes).filter(function(c) { return step(sum[c]) }).map(function(c) { return c + '-' + step(sum[c]) })
            .concat(Object.keys(C.sets).filter(function(key) { return C.sets[key].of.every(function(c) { return has[c] }) }))
    }
    // The step of a class in such a list, 0 when there is none.
    function level(list, c) { var k = list.find(function(x) { return x[0] === String(c) && x[1] === '-' }); return k ? Number(k[2]) : 0 }

    // Everything that changes the numbers of one side, added up. Equal mutations stack.
    function boost(g, p) {
        var b = { hit: 1, hp: 1, speed: 1, blow: 1, reach: 0, spike: 0, leech: 0, bang: 0, boom: 1, heal: 1, charm: 0, rest: 0, broom: 0, dew: 0, kin: {} }
        function add(x) { Object.keys(x.gives).forEach(function(k) { b[k] += x.gives[k] }) }
        var pl = g.players[p]
        Object.keys(pl.strains).forEach(function(k) { for (var i = 0; i < pl.strains[k]; i++) add(C.strains[k]) })
        pl.kin.forEach(function(k) { if (C.sets[k]) add(C.sets[k]); else b.kin[k[0]] = C.classes[k[0]].gives[k[2] - 1] })
        return b
    }
    // One number of a mushroom: what its side has plus what its classes give.
    function of(b, u, key) { return bits(u.c).reduce(function(sum, c) { return sum + (b.kin[c] && b.kin[c][key] || 0) }, b[key]) }

    window.petriBreed = { pay: pay, covered: covered, kin: kin, census: census, level: level, bits: bits, boost: boost, of: of }
})()
