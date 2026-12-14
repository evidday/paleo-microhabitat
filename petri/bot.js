// The rival. Plays by the same actions as the human and sees only public state.
// `style` switches single habits off, so tests can measure whether the decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, MARKS = [0, 1, 2]
    // What the bot cares about, in cells: 1 is "one more cell".
    var W = { cell: 1, foe: 0.9, race: 2, mold: 0.6, free: 0.3, strong: 0.07, dial: 0.11, chill: 0.5, turn: 0.3, waste: 0.016, go: 1.05, last: 0.4, add: 0.22, paint: 8, prey: 0.5, stay: 5, keep: 4, spores: 5 }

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

    // How solid my colonies stand against the rival ones at this temperature.
    function stand(g, p, heat) {
        return R.soil(g).reduce(function(sum, t) { return t.unit ? sum + (t.owner === p ? 1 : -1) * Math.log2(1 + R.number(g, t, heat)) : sum }, 0)
    }

    // Whose cells mold takes after this turn at this temperature: theirs are good news. Doubled cells are safer, so heat feeds on the weak.
    function prey(g, p, heat) {
        return R.creep(g, heat).reduce(function(sum, w) { var t = g.tiles[w.to]; return sum + (t.owner < 0 ? 0 : t.owner === p ? -1 : 1) }, 0)
    }

    // The best planting at every temperature that can still be set this turn.
    function plan(g, p, style) {
        var pl = g.players[p], options = sets(pl.cells), soil = R.soil(g).filter(function(t) { return R.open(g, p, t) }), best = null
        var mine = R.land(g, p), foe = R.land(g, 1 - p), mold = R.moldy(g), now = stand(g, p, g.heat), night = style.dirty ? 0 : prey(g, p, g.heat)
        var alarm = style.dirty ? 0 : W.mold * Math.pow(mold / C.moldLimit, 3), race = W.race * Math.pow(foe / C.goal, 3)
        MARKS.forEach(function(heat) {
            var turns = heat !== g.heat
            if (turns && (style.stiff || pl.moves < 2)) return
            var view = { tiles: g.tiles, heat: heat }, next = R.creep(g, heat).map(function(w) { return w.to })
            var base = turns ? (stand(g, p, heat) - now) * W.dial - W.turn + (C.pace[g.heat] - C.pace[heat]) * alarm * W.chill + (style.dirty ? 0 : (prey(g, p, heat) - night) * W.prey) : 0
            soil.forEach(function(t) {
                var need = R.number(view, t)
                options.forEach(function(o) {
                    var what = R.deed(view, p, o.items, t), s
                    if (!what || style.calm && what === 'attack' || style.dirty && what === 'clean') return
                    var sum = R.total(o.items, heat), raw = o.items.reduce(function(a, c) { return a + c.v }, 0)
                    if (what === 'add') {
                        // Help only a cell that somebody is about to take.
                        s = W.add * Math.log2((need + sum) / need) * (next.indexOf(t.id) >= 0 && !style.dirty ? 2 : R.open(g, 1 - p, t) ? 1 : 0.2)
                    } else {
                        s = W.cell + W.strong * Math.log2(sum) + (what === 'attack' ? W.foe + race : 0) + (what === 'clean' ? alarm : 0)
                        if (!style.blunt && R.exact(view, o.items, t)) s += W.free
                        if (what === 'eat' && next.indexOf(t.id) >= 0 && !style.dirty) s += 0.1
                        if (mine + 1 >= C.goal) s += 50
                    }
                    s += base - raw * W.waste
                    if (style.wild) s = 1 + (g.round * 7 + t.id * 5 + o.cells[0] * 3) % 7
                    if (!best || s > best.s) best = { s: s, cells: o.cells, tile: t.id, heat: heat }
                })
            })
        })
        return best
    }

    // The colour that pays best on the shared dish: mine there and at home, against theirs.
    function wish(g, p) {
        var sum = MARKS.map(function(heat) {
            var c = C.strains[heat], s = (heat === g.heat ? W.stay : 0) + (heat === g.players[p].heat ? W.keep : 0)
            g.tiles.forEach(function(t) { if (t.unit) t.unit.items.forEach(function(m) { if (m.c === c) s += m.v * (t.owner === p ? 1 : -1.2) }) })
            g.players[p].cells.forEach(function(m) { if (m && m.c === c) s += m.v * 0.7 })
            return s
        })
        return sum.indexOf(Math.max.apply(null, sum))
    }

    // One push ahead: fuse as much as possible and look what it opens.
    function push(cells, style) {
        var best = null
        function gain(s) { return s.merges.reduce(function(sum, m) { return sum + m.v + W.spores }, 0) }
        D.DIRS.forEach(function(dir) {
            var s = D.slide(cells, dir, 1), v
            if (!s.changed && cells.some(Boolean)) return
            v = gain(s)
            if (style.lazy) v = -v
            else v += 0.6 * Math.max.apply(null, D.DIRS.map(function(d) { return gain(D.slide(s.cells, d, 1)) }))
            if (!best || v > best.v) best = { v: v, dir: dir }
        })
        return best || { v: 0, dir: 'left' }
    }

    function choose(g, style) {
        style = style || {}
        var p = g.active, pl = g.players[p]
        if (pl.moves < 1) return { type: 'P_END' }
        var act = plan(g, p, style)
        if (act && act.s > (pl.moves > 2 ? W.go : W.last)) return act.heat !== g.heat ? { type: 'P_HEAT', mark: act.heat } : { type: 'P_PLANT', cells: act.cells, tile: act.tile }
        var way = push(pl.cells, style)
        if (!style.tepid && pl.moves > 2 && way.v >= W.paint) { var mark = wish(g, p); if (mark !== pl.heat) return { type: 'P_WARM', mark: mark } }
        return { type: 'P_SLIDE', dir: way.dir }
    }

    window.petriBot = { choose: choose, sets: sets, weights: W }
})()
