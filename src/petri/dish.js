// The 2048 half of the game. Pure functions: they never touch the store or the PRNG.
// A cell is null or { id, v: number, c: colour bit, 0 for a grey newborn }.
;(function() {
    'use strict'
    var C = petriConfig, N = C.dishSize, DIRS = ['left', 'down', 'right', 'up']

    function bits(mask) {
        return C.classes.filter(function(b) { return mask & b })
    }

    // Equal numbers always fuse, whatever their colours.
    function canMerge(a, b) { return !!a && !!b && a.v === b.v && a.v < C.maxValue }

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

    // `paint` is the colour of this dish now: everything that fuses takes it.
    function slide(cells, dir, paint) {
        var next = cells.map(function() { return null }), moves = [], merges = [], changed = false
        lines(dir).forEach(function(line) {
            var put = 0, last = null, lastCell = -1, done = false
            line.forEach(function(cell) {
                var tile = cells[cell]
                if (!tile) return
                if (last && !done && canMerge(last, tile)) {
                    last = next[lastCell] = { id: last.id, v: last.v * 2, c: paint }
                    merges.push({ id: last.id, cell: lastCell, v: last.v, c: paint })
                    moves.push({ id: tile.id, from: cell, to: lastCell, eaten: true })
                    done = changed = true
                    return
                }
                last = tile
                done = false
                lastCell = line[put++]
                next[lastCell] = tile
                if (lastCell !== cell) { changed = true; moves.push({ id: tile.id, from: cell, to: lastCell }) }
            })
        })
        return { cells: next, moves: moves, merges: merges, changed: changed }
    }

    // A full dish where nothing can fuse. Then the next push throws the smallest ones out.
    function jammed(cells) { return cells.every(Boolean) && !DIRS.some(function(d) { return slide(cells, d, 0).changed }) }

    window.petriDish = { slide: slide, canMerge: canMerge, bits: bits, jammed: jammed, DIRS: DIRS }
})()
