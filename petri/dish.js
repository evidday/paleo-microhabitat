// My dish: nine places where equal mushrooms fuse by themselves. Pure functions: they never touch the store or the PRNG.
// A cell is null or { id, v: number, c: colour bits }.
;(function() {
    'use strict'
    var C = petriConfig, N = C.dishSize

    // Where a newcomer likes to stand: its own row first, the middle of a row before its ends.
    function seat(cells, c) {
        var row = C.kinds[c].row, rows = [row, row === 1 ? 0 : 1, row === 0 ? 2 : row === 1 ? 2 : 0], best = -1
        rows.some(function(r) { return [1, 0, 2].some(function(col) { if (cells[r * N + col]) return false; best = r * N + col; return true }) })
        return best
    }
    function twin(cells, v, c) { return v >= C.maxValue ? -1 : cells.findIndex(function(m) { return !!m && m.v === v && m.c === c }) }
    // The smallest one: in a full dish it makes room for a bigger newcomer.
    function weakest(cells) { var at = -1; cells.forEach(function(m, i) { if (m && (at < 0 || m.v < cells[at].v)) at = i }); return at }

    // A mushroom comes to a dish. It hops on its twin, the two become one twice as big, that one hops on its own twin, and so on.
    // Returns { cells, cell, v, path: [{ cell, id, v }], kicked } or null when it is too small for a full dish.
    function add(cells, v, c, id) {
        var next = cells.slice(), path = [], at = twin(next, v, c), was = -1, kicked = null
        while (at >= 0) {
            v *= 2
            if (was >= 0) next[was] = null
            next[at] = { id: next[at].id, v: v, c: c }
            path.push({ cell: at, id: next[at].id, v: v })
            was = at
            at = twin(next.map(function(m, i) { return i === was ? null : m }), v, c)
        }
        if (path.length) return { cells: next, cell: was, v: v, path: path, kicked: null }
        at = seat(next, c)
        if (at < 0) {
            at = weakest(next)
            if (next[at].v > v) return null
            kicked = { cell: at, id: next[at].id, v: next[at].v, c: next[at].c }
        }
        next[at] = { id: id, v: v, c: c }
        return { cells: next, cell: at, v: v, path: path, kicked: kicked }
    }

    window.petriDish = { add: add, twin: twin, weakest: weakest }
})()
