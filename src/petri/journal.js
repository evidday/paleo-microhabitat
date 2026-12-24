// The lab journal shown after a match: hexes of both scientists over time. Pure: a list in, SVG text out.
;(function() {
    'use strict'
    var W = 380, H = 180, L = 28, R = 118, T = 14, B = 14, TOP = petriConfig.rows.reduce(function(a, b) { return a + b }, -petriConfig.bases.length)
    var LINE = [['#20262a', 8], ['#4a5266', 5]]

    // log is a list of [mine, theirs].
    function chart(log, names) {
        var last = log.length - 1
        function x(i) { return L + (W - L - R) * (last ? i / last : 0) }
        function y(v) { return T + (H - T - B) * (1 - v / TOP) }
        var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Соты за партию. В конце: ' + names.map(function(n, i) { return n + ' ' + log[last][i] }).join(', ') + '">'
        ;[0, TOP / 2, TOP].forEach(function(v) { out += '<path d="M' + L + ' ' + y(v) + 'H' + (W - R) + '" stroke="#cfd6d6"' + (v === TOP / 2 ? ' stroke-dasharray="4 5"' : '') + '/>' })
        out += '<text x="' + (L - 8) + '" y="' + (y(TOP) + 5) + '" text-anchor="end">' + TOP + '</text><text x="' + (L - 8) + '" y="' + (y(0) + 5) + '" text-anchor="end">0</text>'
        // Names stand at the ends of the lines and never sit on each other.
        var ends = [y(log[last][0]), y(log[last][1])], gap = Math.abs(ends[0] - ends[1])
        if (gap < 22) { var up = ends[0] <= ends[1] ? 0 : 1; ends[up] -= (22 - gap) / 2; ends[1 - up] += (22 - gap) / 2 }
        var low = Math.max(0, Math.max(ends[0], ends[1]) - (H - 10))
        ends = ends.map(function(e) { return e - low })
        ;[1, 0].forEach(function(p) {
            var line = ' points="' + log.map(function(r, i) { return x(i) + ',' + y(r[p]) }).join(' ') + '"/>', start = '<polyline fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="'
            out += start + LINE[p][0] + '" stroke-width="' + LINE[p][1] + '"' + line
            if (!p) out += start + '#fff" stroke-width="4"' + line
            out += '<circle cx="' + x(last) + '" cy="' + y(log[last][p]) + '" r="6" fill="' + (p ? LINE[p][0] : '#fff') + '" stroke="' + LINE[p][0] + '" stroke-width="2"/><text class="end" x="' + (x(last) + 12) + '" y="' + (ends[p] + 5) + '" fill="' + LINE[p][0] + '">' + log[last][p] + ' ' + names[p] + '</text>'
        })
        return out + '</svg>'
    }

    window.petriJournal = { chart: chart }
})()
