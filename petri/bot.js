// The rival. Plays by the same actions as the human and sees only public state.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, N = C.dishSize
    var SOIL = { sugar: 5, yeast: 6, water: 3, plain: 0, base: 0 }
    var DIRS = ['left', 'down', 'up', 'right']

    function scoreDish(cells) {
        var s = 0
        cells.forEach(function(t, i) {
            if (!t) { s += 3; return }
            s += Math.pow(Math.log2(t.v), 2) * 0.6 + (t.c ? 1 : 0)
            ;[i % N < N - 1 ? i + 1 : -1, i + N < N * N ? i + N : -1].forEach(function(j) {
                var n = j >= 0 && cells[j]
                if (!n) return
                if (D.canMerge(t, n)) s += 2 + Math.log2(t.v)
                else s -= Math.abs(Math.log2(t.v) - Math.log2(n.v)) * 0.7
            })
        })
        return s
    }

    function bestSlide(cells) {
        var best = null
        DIRS.forEach(function(dir) {
            var a = D.slide(cells, dir)
            if (!a.changed) return
            var follow = -Infinity
            DIRS.forEach(function(d2) {
                var b = D.slide(a.cells, d2)
                if (b.changed) follow = Math.max(follow, scoreDish(b.cells))
            })
            var s = scoreDish(a.cells) + Math.max(follow, -20) * 0.7
            if (!best || s > best.s) best = { s: s, dir: dir }
        })
        return best && best.dir
    }

    function choosePaint(g, p) {
        var pl = g.players[p]
        if (!pl.paint) return null
        var greys = pl.cells.map(function(t, i) { return { t: t, i: i } }).filter(function(x) { return x.t && !x.t.c && x.t.v >= C.minPaint })
        greys.sort(function(a, b) { return b.t.v - a.t.v })
        var pick = greys[0]
        if (!pick || pick.t.v < 16 && pl.paint < 3) return null
        var twin = pl.cells.find(function(t) { return t && t.c && t.v === pick.t.v && D.bits(t.c).length === 1 })
        if (twin) return { type: 'P_PAINT', cell: pick.i, color: twin.c }
        var have = {}
        C.classes.forEach(function(c) { have[c] = 0 })
        g.tiles.forEach(function(t) { if (t.unit && t.unit.owner === p) D.bits(t.unit.mask).forEach(function(c) { have[c]++ }) })
        pl.cells.forEach(function(t) { if (t) D.bits(t.c).forEach(function(c) { have[c]++ }) })
        var moldy = g.tiles.some(function(t) { return t.owner === 2 })
        var want = { 1: 0.7, 2: 0, 4: 0.4, 8: moldy ? 0.2 : 1.2 }
        var color = C.classes.slice().sort(function(a, b) { return have[a] + want[a] - have[b] - want[b] || a - b })[0]
        return { type: 'P_PAINT', cell: pick.i, color: color }
    }

    // A mushroom from the dish: eat a weaker rival, otherwise capture useful soil.
    function choosePlant(g, p) {
        var base = g.tiles[g.bases[p]], enemyBase = g.tiles[g.bases[1 - p]], cells = g.players[p].cells, best = null
        var threat = g.tiles.some(function(t) { return t.unit && t.unit.owner !== p && !t.unit.core && R.distance(t, base) <= 2 })
        cells.forEach(function(c, i) {
            if (!c || c.v < C.minPlant) return
            // Do not break up a pair that is about to merge, unless the mother is in danger.
            var pair = !threat && c.v < 64 && cells.some(function(o, j) { return j !== i && o && D.canMerge(o, c) })
            var ripe = c.v >= (threat || g.round < 3 ? 8 : 16) && (c.c || threat || !g.players[p].paint) && !pair
            R.drops(g, p, c).forEach(function(a) {
                var t = g.tiles[a.to], s = -1
                if (a.kind === 'attack') {
                    var f = petriBattle.power(g, petriBattle.muster(g, { id: -1, unit: { id: -1, owner: p, mask: c.c, mass: c.v } }, t))
                    if (f[0].total > f[1].total) s = t.unit.core ? 10000 : 14 + t.unit.mass * 1.2 + (R.distance(t, base) <= 2 ? 15 : 0) - c.v * 0.3
                    else if (t.unit.core && f[0].total > f[1].total * 0.6) s = 12
                } else if (a.kind === 'plant' && ripe) s = 6 + SOIL[t.kind] * (t.owner === p ? 0 : 1) - R.distance(t, enemyBase) * 1.5 + 9
                if (s > 0 && (!best || s > best.s)) best = { s: s, cell: i, tile: a.to }
            })
        })
        return best && { type: 'P_PLANT', cell: best.cell, tile: best.tile }
    }

    function chooseAct(g, p) {
        var enemyBase = g.tiles[g.bases[1 - p]], base = g.tiles[g.bases[p]], best = null
        function value(t) { return SOIL[t.kind] }
        function danger(u, t, from) {
            return g.tiles.filter(function(n) {
                return n !== from && n.unit && n.unit.owner !== p && !n.unit.core && R.distance(n, t) === 1 && R.duel(n.unit, u).win
            }).length
        }
        g.tiles.forEach(function(from) {
            var u = from.unit
            if (!u || u.owner !== p) return
            R.actions(g, from).forEach(function(a) {
                var t = g.tiles[a.to], s
                if (a.kind === 'attack') {
                    var list = petriBattle.muster(g, from, t), force = petriBattle.power(g, list), odds = force[0].total / Math.max(1, force[1].total)
                    a.duel = { win: odds > 1, left: u.mass * Math.max(0.1, 1 - 1 / (odds * odds)), defLeft: t.unit.mass * Math.max(0, 1 - odds * odds) }
                    var foe = t.unit, near = R.distance(t, base) <= 2 ? 15 : 0
                    if (a.duel.win) s = (foe.core ? 10000 : 15 + foe.mass * 1.2 + near) - (u.mass - a.duel.left) * 0.6
                    else s = (foe.mass - a.duel.defLeft) * (foe.core ? 0.9 : 0.7) - u.mass * 0.75 + near * 0.5
                } else if (a.kind === 'join') {
                    s = u.mass < 24 && t.unit.mass < 24 ? 2 : -5
                } else {
                    s = (t.owner === p ? 0 : 5 + value(t) + (t.owner === 1 - p ? 3 : 0)) +
                        (R.distance(from, enemyBase) - R.distance(t, enemyBase)) * 2.5 -
                        danger(u, t, from) * u.mass * 0.4 + danger(u, from, from) * u.mass * 0.2
                }
                if (s > 0.5 && (!best || s > best.s)) best = { s: s, from: from.id, to: a.to }
            })
        })
        return best && { type: 'P_ACT', from: best.from, to: best.to }
    }

    function chooseBin(g, p) {
        var cells = g.players[p].cells
        if (g.players[p].moves < 1 || cells.some(function(t) { return !t }) || bestSlide(cells)) return null
        var low = 0
        cells.forEach(function(t, i) { if (t.v < cells[low].v) low = i })
        return { type: 'P_BIN', cell: low }
    }

    function choose(g) {
        var p = g.active, pl = g.players[p]
        var paint = choosePaint(g, p)
        if (paint) return paint
        if (pl.moves > 0) {
            var dir = bestSlide(pl.cells)
            if (dir) return { type: 'P_SLIDE', dir: dir }
        }
        return choosePlant(g, p) || chooseBin(g, p) || chooseAct(g, p) || { type: 'P_END' }
    }

    window.petriBot = { choose: choose }
})()
