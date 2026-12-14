// The lab journal shown after a match: how both mothers grew, round by round. Pure: state in, SVG text out.
;(function() {
    'use strict'
    var C = petriConfig, W = 520, H = 220, L = 34, R = 138, T = 14, B = 30, INK = ['#c7381a', '#2b3fc4']

    function chart(g, names) {
        var log = g.log, last = log.length - 1, top = C.goal
        function x(i) { return L + (W - L - R) * (last ? i / last : 0) }
        function y(v) { return T + (H - T - B) * (1 - v / top) }
        var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Рост грибниц по раундам: ' + names[0] + ' ' + log[last][0] + ', ' + names[1] + ' ' + log[last][1] + '">'
        for (var v = 0; v <= top; v += 10) out += '<path d="M' + L + ' ' + y(v) + 'H' + (W - R) + '" stroke="#cfd6d6"/><text x="' + (L - 8) + '" y="' + (y(v) + 5) + '" text-anchor="end">' + v + '</text>'
        for (var i = 0; i <= last; i += Math.max(1, Math.ceil(last / 8))) out += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + i + '</text>'
        // Names stand at the ends of the lines and never sit on each other.
        var ends = [y(log[last][0]), y(log[last][1])]
        if (Math.abs(ends[0] - ends[1]) < 20) { var up = ends[0] <= ends[1] ? 0 : 1, mid = (ends[0] + ends[1]) / 2; ends[up] = mid - 10; ends[1 - up] = mid + 10 }
        ;[1, 0].forEach(function(p) {
            out += '<polyline fill="none" stroke="' + INK[p] + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" points="' + log.map(function(r, i) { return x(i) + ',' + y(r[p]) }).join(' ') + '"/>'
            out += '<circle cx="' + x(last) + '" cy="' + y(log[last][p]) + '" r="6" fill="' + INK[p] + '"/><text class="end" x="' + (x(last) + 12) + '" y="' + (ends[p] + 5) + '" fill="' + INK[p] + '">' + log[last][p] + ' ' + names[p] + '</text>'
        })
        return out + '</svg>'
    }

    window.petriJournal = { chart: chart }
})()
