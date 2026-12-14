// The lab journal shown after a match: cells of both scientists and of mold, round by round. Pure: state in, SVG text out.
;(function() {
    'use strict'
    var C = petriConfig, W = 520, H = 220, L = 34, R = 138, T = 14, B = 30
    // Light, dark and green, the same as on the table. A light line needs an outline on a light page.
    var LINE = [['#20262a', 8], ['#20262a', 5], ['#4d7a1c', 5]], NAME = ['#20262a', '#20262a', '#4d7a1c']

    function chart(g, names) {
        var log = g.log, last = log.length - 1, top = Math.max(C.goal, Math.max.apply(null, log.map(function(r) { return Math.max(r[0], r[1], r[2]) }))), all = names.concat('плесень')
        function x(i) { return L + (W - L - R) * (last ? i / last : 0) }
        function y(v) { return T + (H - T - B) * (1 - v / top) }
        var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Клетки по раундам. В конце: ' + all.map(function(n, i) { return n + ' ' + log[last][i] }).join(', ') + '">'
        for (var v = 0; v <= top; v += 3) out += '<path d="M' + L + ' ' + y(v) + 'H' + (W - R) + '" stroke="' + (v === C.goal ? '#20262a" stroke-dasharray="4 5' : '#cfd6d6') + '"/><text x="' + (L - 8) + '" y="' + (y(v) + 5) + '" text-anchor="end">' + v + '</text>'
        for (var i = 0; i <= last; i += Math.max(1, Math.ceil(last / 8))) out += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + i + '</text>'
        // Names stand at the ends of the lines and never sit on each other.
        var order = [0, 1, 2].sort(function(a, b) { return log[last][b] - log[last][a] || a - b }), ends = [], at = -99
        order.forEach(function(p) { at = ends[p] = Math.max(at + 20, y(log[last][p])) })
        var over = Math.max(0, at - (H - B + 4))
        ;[2, 1, 0].forEach(function(p) {
            var line = ' points="' + log.map(function(r, i) { return x(i) + ',' + y(r[p]) }).join(' ') + '"/>', start = '<polyline fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="'
            out += start + LINE[p][0] + '" stroke-width="' + LINE[p][1] + '"' + line
            if (!p) out += start + '#fff" stroke-width="4"' + line
            out += '<circle cx="' + x(last) + '" cy="' + y(log[last][p]) + '" r="6" fill="' + (p ? LINE[p][0] : '#fff') + '" stroke="' + LINE[p][0] + '" stroke-width="2"/><text class="end" x="' + (x(last) + 12) + '" y="' + (ends[p] - over + 5) + '" fill="' + NAME[p] + '">' + log[last][p] + ' ' + all[p] + '</text>'
        })
        return out + '</svg>'
    }

    window.petriJournal = { chart: chart }
})()
