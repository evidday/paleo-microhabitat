// Draws the shared dish: light and dark cells, nutrients, colonies of up to three mushrooms and mold. Reads state, never changes it.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, R = petriRules, INK = '#20262a', HEX = C.hex * 0.95, FLIGHT = 420, FALL = 620, KICK = 900
    var gl, kit, figure, size, reduced, units = {}, meals = {}, rot = {}, kicked = [], pulse = {}
    // Where the mushrooms of one cell stand: alone, two, three.
    var SPOTS = [[[0, 0.05]], [[-0.43, 0.05], [0.43, 0.05]], [[-0.55, 0.22], [0.55, 0.22], [0, -0.2]]]
    var GROW = [1.16, 0.92, 0.8]
    // Sides are light and dark, like in chess. Colours are left to temperature.
    var SIDE = [[1, 1, 1], [0.2, 0.22, 0.25]], FILL = ['#ffffff', '#2d3338'], TEXT = [INK, '#ffffff'], GREEN = '#4d7a1c'

    function init(env) { gl = env.gl; kit = env.kit; figure = env.figure; size = env.size; reduced = env.reduced }
    function reset() { units = {}; meals = {}; rot = {}; kicked = []; pulse = {} }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    // A falling thing hits the agar and hops twice.
    function bounce(k) { if (k >= 1) return 0; if (k < 0.55) return 1 - Math.pow(k / 0.55, 2); var q = (k - 0.55) / 0.45; return Math.abs(Math.sin(q * Math.PI * 2)) * 0.14 * (1 - q) }

    function sync(g, now) {
        var here = {}
        g.tiles.forEach(function(t) {
            if (t.unit) {
                here[t.unit.id] = true
                var u = units[t.unit.id] || (units[t.unit.id] = { born: now, from: [], big: [] })
                if (u.u && u.u.items.length !== t.unit.items.length) u.pop = now
                u.u = t.unit; u.x = t.x; u.z = t.z
            }
            if (t.food && !meals[t.food.id]) meals[t.food.id] = { born: now - FALL }
            if (t.mold && !rot[t.id]) rot[t.id] = { born: now }
            if (!t.mold) delete rot[t.id]
        })
        Object.keys(units).forEach(function(id) { if (!here[id]) delete units[id] })
    }
    // Mushrooms thrown from a dish start their flight there. `from` are places of the scene, not of the field.
    function launch(id, from, now) {
        var u = units[id] || (units[id] = { born: now, from: [], big: [] }), first = u.u ? u.u.items.length : 0
        from.forEach(function(p, i) { u.from[first + i] = { x: p.x, z: p.z, k: p.k, t: now + i * 90 } })
    }
    function fall(id, now) { meals[id] = { born: now } }
    // The old colony is thrown out of the dish.
    function kick(id, now) { if (units[id] && units[id].u) kicked.push({ u: units[id].u, x: units[id].x, z: units[id].z, t: now }) }
    function pop(id, now) { if (units[id]) units[id].pop = now }
    function glow(tile, now) { pulse[tile] = now }

    function drawMeal(t, p, now) {
        var age = now - meals[t.food.id].born, y = reduced ? 0 : bounce(age / FALL) * 6, n = Math.min(3, Math.ceil(t.food.need / 14)), colour = M.rgb(C.broth)
        if (age < 0) return
        for (var i = 0; i < n; i++) {
            var sway = reduced ? 0 : Math.sin(now / 380 + i * 1.7 + t.id) * 0.02
            gl.draw(kit.drop, { pos: [p.x + (i - (n - 1) / 2) * 0.62, 0.04 + y + sway, p.z - 0.4 + (i % 2) * -0.18], scale: 0.56, lean: 0.5, mul: colour })
        }
    }
    function mould(x, z, scale, spread, seed, alpha) {
        gl.draw(kit.disc, { pos: [x, 0.016, z], scale: scale, mode: 6, from: [[0.66, 0.74, 0.5], [0.66, 0.74, 0.5]], to: [[0.2, 0.32, 0.07], [0.38, 0.54, 0.16]], spread: spread, seed: seed * 0.37 % 1, radius: 1, veins: 0, alpha: alpha })
    }

    // What colour floods this cell: the paint of a colony, nutrients or mold.
    function paint(t) {
        if (t.mold) return { c: [0.42, 0.56, 0.2], a: 0.9 }
        if (t.food) return { c: M.rgb(C.broth), a: 0.6, small: true }
        if (!t.unit || t.unit.core) return null
        var best = t.unit.items.reduce(function(a, b) { return b.v > a.v ? b : a })
        return { c: M.stops(0, best.c)[0], a: 0.95 }
    }

    function drawCell(t, v) {
        var now = v.now, p = v.hexAt(t.x, t.z), mark = v.targets.find(function(m) { return m.tile === t.id }), can = v.act && v.ready.indexOf(t.id) >= 0 && !v.targets.length, wave = reduced ? 0.5 : Math.sin(now / 260) * 0.5 + 0.5
        var dark = t.owner === 1, held = t.owner >= 0
        gl.draw(kit.hex, { pos: [p.x, -0.01, p.z], stretch: [HEX * 0.97, 0.05, HEX * 0.97], mode: 4, mul: held ? SIDE[t.owner] : [1, 1, 1], alpha: held ? 0.93 : t.food ? 0.25 : 0.1 })
        gl.draw(kit.hexRim, { pos: [p.x, 0.012, p.z], stretch: [HEX, 1, HEX], mode: 4, mul: held ? [0.13, 0.15, 0.17] : [0.6, 0.65, 0.67], alpha: held ? 0.9 : 0.6 })
        // Enough mushrooms in the hand: a bold frame. Nothing in the hand: cells in reach breathe.
        if (mark && mark.what || can) gl.draw(kit.hexBold, { pos: [p.x, 0.03, p.z], stretch: [HEX * (mark ? 1 + wave * 0.05 : 1), 1, HEX * (mark ? 1 + wave * 0.05 : 1)], mode: 4, mul: dark ? [1, 1, 1] : [0.1, 0.12, 0.14], alpha: mark ? 1 : 0.25 + wave * 0.45 })
        var shine = pulse[t.id] && now >= pulse[t.id] ? 1 - (now - pulse[t.id]) / 1100 : 0
        if (shine > 0) gl.draw(kit.hexBold, { pos: [p.x, 0.034, p.z], stretch: [HEX * (1.3 - shine * 0.3), 1, HEX * (1.3 - shine * 0.3)], mode: 4, mul: [0.1, 0.12, 0.14], alpha: shine })
        if (t.food && meals[t.food.id]) drawMeal(t, p, now)
        if (t.mold) {
            var grown = rot[t.id] ? back((now - rot[t.id].born) / 600) : 1, mood = v.game.heat, breath = reduced ? 0 : Math.sin(now / [900, 420, 150][mood] + t.id) * (mood ? 0.05 : 0.08)
            mould(p.x, p.z, HEX * 1.08, 0.3 + Math.min(1, grown) * 0.62, t.id + 3, 0.96)
            gl.draw(kit.mold, { pos: [p.x, 0.02, p.z - 0.15], scale: 0.92 * grown, stretch: [1 - breath, 1 + breath, 1 - breath], lean: 0.2 })
        }
    }
    // The way mold will take after this turn: crumbs run from the patch to its next cell, and that cell blinks green.
    function drawCreep(v) {
        R.creep(v.game).forEach(function(w) {
            var p = v.hexAt(v.game.tiles[w.from].x, v.game.tiles[w.from].z), q = v.hexAt(v.game.tiles[w.to].x, v.game.tiles[w.to].z), run = reduced ? 0 : v.now / 1500 % 1, blink = reduced ? 0.8 : 0.55 + Math.sin(v.now / 230) * 0.35
            ;[0.92, 0.84].forEach(function(k) { gl.draw(kit.hexBold, { pos: [q.x, 0.026, q.z], stretch: [HEX * k, 1, HEX * k], mode: 4, mul: [0.36, 0.66, 0.04], alpha: blink }) })
            for (var i = 0; i < 4; i++) { var k = 0.3 + ((i + run) % 4) * 0.12; gl.draw(kit.ball, { pos: [p.x + (q.x - p.x) * k, 0.12, p.z + (q.z - p.z) * k], scale: 0.15 * (1.15 - k * 0.7), mul: [0.3, 0.46, 0.1] }) }
        })
    }

    function spot(u, i) { return SPOTS[Math.min(2, u.items.length - 1)][i] || [0, 0] }
    function drawUnit(s, v) {
        var u = s.u, now = v.now, at = v.hexAt(s.x, s.z), pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 300) : 0, born = back((now - s.born) / 320)
        if (u.core) {
            // The more cells, the bigger the mother.
            var big = (0.8 + 0.3 * Math.min(1, R.land(v.game, u.owner) / C.goal)) * born * (1 + pop * 0.22), calm = reduced ? 0 : Math.sin(now / 480 + u.owner * 2) * 0.025
            gl.draw(kit.disc, { pos: [at.x + 0.08, 0.02, at.z + 0.1], scale: big * 1.1, mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.5 })
            gl.draw(kit['mother' + u.owner], { pos: [at.x, 0.02, at.z - 0.2], scale: big, lean: 0.5, flash: pop * 0.35, stretch: [1 + pop * 0.12 - calm, 1 - pop * 0.12 + calm, 1 + pop * 0.12 - calm] })
            return
        }
        u.items.forEach(function(m, i) {
            // The colour of the shared dish puffs up, the others shrink and shiver.
            var strong = m.c === C.strains[v.game.heat], goal = strong ? 1.24 : m.c ? 0.84 : 0.9, was = s.big[i] === undefined ? goal : s.big[i]
            s.big[i] = was + (goal - was) * (reduced ? 1 : 0.1)
            var o = spot(u, i), f = s.from[i], k = f && !reduced ? ease((now - f.t) / FLIGHT) : 1, x = at.x + o[0], z = at.z + o[1], scale = size(m.v) * GROW[u.items.length - 1] * s.big[i], y = 0.02, roll = 0
            if (k < 1) { x = f.x + (x - f.x) * k; z = f.z + (z - f.z) * k; y += Math.sin(k * Math.PI) * 2.4; roll = (1 - k) * -5; scale *= f.k + (1 - f.k) * k }
            else if (!f) scale *= born
            if (scale <= 0.01) return
            var hop = reduced || k < 1 ? 0 : Math.max(0, Math.sin(now / (strong ? 190 : 340) + i * 2.1 + s.x)) * (strong ? 0.13 : 0.03)
            if (k === 1 && m.c && !strong && !reduced) x += Math.sin(now / 21 + (i + s.x) * 2) * 0.018
            gl.draw(kit.disc, { pos: [x + 0.06, 0.04, z + 0.08], scale: scale * 0.75, mode: 2, mul: u.owner ? [0, 0, 0] : [0.3, 0.34, 0.36], alpha: 0.5 * k })
            gl.draw(figure(u.owner, m.c, m.v), { pos: [x, y + hop, z], scale: scale * (1 + pop * 0.15), lean: 0.5, roll: roll, flash: pop * 0.3 })
        })
    }
    function drawKicked(v) {
        kicked = kicked.filter(function(s) { return v.now < s.t + KICK })
        kicked.forEach(function(s) {
            var k = (v.now - s.t) / KICK, a = v.hexAt(s.x, s.z), dx = a.x - v.field.x, dz = a.z - v.field.z, far = Math.hypot(dx, dz) || 1
            if (k < 0) return
            s.u.items.forEach(function(m, i) {
                var go = k * (v.radius + 3)
                gl.draw(figure(s.u.owner, m.c, m.v, 'ouch'), { pos: [a.x + (far > 1 ? dx / far : 1) * go + (i - 1) * 0.5, 0.2 + Math.sin(k * Math.PI) * 3, a.z + (far > 1 ? dz / far : 0) * go], scale: size(m.v) * (1 - k * 0.4), lean: 0.4, roll: reduced ? 0 : k * 13 })
            })
        })
    }
    // Seventeen beads on the far rim: mine run from the left, theirs from the right. The big one ends the match.
    // Eight beads on the near rim belong to mold.
    function drawMeter(v) {
        var r = v.radius + 0.1, at = v.field, me = R.land(v.game, v.viewer), foe = R.land(v.game, 1 - v.viewer), n = R.moldy(v.game), all = C.goal * 2 - 1, i
        // `front` moves a bead towards the camera, so a light one keeps an even dark outline.
        function bead(a, scale, colour, up, front) { gl.draw(kit.ball, { pos: [at.x + Math.cos(a) * r, 0.42 + (up || 0) + (front || 0) * Math.sin(gl.camera.pitch), at.z + Math.sin(a) * r + (front || 0) * Math.cos(gl.camera.pitch)], scale: scale, mul: colour }) }
        function jump(count, i) { return count >= C.goal - 2 && !reduced ? Math.abs(Math.sin(v.now / 200 + i)) * 0.15 : 0 }
        for (i = 0; i < all; i++) {
            var mine = i < me, theirs = all - 1 - i < foe, a = -Math.PI / 2 + (i - (all - 1) / 2) * 0.085, end = i === C.goal - 1
            if (mine || theirs) bead(a, 0.3, [0.08, 0.09, 0.1], mine ? jump(me, i) : jump(foe, i))
            bead(a, mine || theirs ? 0.25 : end ? 0.22 : 0.13, mine ? SIDE[v.viewer] : theirs ? SIDE[1 - v.viewer] : end ? [0.45, 0.5, 0.52] : [0.8, 0.84, 0.85], mine ? jump(me, i) : theirs ? jump(foe, i) : 0, mine || theirs ? 0.4 : 0)
        }
        for (i = 0; i < C.moldLimit; i++) bead((116 + i * 6.2) * Math.PI / 180, i < n ? 0.24 : 0.13, i < n ? [0.36, 0.54, 0.12] : [0.8, 0.84, 0.85], i < n ? jump(n, i) : 0)
        var e = (116 + C.moldLimit * 6.2 + 3) * Math.PI / 180
        gl.draw(kit.mold, { pos: [at.x + Math.cos(e) * r, 0.25, at.z + Math.sin(e) * r], scale: 0.48, lean: 0.4 })
    }

    function draw(v) {
        v.game.tiles.forEach(function(t) { drawCell(t, v) })
        drawCreep(v)
        // Far ones first, so near mushrooms cover them.
        Object.keys(units).map(function(id) { return units[id] }).filter(function(s) { return s.u }).sort(function(a, b) { return v.hexAt(a.x, a.z).z - v.hexAt(b.x, b.z).z }).forEach(function(s) { drawUnit(s, v) })
        drawKicked(v)
        drawMeter(v)
    }

    // ---------- numbers ----------
    function token(ctx, text, x, y, r, back, ink, line, alpha) {
        var w = Math.max(r, r * 0.36 * text.length + r * 0.3)
        ctx.globalAlpha = alpha
        ctx.beginPath()
        if (ctx.roundRect) ctx.roundRect(x - w, y - r, w * 2, r * 2, r); else ctx.arc(x, y, r, 0, 6.283)
        ctx.fillStyle = back; ctx.fill()
        ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = line; ctx.stroke()
        ctx.font = '400 ' + r * 1.12 + 'px Russo, sans-serif'
        ctx.fillStyle = ink; ctx.fillText(text, x, y + r * 0.06)
        ctx.globalAlpha = 1
    }
    function labels(ctx, v, pill) {
        var unit = gl.unit(), r = Math.max(11.5, 0.42 * unit), px = Math.max(12.5, 0.4 * unit)
        v.game.tiles.forEach(function(t) {
            var p = v.hexAt(t.x, t.z), at = gl.project([p.x, 0, p.z + 0.86])
            if (t.kind === 'mother') { pill(R.land(v.game, t.owner) + ' из ' + C.goal, at.x, at.y, px, FILL[t.owner], TEXT[t.owner]); return }
            if (t.food && (!meals[t.food.id] || v.now < meals[t.food.id].born + FALL * 0.6)) return
            var n = String(R.number(v.game, t))
            if (t.mold) token(ctx, n, at.x, at.y, r, GREEN, '#fff', '#fff', 1)
            else if (t.unit) token(ctx, n, at.x, at.y, r, FILL[t.owner], TEXT[t.owner], t.owner ? '#fff' : INK, 1)
            else token(ctx, n, at.x, at.y, r, '#fff6e6', INK, v.open(t) ? INK : '#b9a88c', v.open(t) ? 1 : 0.85)
            // In the cold mold snores.
            if (t.mold && (!C.pace[v.game.heat] || v.game.round < C.moldFrom)) for (var z = 0; z < 2; z++) {
                var q = reduced ? 0.5 : (v.now / 2200 + z * 0.5 + t.id * 0.13) % 1
                at = gl.project([p.x + 0.45 + q * 0.5, 0.9 + q * 1.1, p.z - 0.3])
                ctx.globalAlpha = Math.sin(q * Math.PI); ctx.font = '400 ' + px * (0.8 + q * 0.6) + 'px Russo, sans-serif'; ctx.fillStyle = INK; ctx.fillText('z', at.x, at.y); ctx.globalAlpha = 1
            }
        })
        v.targets.forEach(function(m) {
            if (!m.text) return
            var t = v.game.tiles[m.tile], p = v.hexAt(t.x, t.z), at = gl.project([p.x, 1.1, p.z - 0.5])
            pill(m.text, at.x, at.y, px * 0.95, m.what ? INK : '#fff', m.what ? '#fff' : '#566064')
        })
    }

    window.petriTable = { init: init, reset: reset, sync: sync, launch: launch, fall: fall, kick: kick, pop: pop, glow: glow, draw: draw, labels: labels, paint: paint, SIDE: SIDE }
})()
