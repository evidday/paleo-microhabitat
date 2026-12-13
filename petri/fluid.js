// Living pigment: a small stable-fluids solver. Purely visual, never read by the rules.
// Coordinates are 0..1 across a square that covers the round agar.
;(function() {
    'use strict'

    function create(n) {
        var w = n + 2, size = w * w
        var u = new Float32Array(size), v = new Float32Array(size), u0 = new Float32Array(size), v0 = new Float32Array(size)
        var p = new Float32Array(size), div = new Float32Array(size), curl = new Float32Array(size)
        var dye = [0, 1, 2, 3].map(function() { return new Float32Array(size) }), spare = new Float32Array(size), keep = new Float32Array(size)
        var pixels = new Uint8Array(n * n * 4), goal = new Float32Array(n * n * 5), clock = 0

        function at(i, j) { return i + j * w }

        function advect(out, src, dt, au, av) {
            au = au || u; av = av || v
            for (var j = 1; j <= n; j++) for (var i = 1; i <= n; i++) {
                var k = i + j * w, x = i - dt * au[k], y = j - dt * av[k]
                x = x < 0.5 ? 0.5 : x > n + 0.5 ? n + 0.5 : x
                y = y < 0.5 ? 0.5 : y > n + 0.5 ? n + 0.5 : y
                var a = x | 0, b = y | 0, s = x - a, t = y - b, q = a + b * w
                out[k] = (1 - s) * ((1 - t) * src[q] + t * src[q + w]) + s * ((1 - t) * src[q + 1] + t * src[q + w + 1])
            }
        }

        // The glass wall repeats the liquid next to it, otherwise darkness leaks in from outside.
        function edge(a) {
            for (var i = 1; i <= n; i++) { a[i] = a[i + w]; a[i + (n + 1) * w] = a[i + n * w]; a[i * w] = a[1 + i * w]; a[n + 1 + i * w] = a[n + i * w] }
        }

        function swirl(power) {
            var i, j, k
            for (j = 1; j <= n; j++) for (i = 1; i <= n; i++) { k = i + j * w; curl[k] = (v[k + 1] - v[k - 1] - u[k + w] + u[k - w]) * 0.5 }
            for (j = 2; j < n; j++) for (i = 2; i < n; i++) {
                k = i + j * w
                var gx = (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1])) * 0.5, gy = (Math.abs(curl[k + w]) - Math.abs(curl[k - w])) * 0.5
                var len = Math.sqrt(gx * gx + gy * gy) + 0.0001
                u[k] += gy / len * curl[k] * power
                v[k] -= gx / len * curl[k] * power
            }
        }

        function project() {
            var i, j, k, it
            for (j = 1; j <= n; j++) for (i = 1; i <= n; i++) { k = i + j * w; div[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + w] - v[k - w]) }
            for (it = 0; it < 9; it++) for (j = 1; j <= n; j++) for (i = 1; i <= n; i++) { k = i + j * w; p[k] = (div[k] + p[k - 1] + p[k + 1] + p[k - w] + p[k + w]) * 0.25 }
            for (j = 1; j <= n; j++) for (i = 1; i <= n; i++) { k = i + j * w; u[k] -= 0.5 * (p[k + 1] - p[k - 1]); v[k] -= 0.5 * (p[k + w] - p[k - w]) }
        }

        function around(x, y, r, fn) {
            var cx = x * n, cy = y * n, cr = Math.max(1, r * n), reach = Math.ceil(cr * 2)
            for (var j = Math.max(1, Math.floor(cy - reach)); j <= Math.min(n, cy + reach); j++) for (var i = Math.max(1, Math.floor(cx - reach)); i <= Math.min(n, cx + reach); i++) {
                var dx = i - cx, dy = j - cy, f = Math.exp(-(dx * dx + dy * dy) / (cr * cr))
                if (f > 0.02) fn(at(i, j), f, dx / cr, dy / cr)
            }
        }

        // One drop of pigment. `burst` pushes the liquid outwards, like a drop hitting water.
        function splat(x, y, color, amount, radius, burst) {
            around(x, y, radius, function(k, f, dx, dy) {
                var a = Math.min(1, amount * f)
                for (var c = 0; c < 3; c++) dye[c][k] += (color[c] - dye[c][k]) * a
                dye[3][k] += (1 - dye[3][k]) * a
                u[k] += dx * f * (burst || 0)
                v[k] += dy * f * (burst || 0)
            })
        }
        function push(x, y, vx, vy, radius) {
            around(x, y, radius, function(k, f) { u[k] += vx * f; v[k] += vy * f })
        }

        // fn(x, y) returns [r, g, b, amount, pull] for every cell; the liquid keeps drifting towards it.
        function target(fn) {
            for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
                var t = fn((i + 0.5) / n, (j + 0.5) / n), k = (i + j * n) * 5
                for (var c = 0; c < 5; c++) goal[k + c] = t[c]
            }
        }

        function step(calm) {
            var i, j, k, c, g
            clock += 0.03
            if (!calm) {
                for (j = 1; j <= n; j++) for (i = 1; i <= n; i++) {
                    k = i + j * w
                    var x = i / n * 6.3, y = j / n * 6.3
                    // Slow convection keeps the agar alive even when nothing happens.
                    u[k] = u[k] * 0.982 + Math.sin(y * 1.7 + clock) * Math.cos(x * 1.1 - clock * 0.7) * 0.0065
                    v[k] = v[k] * 0.982 - Math.sin(x * 1.5 - clock * 0.8) * Math.cos(y * 1.3 + clock * 0.6) * 0.0065
                }
                swirl(0.22)
                project()
                u0.set(u); v0.set(v)
                advect(u, u0, 1, u0, v0)
                advect(keep, v0, 1, u0, v0)
                v.set(keep)
                project()
                for (c = 0; c < 4; c++) { advect(spare, dye[c], 1); edge(spare); var old = dye[c]; dye[c] = spare; spare = old }
            }
            for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
                k = i + 1 + (j + 1) * w
                g = (i + j * n) * 5
                var pull = goal[g + 4] * (calm ? 6 : 1)
                for (c = 0; c < 3; c++) if (goal[g + 3] > 0) dye[c][k] += (goal[g + c] - dye[c][k]) * Math.min(1, pull)
                dye[3][k] += (goal[g + 3] - dye[3][k]) * Math.min(1, pull)
                var q = (i + j * n) * 4
                pixels[q] = Math.max(0, Math.min(1, dye[0][k])) * 255
                pixels[q + 1] = Math.max(0, Math.min(1, dye[1][k])) * 255
                pixels[q + 2] = Math.max(0, Math.min(1, dye[2][k])) * 255
                pixels[q + 3] = Math.max(0, Math.min(1, dye[3][k])) * 255
            }
        }

        // Empty liquid takes the agar colour, so no dark fringe appears at the edge of a stain.
        for (var c = 0; c < 3; c++) dye[c].fill(0.9)
        return { n: n, pixels: pixels, splat: splat, push: push, target: target, step: step }
    }

    window.petriFluid = { create: create }
})()
