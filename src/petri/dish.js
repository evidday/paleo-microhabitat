// My dish: sixteen places, equal mushrooms can be fused, a crowd heats it. Pure functions: they never touch the store or the PRNG.
// A cell is null or { id, v: number, c: species }. `rot` is a list of the places taken by mold.
;(function() {
    'use strict'
    var C = petriConfig, N = C.dishSize, ALL = N * N

    function alike(a, b) { return !!a && !!b && a.v === b.v && a.c === b.c && a.v < C.maxValue }
    // The equal one nearest to this place, or -1.
    function twin(cells, i) {
        var best = -1, bd = 99
        cells.forEach(function(m, k) { var d = Math.abs(k % N - i % N) + Math.abs(Math.floor(k / N) - Math.floor(i / N)); if (k !== i && d < bd && alike(m, cells[i])) { bd = d; best = k } })
        return best
    }
    function count(cells) { return cells.filter(Boolean).length }
    // Where a newcomer likes to stand: beside its twin, else in its own row, the middle of a row before its ends.
    function seat(cells, rot, one) {
        var row = C.kinds[one.c].row, best = -1, cost = 1e9, like = cells.findIndex(function(m) { return alike(m, one) })
        for (var i = 0; i < ALL; i++) {
            if (cells[i] || rot[i]) continue
            var x = i % N, y = Math.floor(i / N), d = Math.abs(y - row) * 3 + Math.abs(x - (N - 1) / 2) + x * 0.01
            if (like >= 0) d = (Math.abs(x - like % N) + Math.abs(y - Math.floor(like / N))) * 4 + d * 0.1
            if (d < cost) { cost = d; best = i }
        }
        return best
    }
    // How many places the heat costs.
    function heat(cells) { return Math.max(0, count(cells) - C.cozy) }
    // The places mold is going to take after the fight: free ones from the edge inwards, then the smallest mushrooms.
    function doomed(cells, rot) {
        var n = heat(cells), edge = function(i) { return Math.hypot(i % N - (N - 1) / 2, Math.floor(i / N) - (N - 1) / 2) }, list = []
        for (var i = 0; i < ALL; i++) if (!rot[i]) list.push(i)
        return list.sort(function(a, b) {
            var x = cells[a], y = cells[b]
            return !x !== !y ? x ? 1 : -1 : x ? x.v - y.v || b - a : edge(b) - edge(a) || b - a
        }).slice(0, n)
    }

    window.petriDish = { ALL: ALL, alike: alike, twin: twin, seat: seat, count: count, heat: heat, doomed: doomed }
})()
