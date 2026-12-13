// Automatic squad battle. Pure and deterministic: the rules keep the result, the scene replays the same fight.
// Side 0 attacks from the left, side 1 defends on the right. Arena is a disc of radius C.battle.radius.
;(function() {
    'use strict'
    var C = petriConfig, B = C.battle

    function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) }

    // One mushroom against one mushroom; each turns into a squad for the show.
    function muster(from, to) {
        return [from, to].map(function(t, side) { var u = t.unit; return { id: u.id, tile: t.id, owner: u.owner, mask: u.mask, share: u.mass, side: side, main: true, core: false } })
    }
    // What the arena writes beside each side: the number, and whether the attacker came with a trump colour.
    function power(a, d) {
        var trump = petriRules.hunts(a.mask, d.mask)
        return [{ own: a.mass, trump: trump, total: a.mass * (trump ? 2 : 1) }, { own: d.mass, trump: false, total: d.mass }]
    }

    function recruits(list, push) {
        var out = [], rows = [[[], []], [[], []]]
        list.forEach(function(x) {
            var n = x.core ? 1 : Math.max(1, Math.min(B.maxSquad, 3 + Math.floor(Math.log2(Math.max(1, x.share / 4)) * 1.5)))
            for (var i = 0; i < n; i++) {
                var hp = x.share / n, f = {
                    id: out.length, unit: x.id, owner: x.owner, mask: x.mask, side: x.side, core: x.core, hp: hp, max: hp,
                    hit: hp * B.hit * push[x.side], range: x.mask & C.SPIT ? B.spitRange : B.reach,
                    speed: x.core ? 0 : x.owner === 2 ? B.speed * 0.7 : x.mask & C.BRAWL ? B.speed * 1.25 : B.speed, wait: 0, x: 0, y: 0
                }
                f.wait = (f.id * 7 % 5) * 0.08
                out.push(f)
                rows[x.side][x.mask === C.SPIT ? 1 : 0].push(f)
            }
        })
        rows.forEach(function(side, s) {
            side.forEach(function(row, r) {
                row.forEach(function(f, i) {
                    var per = 5, line = Math.floor(i / per), count = Math.min(per, row.length - line * per), k = i % per
                    f.x = (s ? 1 : -1) * (1.5 + r * 1.2 + line * 0.75 + (i * 5 % 3) * 0.16)
                    f.y = (k - (count - 1) / 2) * 1.2 + (line % 2) * 0.6
                })
            })
        })
        return out
    }

    // The show must tell the truth: the stronger side pushes a little harder until it wins the simulation.
    function fight(list, force, record) {
        var wanted = force[0].total > force[1].total ? 0 : 1, push = [1, 1], result
        for (var i = 0; i < 40; i++) {
            result = simulate(list, push, record)
            if (result.winner === wanted && !result.draw) break
            push[wanted] *= 1.12
            push[1 - wanted] /= 1.04
        }
        return result
    }

    function simulate(list, push, record) {
        var army = recruits(list, push), frames = [], dt = B.step, steps = Math.round(B.maxTime / dt), winner = -1
        function frame(events) { if (record) frames.push({ army: army.map(function(f) { return { x: f.x, y: f.y, hp: f.hp } }), events: events }) }
        function alive(side) { return army.some(function(f) { return f.side === side && f.hp > 0 }) }
        frame([])
        for (var s = 0; s < steps; s++) {
            var living = army.filter(function(f) { return f.hp > 0 }), events = [], wounds = {}
            living.forEach(function(f) {
                f.wait -= dt
                var foe = null, best = Infinity
                living.forEach(function(e) { if (e.side !== f.side) { var d = distance(f, e); if (d < best) { best = d; foe = e } } })
                if (!foe) return
                var reach = f.range + (foe.core ? 0.5 : 0) + (f.core ? 0.6 : 0)
                if (best > reach) {
                    var go = Math.min(f.speed * dt, best - reach * 0.95)
                    f.nx = (foe.x - f.x) / best * go
                    f.ny = (foe.y - f.y) / best * go
                } else if (f.wait <= 0) {
                    f.wait = B.pause
                    var victims = [foe]
                    // The mother sweeps around herself; mold smothers two at once.
                    if (f.core || f.owner === 2) living.forEach(function(e) { if (e !== foe && e.side !== f.side && victims.length < (f.core ? 3 : 2) && distance(f, e) < reach + 0.4) victims.push(e) })
                    victims.forEach(function(v) {
                        wounds[v.id] = (wounds[v.id] || 0) + f.hit
                        events.push({ kind: f.range > 1 ? 'spit' : 'hit', from: f.id, to: v.id })
                    })
                }
            })
            living.forEach(function(f) {
                f.x += f.nx || 0; f.y += f.ny || 0
                f.nx = f.ny = 0
                f.hp = f.hp - (wounds[f.id] || 0)
                if (f.hp < 0.05) { f.hp = 0; events.push({ kind: 'fall', to: f.id }) }
            })
            for (var i = 0; i < living.length; i++) for (var j = i + 1; j < living.length; j++) {
                var a = living[i], b = living[j], d = Math.hypot(a.x - b.x, (a.y - b.y) * 0.62), gap = a.core || b.core ? 1 : 0.62
                if (d >= gap) continue
                var ux = d > 0.001 ? (a.x - b.x) / d : 0, uy = d > 0.001 ? (a.y - b.y) * 0.62 / d : 1, half = (gap - d) / 2
                if (!a.core) { a.x += ux * half; a.y += uy * half }
                if (!b.core) { b.x -= ux * half; b.y -= uy * half }
            }
            living.forEach(function(f) { var r = Math.hypot(f.x, f.y), m = B.radius - 0.4; if (r > m) { f.x *= m / r; f.y *= m / r } })
            frame(events)
            if (!alive(0) || !alive(1)) break
        }
        // Nobody broke through in time: the defender keeps the soil.
        winner = alive(0) && !alive(1) ? 0 : 1
        var left = {}
        list.forEach(function(x) { left[x.id] = 0 })
        army.forEach(function(f) { left[f.unit] += f.hp })
        return { winner: winner, left: left, army: army, frames: frames, draw: !alive(0) && !alive(1) }
    }

    window.petriBattle = { muster: muster, power: power, fight: fight }
})()
