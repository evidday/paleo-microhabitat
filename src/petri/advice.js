// What makes sense right now: ties the numbers in the dish to the targets on the field. Pure queries, no state writes.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, B = petriBattle
    var ONTO = { sugar: 'бусину', water: 'колбу', yeast: 'гантель' }

    // Rivals that a mushroom from the dish can reach this turn.
    function foes(g, p) {
        var near = R.reach(g, p)
        return g.tiles.filter(function(t) { return near[t.id] && t.unit && !t.unit.core && t.unit.owner !== p })
    }
    function drop(g, p, mask, v, to) {
        return B.power(g, B.muster(g, { id: -1, unit: { id: -1, owner: p, mask: mask, mass: v } }, to))
    }
    function wins(f) { return f[0].total > f[1].total }

    // The smallest grey mushroom that eats this rival, or 0 when even the top rank is not enough.
    function need(g, p, to) {
        for (var v = C.minPlant; v <= C.maxValue; v *= 2) if (wins(drop(g, p, 0, v, to))) return v
        return 0
    }

    // Small signs over reachable rivals: the number to grow, or the go-ahead if it is already in the dish.
    function signs(g, p) {
        return foes(g, p).map(function(t) {
            var ready = g.players[p].cells.some(function(c) { return c && c.v >= C.minPlant && wins(drop(g, p, c.c, c.v, t)) }), v = need(g, p, t)
            return { tile: t.id, good: ready, text: ready ? 'съешь!' : v ? 'нужен ' + v : '' }
        }).filter(function(s) { return s.text })
    }

    function price(t) { return (t.unit.core ? 1000 : 0) + t.unit.mass }

    function next(g, p) {
        var pl = g.players[p], best = null, near = foes(g, p)
        function offer(value, text, from, to) { if (!best || value > best.value) best = { value: value, text: text, cue: { from: from, to: to } } }
        pl.cells.forEach(function(c, i) {
            if (!c || c.v < C.minPlant) return
            near.forEach(function(t) {
                var f = drop(g, p, c.c, c.v, t)
                if (wins(f)) offer(price(t) * 10 - c.v, 'Тащи ' + c.v + ' на врага: ' + f[0].total + ' против ' + f[1].total, { zone: 'dish', id: i }, { zone: 'field', id: t.id })
            })
        })
        g.tiles.forEach(function(from) {
            if (!from.unit || from.unit.owner !== p) return
            R.actions(g, from).forEach(function(a) {
                if (a.kind !== 'attack') return
                var t = g.tiles[a.to], f = B.power(g, B.muster(g, from, t))
                if (wins(f)) offer(price(t) * 10 + 1, 'Веди гриб на врага: ' + f[0].total + ' против ' + f[1].total, { zone: 'field', id: from.id }, { zone: 'field', id: t.id })
            })
        })
        if (best) { best.kind = 'fight'; return best }

        // Any free useful hex beside the colony, the one nearest to the rival mother first.
        var reach = R.reach(g, p), goal = g.tiles[g.bases[1 - p]]
        var soil = g.tiles.filter(function(t) { return reach[t.id] && !t.unit && t.owner !== p && C.yields[t.kind] }).sort(function(a, b) { return R.distance(a, goal) - R.distance(b, goal) || a.id - b.id })[0]
        var cell = -1
        pl.cells.forEach(function(c, i) { if (c && c.v >= C.minPlant && (cell < 0 || c.v > pl.cells[cell].v)) cell = i })
        var grab = soil && cell >= 0 && { kind: 'plant', text: 'Тащи ' + pl.cells[cell].v + ' на ' + ONTO[soil.kind] + ': ' + gift(soil.kind), cue: { from: { zone: 'dish', id: cell }, to: { zone: 'field', id: soil.id } } }
        if (grab && !g.tiles.some(function(t) { return t.unit && !t.unit.core && t.unit.owner === p })) return grab
        if (pl.moves > 0) {
            var weak = near.map(function(t) { return { t: t, v: need(g, p, t) } }).filter(function(x) { return x.v }).sort(function(a, b) { return a.v - b.v || price(b.t) - price(a.t) })[0]
            return { kind: 'slide', text: weak ? 'Срасти ' + weak.v + ' и съешь врага' : cell < 0 ? 'Сращивай одинаковые до ' + C.minPlant : 'Сращивай: больше число, сильнее гриб' }
        }
        if (grab) return grab
        var walk = null
        g.tiles.forEach(function(from) {
            if (walk || !from.unit || from.unit.owner !== p) return
            var a = R.actions(g, from).find(function(x) { var t = g.tiles[x.to]; return x.kind === 'move' && t.owner !== p && C.yields[t.kind] })
            if (a) walk = { kind: 'act', text: 'Веди гриб на ' + ONTO[g.tiles[a.to].kind] + ': ' + gift(g.tiles[a.to].kind), cue: { from: { zone: 'field', id: from.id }, to: { zone: 'field', id: a.to } } }
        })
        return walk || { kind: 'end', text: 'Жми стрелку: земля даст новые сдвиги' }
    }
    function gift(kind) { return R.gainText(kind, C.yields[kind]) + (kind === 'yeast' ? ' всем твоим' : ' каждый ход') }

    window.petriAdvice = { signs: signs, next: next, need: need }
})()
