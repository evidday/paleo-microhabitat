// Draws the shared dish: cells, land, nutrients, colonies of up to three mushrooms and mold. Reads state, never changes it.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, R = petriRules, INK = '#20262a', HEX = C.hex * 0.95, FLIGHT = 420, FALL = 620
    var gl, kit, figure, size, reduced, units = {}, meals = {}, rot = {}, trips = [], pulse = {}
    // Where the mushrooms of one cell stand: alone, two, three.
    var SPOTS = [[[0, 0.15]], [[-0.45, 0.15], [0.45, 0.15]], [[-0.62, 0.3], [0.62, 0.3], [0, -0.05]]]
    var GROW = [1.3, 1.08, 0.94]
    var LAND = [[1, 0.62, 0.3], [0.42, 0.62, 1]], EDGE = [[0.85, 0.25, 0.06], [0.14, 0.24, 0.72]]

    function init(env) { gl = env.gl; kit = env.kit; figure = env.figure; size = env.size; reduced = env.reduced }
    function reset() { units = {}; meals = {}; rot = {}; trips = []; pulse = {} }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function back(k) { k = Math.max(0, Math.min(1, k)); var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
    // A falling thing hits the agar and hops twice.
    function bounce(k) { if (k >= 1) return 0; if (k < 0.55) return 1 - Math.pow(k / 0.55, 2); var q = (k - 0.55) / 0.45; return Math.abs(Math.sin(q * Math.PI * 2)) * 0.14 * (1 - q) }

    function sync(g, now) {
        var here = {}, food = {}
        g.tiles.forEach(function(t) {
            if (t.unit) {
                here[t.unit.id] = true
                var u = units[t.unit.id] || (units[t.unit.id] = { born: now, from: [] })
                if (u.u && u.u.mass !== t.unit.mass) u.pop = now
                u.u = t.unit; u.x = t.x; u.z = t.z; u.need = t.food ? t.food.need : 0
            }
            if (t.food) {
                food[t.food.id] = true
                if (!meals[t.food.id]) meals[t.food.id] = { born: now - FALL }
            }
            if (t.mold && !rot[t.id]) rot[t.id] = { born: now }
            if (!t.mold) delete rot[t.id]
        })
        Object.keys(units).forEach(function(id) { if (!here[id]) delete units[id] })
        Object.keys(meals).forEach(function(id) { if (!food[id]) delete meals[id] })
    }
    // Mushrooms thrown from a dish start their flight there. `from` are places of the scene, not of the field.
    function launch(id, from, now) {
        var u = units[id] || (units[id] = { born: now, from: [] }), first = u.u ? u.u.items.length : 0
        from.forEach(function(p, i) { u.from[first + i] = { x: p.x, z: p.z, k: p.k, t: now + i * 90 } })
    }
    function fall(id, now) { meals[id] = { born: now } }
    // Full mushrooms run home and carry the food on their heads.
    function carryHome(id, tile, food, to, now) { if (units[id] && units[id].u) trips.push({ u: units[id].u, x: tile.x, z: tile.z, food: food, to: to, t: now }) }
    function pop(id, now) { if (units[id]) units[id].pop = now }
    function glow(tile, now) { pulse[tile] = now }

    function shade(food) { return M.rgb(food.kind === 'rolls' ? C.spores : C.broth) }
    // Green broth is drawn as drops, golden spores as round beads.
    function bite(food, x, y, z, scale, colour) {
        if (food.kind === 'rolls') gl.draw(kit.ball, { pos: [x, y + 0.42 * scale, z], scale: 0.42 * scale, mul: colour })
        else gl.draw(kit.drop, { pos: [x, y, z], scale: scale * 0.82, lean: 0.5, mul: colour })
    }
    function drawMeal(t, p, now, v) {
        var f = t.food, s = meals[f.id], age = s ? now - s.born : FALL, k0 = age / FALL, y = reduced ? 0 : bounce(k0) * 6
        if (age < 0) return
        // Stale broth turns brown, then almost black, and fluff grows around it.
        var old = t.unit ? 0 : C.fresh - f.life, c = shade(f), dark = old > 1 ? 0.62 : old ? 0.3 : 0, colour = c.map(function(x, i) { return x + ([0.2, 0.15, 0.08][i] - x) * dark }), n = R.portion(v.game, f)
        if (old) mould(p.x, p.z - 0.2, HEX * 0.85, 0.3 + old * 0.18, t.id, 0.9)
        for (var i = 0; i < n; i++) {
            var row = n > 3 ? Math.floor(i / 3) : 0, inRow = n > 3 ? (row ? n - 3 : 3) : n, k = i - row * 3 - (inRow - 1) / 2
            var big = t.unit ? 0.42 : n === 1 ? 0.92 : n < 4 ? 0.74 : 0.62, sway = reduced ? 0 : Math.sin(now / 380 + i * 1.7 + t.id) * 0.02
            bite(f, p.x + k * big * 0.95, 0.04 + y + sway, p.z - (t.unit ? 0.9 : n > 3 ? 0.6 : 0.28) + row * 0.46, big, colour)
        }
        // Spores of mold already smoke above a puddle that is about to turn.
        if (old >= C.fresh - 1 && !reduced) for (var w = 0; w < 5; w++) {
            var q = (now / 1300 + w * 0.2) % 1
            gl.draw(kit.ball, { pos: [p.x + Math.sin(w * 2.4 + q * 3) * 0.5, 0.4 + q * 1.5, p.z - 0.3 + Math.cos(w * 2.4) * 0.25], scale: 0.08 * (1 - q), mul: [0.1, 0.1, 0.12] })
        }
    }
    function mould(x, z, scale, spread, seed, alpha) {
        gl.draw(kit.disc, { pos: [x, 0.016, z], scale: scale, mode: 6, from: [[0.42, 0.44, 0.45], [0.42, 0.44, 0.45]], to: [[0.03, 0.03, 0.04], [0.14, 0.14, 0.17]], spread: spread, seed: seed * 0.37 % 1, radius: 1, veins: 0, alpha: alpha })
    }

    // What colour floods this cell: a living colony, its nutrients, its land or mold.
    function paint(t) {
        if (t.mold) return { c: [0.2, 0.2, 0.23], a: 1 }
        if (t.unit && !t.unit.core) { var list = M.stops(t.unit.owner, t.unit.mask); return { c: list[0], b: list[list.length - 1], a: 1 } }
        if (t.food) { var old = (C.fresh - t.food.life) * 0.22; return { c: shade(t.food).map(function(x) { return x + (0.2 - x) * old }), a: 0.62, small: true } }
        return t.owner < 0 ? null : { c: LAND[t.owner], a: t.kind === 'mother' ? 1 : 0.7 }
    }

    function drawCell(t, v) {
        var now = v.now, p = v.hexAt(t.x, t.z), mark = v.targets.find(function(m) { return m.tile === t.id }), can = v.ready.indexOf(t.id) >= 0 && v.act, wave = reduced ? 0 : Math.sin(now / 260) * 0.5 + 0.5
        var tone = t.owner >= 0 ? LAND[t.owner] : [1, 1, 1]
        gl.draw(kit.hex, { pos: [p.x, -0.01, p.z], stretch: [HEX, 0.05, HEX], mode: 4, mul: tone, alpha: t.unit && !t.unit.core || t.food ? 0.12 : t.owner >= 0 ? 0.3 : 0.6 })
        if (t.kind !== 'mother') {
            var good = mark && mark.what, colour = good ? [0.05, 0.5, 0.25] : can && !v.targets.length ? EDGE[v.viewer] : t.owner >= 0 ? EDGE[t.owner] : [0.6, 0.65, 0.67]
            gl.draw(good || can && !v.targets.length ? kit.hexBold : kit.hexRim, { pos: [p.x, 0.012, p.z], stretch: [HEX, 1, HEX], mode: 4, mul: colour, alpha: good ? 0.75 + wave * 0.25 : can && !v.targets.length ? 0.45 + wave * 0.5 : t.owner >= 0 ? 0.5 : 0.55 })
        }
        var shine = pulse[t.id] && now >= pulse[t.id] ? 1 - (now - pulse[t.id]) / 1100 : 0
        if (shine > 0) gl.draw(kit.hexBold, { pos: [p.x, 0.03, p.z], stretch: [HEX * (1.25 - shine * 0.25), 1, HEX * (1.25 - shine * 0.25)], mode: 4, mul: [1, 0.7, 0.05], alpha: shine })
        if (t.food) drawMeal(t, p, now, v)
        if (t.mold) {
            var grown = rot[t.id] ? back((now - rot[t.id].born) / 600) : 1, asleep = !C.pace[v.game.heat], breath = reduced ? 0 : Math.sin(now / (asleep ? 900 : v.game.heat > 1 ? 150 : 420) + t.id) * (asleep ? 0.08 : 0.05)
            mould(p.x, p.z, HEX * 1.08, 0.3 + Math.min(1, grown) * 0.62, t.id + 3, 0.96)
            gl.draw(kit.mold, { pos: [p.x, 0.02, p.z - 0.1], scale: 0.95 * grown, stretch: [1 - breath, 1 + breath, 1 - breath], lean: 0.2 })
        }
    }
    // The way mold will take tonight: crumbs run from the patch to its next cell.
    function drawCreep(v) {
        R.creeping(v.game).forEach(function(w) {
            var a = v.game.tiles[w.from], b = v.game.tiles[w.to]
            if (!a.mold || b.unit || b.mold) return
            var p = v.hexAt(a.x, a.z), q = v.hexAt(b.x, b.z), run = reduced ? 0 : v.now / 1500 % 1
            for (var i = 0; i < 4; i++) { var k = 0.36 + ((i + run) % 4) * 0.13; gl.draw(kit.disc, { pos: [p.x + (q.x - p.x) * k, 0.05, p.z + (q.z - p.z) * k], scale: 0.13 * (1.1 - k * 0.6), mode: 4, mul: [0.07, 0.07, 0.09], alpha: 0.9 }) }
        })
    }

    function spot(u, i) { var s = SPOTS[Math.min(2, u.items.length - 1)][i] || [0, 0]; return s }
    function drawUnit(s, v) {
        var u = s.u, now = v.now, at = v.hexAt(s.x, s.z), pop = s.pop && now > s.pop ? Math.max(0, 1 - (now - s.pop) / 300) : 0, born = back((now - s.born) / 320)
        if (u.core) {
            // The mother is small when hungry and huge when fed.
            var big = (0.78 + 0.5 * u.mass / C.goal) * born * (1 + pop * 0.22), calm = reduced ? 0 : Math.sin(now / 480 + u.owner * 2) * 0.025
            gl.draw(kit.disc, { pos: [at.x + 0.08, 0.02, at.z + 0.1], scale: big * 1.1, mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.5 })
            gl.draw(kit['mother' + u.owner], { pos: [at.x, 0.02, at.z - 0.1], scale: big, lean: 0.5, flash: pop * 0.35, stretch: [1 + pop * 0.12 - calm, 1 - pop * 0.12 + calm, 1 + pop * 0.12 - calm] })
            return
        }
        u.items.forEach(function(m, i) {
            var o = spot(u, i), f = s.from[i], k = f && !reduced ? ease((now - f.t) / FLIGHT) : 1, x = at.x + o[0], z = at.z + o[1], scale = size(m.v) * GROW[u.items.length - 1], y = 0.02, roll = 0
            if (k < 1) { x = f.x + (x - f.x) * k; z = f.z + (z - f.z) * k; y += Math.sin(k * Math.PI) * 2.4; roll = (1 - k) * -5; scale *= f.k + (1 - f.k) * k }
            else if (!f) scale *= born
            if (scale <= 0.01) return
            var hop = reduced || k < 1 ? 0 : Math.max(0, Math.sin(now / 300 + i * 2.1 + s.x)) * 0.05
            if (k === 1) x += v.shiver(v.game.heat, i + s.x)
            gl.draw(kit.disc, { pos: [x + 0.06, 0.018, z + 0.08], scale: scale * 0.75, mode: 2, mul: [0.06, 0.08, 0.1], alpha: 0.5 * k })
            gl.draw(figure(u.owner, m.c, m.v), { pos: [x, y + hop, z], scale: scale * (1 + pop * 0.15), lean: 0.5, roll: roll, flash: pop * 0.3 })
        })
    }
    function drawTrips(v) {
        trips = trips.filter(function(s) { return v.now < s.t + 1000 })
        trips.forEach(function(s) {
            var k = (v.now - s.t) / 1000, go = ease((k - 0.15) / 0.85), a = v.hexAt(s.x, s.z), end = s.to()
            s.u.items.forEach(function(m, i) {
                var o = spot(s.u, i), step = reduced ? 0 : Math.abs(Math.sin(k * 22 + i)) * 0.35, x = a.x + o[0] + (end.x - a.x) * go, z = a.z + o[1] + (end.z - a.z) * go, scale = size(m.v) * GROW[s.u.items.length - 1] * (1 - go * 0.45)
                gl.draw(figure(s.u.owner, m.c, m.v, 'happy'), { pos: [x, 0.05 + step, z], scale: scale, lean: 0.5, roll: reduced ? 0 : Math.sin(k * 22 + i) * 0.2 })
                bite(s.food, x, 0.05 + step + scale * 1.15, z, 0.46 * (1 - go * 0.4), shade(s.food))
            })
        })
    }
    // Eight beads on the rim: when all of them are black, mold has won.
    function drawMeter(v) {
        var n = R.moldy(v.game), r = v.radius + 0.1, at = v.field
        for (var i = 0; i < C.moldLimit; i++) {
            var a = (112 + i * 6.5) * Math.PI / 180, full = i < n, jump = full && n >= C.moldLimit - 3 && !reduced ? Math.abs(Math.sin(v.now / 200 + i)) * 0.15 : 0
            gl.draw(kit.ball, { pos: [at.x + Math.cos(a) * r, 0.42 + jump, at.z + Math.sin(a) * r], scale: full ? 0.25 : 0.17, mul: full ? [0.1, 0.1, 0.12] : [0.86, 0.89, 0.9] })
        }
        var e = (112 + C.moldLimit * 6.5 + 3) * Math.PI / 180
        gl.draw(kit.mold, { pos: [at.x + Math.cos(e) * r, 0.25, at.z + Math.sin(e) * r], scale: 0.5, lean: 0.4 })
    }

    function draw(v) {
        v.game.tiles.forEach(function(t) { drawCell(t, v) })
        drawCreep(v)
        // Far ones first, so near mushrooms cover them.
        Object.keys(units).map(function(id) { return units[id] }).filter(function(s) { return s.u }).forEach(function(s) { drawUnit(s, v) })
        drawTrips(v)
        drawMeter(v)
    }

    // ---------- numbers ----------
    function token(ctx, text, x, y, r, back, ink, line, alpha) {
        ctx.globalAlpha = alpha
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = back; ctx.fill()
        ctx.lineWidth = Math.max(1.5, r * 0.11); ctx.strokeStyle = line; ctx.stroke()
        ctx.font = '400 ' + r * (text.length > 2 ? 0.85 : 1.12) + 'px Russo, sans-serif'
        ctx.fillStyle = ink; ctx.fillText(text, x, y + r * 0.06)
        ctx.globalAlpha = 1
    }
    function labels(ctx, v, pill) {
        var unit = gl.unit(), r = Math.max(12.5, 0.46 * unit), px = Math.max(12.5, 0.4 * unit)
        v.game.tiles.forEach(function(t) {
            var p = v.hexAt(t.x, t.z), s = t.food && meals[t.food.id], at
            if (t.unit && !t.unit.core) {
                at = gl.project([p.x, 0, p.z + 0.98])
                pill(t.unit.mass + '/' + t.food.need, at.x, at.y, px, t.unit.owner ? '#23307f' : '#8c1f12', '#fff')
            } else if (t.mold || t.food && s && v.now > s.born + FALL * 0.6) {
                at = gl.project([p.x, 0, p.z + 0.72])
                token(ctx, String(R.number(t)), at.x, at.y, r, t.mold ? '#111416' : '#fff', t.mold ? '#fff' : INK, t.mold ? '#fff' : INK, v.open(t) || t.mold ? 1 : 0.72)
            }
            // In the cold mold snores.
            if (t.mold && !C.pace[v.game.heat]) for (var z = 0; z < 2; z++) {
                var q = reduced ? 0.5 : (v.now / 2200 + z * 0.5 + t.id * 0.13) % 1
                at = gl.project([p.x + 0.45 + q * 0.5, 0.9 + q * 1.1, p.z - 0.3])
                ctx.globalAlpha = Math.sin(q * Math.PI); ctx.font = '400 ' + px * (0.8 + q * 0.6) + 'px Russo, sans-serif'; ctx.fillStyle = INK; ctx.fillText('z', at.x, at.y); ctx.globalAlpha = 1
            }
            if (t.unit && t.unit.core) { at = gl.project([p.x, 0, p.z + 0.8]); pill(t.unit.mass + ' из ' + C.goal, at.x, at.y, px, t.owner ? '#23307f' : '#8c1f12', '#fff', t.unit.mass / C.goal) }
        })
        v.targets.forEach(function(m) {
            if (!m.text) return
            var t = v.game.tiles[m.tile], p = v.hexAt(t.x, t.z), at = gl.project([p.x, 1.15, p.z - 0.55])
            pill(m.text, at.x, at.y, px * 0.95, m.best ? '#0f6b39' : m.what ? '#39434a' : '#7b8589', '#fff')
        })
    }

    window.petriTable = { init: init, reset: reset, sync: sync, launch: launch, fall: fall, carryHome: carryHome, pop: pop, glow: glow, draw: draw, labels: labels, paint: paint, LAND: LAND }
})()
