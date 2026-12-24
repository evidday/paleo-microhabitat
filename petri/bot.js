// The rival. Plays by the same actions as the human and sees only what the human sees.
// main.js asks it for one action every `pace` seconds. `style` switches habits, so tests can measure whether decisions matter.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, E = petriBreed, K = C.kinds

    // A stable little number for choices that must look random but do not touch the game's own chance.
    function hash(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x) }
    function gain(s, style) { return s.merges.reduce(function(sum, m) { return sum + Math.sqrt(m.v) + (style.pure && m.mixed ? -3 : 0) }, 0) * (style.lazy ? -1 : 1) }

    // One push ahead: what fuses now and what could fuse next.
    function push(cells, style) {
        var best = null
        D.DIRS.forEach(function(dir, i) {
            var s = D.slide(cells, dir)
            if (!s.changed) return
            var v = gain(s, style) + 0.5 * Math.max.apply(null, D.DIRS.map(function(d) { return gain(D.slide(s.cells, d), style) })) - i * 0.01
            // Tough ones to the front, shooters to the back.
            if (!style.mess) s.cells.forEach(function(m, at) { if (m) v += Math.sqrt(m.v) * 0.05 * (m.c === C.YELLOW || m.c === 5 ? 1 : -1) * Math.floor(at / C.dishSize) })
            if (!best || v > best.v) best = { v: v, dir: dir }
        })
        return best
    }

    // The colour that beats what the rival has most of.
    function answer(g, p) {
        var sum = { 1: 0, 2: 0, 4: 0 }
        g.players[1 - p].cells.forEach(function(m) { if (m && sum[m.c] !== undefined) sum[m.c] += m.v })
        var top = C.primaries.reduce(function(a, b) { return sum[b] > sum[a] ? b : a })
        return C.primaries.find(function(c) { return K[c].beats === top })
    }

    // Steps of classes and secret sets that this dish would add.
    function climb(pl, cells) {
        var now = E.kin(cells)
        return now.reduce(function(n, k) { return n + (C.sets[k] ? pl.kin.indexOf(k) < 0 ? 1 : 0 : Number(k[2]) - E.level(pl.kin, k[0])) }, 0)
    }

    function choose(g, p, level, style) {
        style = style || {}
        var L = C.levels[Math.max(0, Math.min(C.levels.length - 1, level || 0))], pl = g.players[p], turn = R.turn(g, p), wits = style.wits === undefined ? L.wits : style.wits, luck = hash(g.nextId + g.mood, p + g.round * 7)
        var sharp = luck < 0.35 + wits * 0.65

        if (g.stage === 'fight') {
            // The ice goes where the crowd of enemies is the thickest.
            if (pl.ice < 1 || g.over || g.left > C.fight.time - 2.5 - luck * 3 || style.clumsy) return null
            var spot = null
            g.units.forEach(function(u) {
                if (u.o === p) return
                var sum = g.units.reduce(function(s, w) { return s + (w.o !== p && Math.hypot(w.x - u.x, w.z - u.z) < C.ice.radius ? w.n : 0) }, 0)
                if (!spot || sum > spot.sum) spot = { sum: sum, x: u.x, z: u.z }
            })
            return spot && { type: 'P_THROW', o: p, x: spot.x, z: spot.z }
        }
        if (turn === 'gift') {
            var swap = pl.gifts[2], cells = E.pay(pl.cells, swap.price), cost = cells && cells.reduce(function(s, i) { return s + pl.cells[i].v }, 0)
            if (cells && !style.poor && (style.trader || cost <= swap.give.v * 0.6 && sharp)) return { type: 'P_PICK', o: p, i: 2 }
            return { type: 'P_PICK', o: p, i: luck < 0.5 ? 0 : 1 }
        }
        if (turn === 'pick') {
            var best = null, want = answer(g, p), sum = E.census(pl.cells), main = C.primaries.reduce(function(a, b) { return sum[b] > sum[a] ? b : a })
            if (!sharp || style.blind) return { type: 'P_PICK', o: p, i: Math.floor(luck * 997) % C.offers }
            pl.offer.list.forEach(function(one, i) {
                var next = pl.cells.slice()
                pl.offer.cells.forEach(function(cell) { next[cell] = { id: 0, v: one.v, c: one.c } })
                var w = style.w || [0.3, 1, 3, 1.5, 0.3], move = push(next, style), v = (move ? move.v : -4) * w[0] + one.v * w[1] + climb(pl, next) * w[2] + (one.c & main ? w[3] : 0) + (one.c === want ? w[4] : 0) + (one.c === style.love ? 3 : 0)
                if (!best || v > best.v) best = { v: v, i: i }
            })
            return { type: 'P_PICK', o: p, i: best.i }
        }
        if (turn === 'slide') {
            // Room in the dish: heat it up. Crowded: cool it down.
            var full = pl.cells.filter(Boolean).length, heat = style.heat !== undefined ? style.heat : sharp ? full <= 7 ? 1 : full >= 11 ? 0 : 0.5 : Math.floor(hash(g.round + g.mood, p + 3) * 3) / 2
            if (heat !== pl.heat && !pl.offer) return { type: 'P_HEAT', o: p, heat: heat }
            return { type: 'P_SLIDE', o: p, dir: push(pl.cells, style).dir }
        }
        return turn === 'ready' ? { type: 'P_READY', o: p } : null
    }

    window.petriBot = { choose: choose, answer: answer }
})()
