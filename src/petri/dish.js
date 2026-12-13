// The 2048 half of the game. Pure functions: they never touch the store or the PRNG.
// A cell is null or { id, v: number, c: class bits } (one bit, or several for a hybrid).
;(function() {
    'use strict'
    var C = petriConfig, N = C.dishSize

    function bits(mask) {
        return C.classes.filter(function(b) { return mask & b })
    }

    // Same colour and number fuse. Different colours are locked until hybridAt.
    function canMerge(a, b) {
        if (!a || !b || a.v !== b.v || a.v >= C.maxValue) return false
        return a.c === b.c || a.v >= C.hybridAt
    }

    // Cell indexes of every line, listed from the wall the mushrooms slide towards.
    function lines(dir) {
        var out = []
        for (var i = 0; i < N; i++) {
            var line = []
            for (var k = 0; k < N; k++) {
                var d = dir === 'left' || dir === 'up' ? k : N - 1 - k
                line.push(dir === 'left' || dir === 'right' ? i * N + d : d * N + i)
            }
            out.push(line)
        }
        return out
    }

    function slide(cells, dir) {
        var next = cells.map(function() { return null })
        var moves = [], merges = [], blocked = [], changed = false
        lines(dir).forEach(function(line) {
            var put = 0, last = null, lastCell = -1
            line.forEach(function(cell) {
                var tile = cells[cell]
                if (!tile) return
                if (last && !last.done && canMerge(last, tile)) {
                    var merged = { id: last.id, v: last.v * 2, c: last.c | tile.c, done: true }
                    merges.push({ id: merged.id, cell: lastCell, v: merged.v, c: merged.c, hybrid: !!(last.c && tile.c && last.c !== tile.c) })
                    moves.push({ id: tile.id, from: cell, to: lastCell, eaten: true, v: tile.v, c: tile.c })
                    next[lastCell] = last = merged
                    changed = true
                    return
                }
                if (last && !last.done && last.v === tile.v && last.v < C.maxValue) blocked.push([lastCell, line[put]])
                last = { id: tile.id, v: tile.v, c: tile.c }
                lastCell = line[put++]
                next[lastCell] = last
                if (lastCell !== cell) { changed = true; moves.push({ id: tile.id, from: cell, to: lastCell }) }
            })
        })
        next.forEach(function(t) { if (t) delete t.done })
        return { cells: next, moves: moves, merges: merges, blocked: blocked, changed: changed }
    }

    // The shortest series of pushes that ends with a merge, or null when nothing can be combined.
    function path(cells, depth) {
        var queue = [{ cells: cells, dirs: [] }], seen = {}
        while (queue.length) {
            var at = queue.shift(), best = null
            ;['left', 'down', 'right', 'up'].forEach(function(dir) {
                var s = slide(at.cells, dir)
                if (!s.changed) return
                var dirs = at.dirs.concat(dir), gain = s.merges.reduce(function(sum, m) { return sum + m.v }, 0)
                if (gain && (!best || gain > best.gain)) best = { dirs: dirs, gain: gain }
                var key = s.cells.map(function(c) { return c ? c.v + '.' + c.c : '' }).join()
                if (!gain && dirs.length < depth && !seen[key]) { seen[key] = true; queue.push({ cells: s.cells, dirs: dirs }) }
            })
            if (best) return best.dirs
        }
        return null
    }

    function name(mask) {
        return C.names[mask] || C.chimera
    }

    window.petriDish = { slide: slide, canMerge: canMerge, bits: bits, path: path, name: name }
})()
