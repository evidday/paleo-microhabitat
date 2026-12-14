// The rival. Plays by the same actions as the human and sees only public state.
// `style` switches single habits off, so tests can measure whether the decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, MARKS = [0, 1, 2]
    // What the bot cares about, in cells: 1 is "one more cell".
    var W = { cell: 1, foe: 0.9, race: 2, mold: 0.6, free: 0.3, strong: 0.2, waste: 0, go: 0.8, last: 0.4, add: 0.22, spores: 5, keep: 6, answer: 8, board: 0.03, hand: 0, fear: 4, save: 90 }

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

    // The best planting right now.
    function plan(g, p, style) {
        var pl = g.players[p], options = sets(pl.cells), best = null, next = R.creep(g).map(function(w) { return w.to }), sick = R.spoiling(pl)
        var mine = R.land(g, p), foe = R.land(g, 1 - p), alarm = style.dirty ? 0 : W.mold * Math.pow(R.moldy(g) / C.moldLimit, 3), race = W.race * Math.pow(foe / C.goal, 3)
        R.soil(g).filter(function(t) { return R.open(g, p, t) }).forEach(function(t) {
            var need = R.number(g, t)
            options.forEach(function(o) {
                var what = R.deed(g, p, o.items, t), s
                if (!what || style.calm && what === 'attack' || style.dirty && what === 'clean') return
                var sum = R.total(o.items, g.heat), raw = o.items.reduce(function(a, c) { return a + c.v }, 0)
                if (what === 'add') {
                    // Help only a cell that somebody is about to take.
                    s = W.add * Math.log2((need + sum) / need) * (next.indexOf(t.id) >= 0 && !style.dirty ? 2 : R.open(g, 1 - p, t) ? 1 : 0.2)
                } else {
                    s = W.cell + W.strong * Math.log2(sum) + (what === 'attack' ? W.foe + race : 0) + (what === 'clean' ? alarm : 0)
                    if (!style.blunt && R.exact(g, o.items, t)) s += W.free
                    if (what === 'eat' && next.indexOf(t.id) >= 0 && !style.dirty) s += 0.1
                    if (mine + 1 >= C.goal) s += 50
                }
                s -= raw * W.waste
                // What is going to rot anyway is better thrown into the fight.
                s += o.cells.filter(function(c) { return sick.indexOf(c) >= 0 }).length * 0.1
                if (style.wild) s = 1 + (g.round * 7 + t.id * 5 + o.cells[0] * 3) % 7
                if (!best || s > best.s) best = { s: s, cells: o.cells, tile: t.id }
            })
        })
        return best
    }

    // The mark for my own dish. Heat outgrows the middle, the middle outgrows cold, cold starves a hot one: its mold sleeps and its crowd rots.
    function wish(g, p, style) {
        var pl = g.players[p], foe = g.players[1 - p], sick = style.dirty ? 0 : R.moldy(g), ANSWER = [1, 2, 0]
        var score = MARKS.map(function(mark) {
            var heat = Math.max(0, Math.min(2, g.heat + R.pull(g, p, mark))), c = C.strains[heat], s = (mark === pl.heat ? W.keep : 0) + (mark === ANSWER[foe.heat] ? W.answer : 0)
            g.tiles.forEach(function(t) { if (t.unit) t.unit.items.forEach(function(m) { if (m.c === c) s += W.board * m.v * (t.owner === p ? 1 : -1) }) })
            pl.cells.forEach(function(m) { if (m && m.c === c) s += W.hand * m.v })
            return s - C.pace[heat] * W.fear * Math.pow(sick / C.moldLimit, 2)
        })
        return score.indexOf(Math.max.apply(null, score))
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
        var act = plan(g, p, style), set = function(mark) { return { type: 'P_WARM', mark: mark } }, put = act && { type: 'P_PLANT', cells: act.cells, tile: act.tile }
        var fixed = style.mark !== undefined
        if (fixed && pl.heat !== style.mark) return set(style.mark)
        // The last move: cool the crowded dish down unless planting makes enough room.
        if (pl.moves === 1 && !fixed && !style.tepid && !style.careless && R.spoiling(pl).reduce(function(sum, i) { return sum + R.worth(pl.cells[i], g.heat) }, 0) > W.save) {
            if (put && (act.s > 2 || pl.cells.filter(Boolean).length - act.cells.length <= C.crowd)) return put
            return set(1)
        }
        if (!fixed && !style.tepid && pl.moves === C.moves) { var mark = wish(g, p, style); if (mark !== pl.heat) return set(mark) }
        if (put && act.s > (pl.moves > 2 ? W.go : W.last)) return put
        return { type: 'P_SLIDE', dir: push(pl.cells, style).dir }
    }

    window.petriBot = { choose: choose, sets: sets, weights: W }
})()
