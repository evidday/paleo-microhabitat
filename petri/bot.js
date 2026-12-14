// The rival. Plays by the same actions as the human and sees only public state.
// `style` switches single habits off, so tests can measure whether the decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, CARE = 0.1

    // Every set of one, two or three dish mushrooms, one per distinct set of numbers and colours.
    function sets(cells) {
        var at = [], out = [], seen = {}
        cells.forEach(function(c, i) { if (c) at.push(i) })
        function add(list) {
            var key = list.map(function(i) { return cells[i].v * 8 + cells[i].c }).sort().join()
            if (!seen[key]) { seen[key] = true; out.push({ cells: list, items: list.map(function(i) { return cells[i] }) }) }
        }
        at.forEach(function(a, i) { add([a]); at.slice(i + 1).forEach(function(b, j) { add([a, b]); at.slice(i + j + 2).forEach(function(c) { add([a, b, c]) }) }) })
        return out
    }

    function worth(g, p, pay, style) {
        if (!pay) return 0
        var near = Math.max(R.mother(g, 0).mass, R.mother(g, 1).mass) / C.goal
        return (pay.kind === 'grow' ? pay.amount * (1.2 + near) : pay.amount * (1.2 - near * 0.8)) + (pay.salad && !style.plain ? C.salad * 0.8 : 0)
    }
    // Could the rival throw this sum out with the three biggest mushrooms of the rival dish?
    function risk(g, p, t, sum) {
        if (!R.open(g, 1 - p, t)) return 0.05
        var best = g.players[1 - p].cells.filter(Boolean).map(function(c) { return c.v }).sort(function(a, b) { return b - a }).slice(0, C.squad)
        return best.reduce(function(s, v) { return s + v }, 0) > sum ? 0.45 : 0.12
    }
    // A cell of land is worth a share of a roll every turn and opens what lies behind it.
    function land(g, p, t) {
        return (t.owner === p ? 0 : 0.5) + (t.owner === 1 - p ? 0.3 : 0) + R.near(t.id).reduce(function(sum, n) { var x = g.tiles[n]; return sum + (R.open(g, p, x) ? 0 : x.food ? 0.35 : 0.08) }, 0)
    }
    // The closer mold is to winning, the dearer every moldy cell.
    function dread(g) { return 0.6 + Math.pow((R.moldy(g) + R.creeping(g).length) / C.moldLimit, 2) * 14 }

    // The best throw. `ready` asks only for throws that finish the job.
    function plan(g, p, style, ready) {
        var best = null, going = {}, options = sets(g.players[p].cells), soil = R.soil(g).filter(function(t) { return R.open(g, p, t) })
        R.creeping(g).forEach(function(w) { going[w.to] = true })
        options.forEach(function(o) {
            soil.forEach(function(t) {
                var what = R.deed(g, p, o.items, t)
                if (!what || style.calm && what === 'attack' || style.dirty && what === 'clean') return
                if (style.only && t.food && t.food.kind !== style.only) return
                var sum = R.total(o.items), mask = R.mask(o.items), price = sum * 0.07 + o.cells.length * 0.05, s
                var old = what === 'add' ? worth(g, p, R.meal(g, t.food, t.unit.mass, t.unit.mask), style) : 0
                if (what === 'add') { sum += t.unit.mass; mask |= t.unit.mask }
                if (what === 'attack') { sum -= t.unit.mass; mask = 0 }
                var pay = what === 'clean' ? null : R.meal(g, t.food, sum, mask), keep = 1 - risk(g, p, t, sum)
                if (style.sloppy && pay && pay.exact) pay.amount = R.portion(g, t.food)
                if (ready && !(pay && pay.exact) && what !== 'clean') return
                if (what === 'clean') s = C.cleanGrow * 1.3 + dread(g) + land(g, p, t)
                else {
                    s = pay ? (worth(g, p, pay, style) - old + (old ? 0 : land(g, p, t))) * keep : old ? 0 : 0.25
                    if (what === 'attack') s += 0.6 + worth(g, 1 - p, R.meal(g, t.food, t.unit.mass, t.unit.mask), style)
                    if (what === 'put' && (going[t.id] || t.food.life < 2)) s += dread(g) * 0.5
                }
                s -= price
                if (style.greedy) s = 0.1 + (g.round * 7 + t.id * 5 + o.cells[0]) % 7
                if (s > 0 && (!best || s > best.s)) best = { s: s, cells: o.cells, tile: t.id }
            })
        })
        return best && { type: 'P_PLANT', cells: best.cells, tile: best.tile, s: best.s }
    }

    // Moving the shared thermostat: everybody who sits on nutrients eats more or less, and mold runs or sleeps. Worth it only when that beats a plain planting.
    function climate(g, p) {
        var best = null, soil = R.soil(g), moldy = R.moldy(g)
        var rotten = soil.filter(function(t) { return t.food && !t.unit && t.food.life <= 1 }).length
        ;[-1, 1].forEach(function(by) {
            var mark = g.heat + by, s = 0
            if (!(mark in C.degrees)) return
            soil.forEach(function(t) {
                if (!t.unit || t.unit.core) return
                var u = t.unit, own = u.owner === p, now = worth(g, u.owner, R.meal(g, t.food, u.mass, u.mask), {}), then = worth(g, u.owner, R.meal({ heat: mark }, t.food, u.mass, u.mask), {})
                s += (then - now) * (own ? 1 - risk(g, p, t, u.mass) : -1)
            })
            // Mold is everybody's trouble, so only a part of it counts as mine.
            s -= (C.pace[mark] - C.pace[g.heat]) * (Math.ceil(moldy / C.creep) + rotten) * dread(g) * CARE
            if (s > 0 && (!best || s > best.s)) best = { type: 'P_HEAT', by: by, s: s }
        })
        return best
    }
    // The strain that already has the biggest weight in the dish merges best.
    function mark(g, p) {
        var weight = C.strains.map(function(c) { return g.players[p].cells.reduce(function(sum, x) { return sum + (x && x.c === c ? x.v : 0) }, 0) })
        return weight[g.players[p].heat] >= Math.max.apply(null, weight) * 0.75 ? g.players[p].heat : weight.indexOf(Math.max.apply(null, weight))
    }

    function choose(g, style) {
        style = style || {}
        var p = g.active, pl = g.players[p], free = pl.cells.filter(function(c) { return !c }).length
        if (pl.rolls && !style.tepid && pl.heat !== mark(g, p)) return { type: 'P_WARM', mark: mark(g, p) }
        if (pl.rolls && free >= C.rollSize) return { type: 'P_ROLL' }
        var can = pl.sent < C.throws, act = can && plan(g, p, style, true)
        var turn = can && !style.stiff && climate(g, p)
        if (act) return turn && turn.s > act.s ? turn : act
        var way = style.lazy ? null : D.path(pl.cells, 3)
        if (way) return { type: 'P_SLIDE', dir: way[0] }
        if (pl.rolls && R.leaving(pl.cells).every(function(i) { return pl.cells[i].v < 8 })) return { type: 'P_ROLL' }
        act = can && plan(g, p, style, false)
        turn = can && !style.stiff && climate(g, p)
        return turn && turn.s > 0.6 && (!act || turn.s > act.s) ? turn : act || { type: 'P_END' }
    }

    window.petriBot = { choose: choose, sets: sets }
})()
