// Automatic squad battle. Pure and deterministic: the rules keep the result, the scene replays the same fight.
// Side 0 attacks from the left, side 1 defends on the right. Arena is a disc of radius C.battle.radius.
;(function() {
    'use strict'
    var C = petriConfig, B = C.battle

    function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) }

    // Who comes to the fight: both rivals in full, and nobody else, so the numbers on the field are the numbers
    // of the fight. The only helpers are spitters: that is their skill, half of the squad from up to two hexes away.
    function muster(g, from, to) {
        var list = []
        function add(t, side, main) {
            var u = t.unit, share = main ? u.mass : Math.floor(u.mass * B.helpShare)
            if (share >= 1) list.push({ id: u.id, tile: t.id, owner: u.owner, mask: u.mask, share: share, side: side, main: main, core: !!u.core })
        }
        add(from, 0, true)
        add(to, 1, true)
        g.tiles.forEach(function(t) {
            var u = t.unit
            if (!u || u.core || !(u.mask & C.SPIT) || t === from || t === to) return
            var side = u.owner === from.unit.owner ? 0 : u.owner === to.unit.owner ? 1 : -1
            if (side >= 0 && petriRules.distance(t, to) <= 2) add(t, side, false)
        })
        return list
    }

    function weight(x, foes) {
        var w = 1
        if (x.mask & C.BRAWL && x.side === 0) w *= B.worth.attack
        if (x.mask & C.SHIELD && x.side === 1) w *= B.worth.defend
        if (x.mask & C.HEAL && foes.some(function(f) { return f.owner === 2 })) w *= B.worth.healMold
        return w
    }
    // Strength of both sides and what it is made of. The bigger total always wins; a tie keeps the defender.
    function power(g, list) {
        return [0, 1].map(function(side) {
            var mine = list.filter(function(x) { return x.side === side }), foes = list.filter(function(x) { return x.side !== side })
            var main = mine.find(function(x) { return x.main }), p = { own: main.share, help: 0, skill: 0, land: petriRules.land(g, main.owner) }
            mine.forEach(function(x) {
                if (!x.main) p.help += x.share
                p.skill += Math.round(x.share * weight(x, foes)) - x.share
            })
            p.total = p.own + p.help + p.skill + p.land
            return p
        })
    }

    function recruits(list, push) {
        var out = [], rows = [[[], []], [[], []]]
        list.forEach(function(x) {
            var n = x.core ? 1 : Math.max(1, Math.min(B.maxSquad, 3 + Math.floor(Math.log2(Math.max(1, x.share / 4)) * 1.5)))
            for (var i = 0; i < n; i++) {
                var hp = x.share / n, f = {
                    id: out.length, unit: x.id, owner: x.owner, mask: x.mask, side: x.side, core: x.core, hp: hp, max: hp,
                    hit: hp * B.hit * (x.mask & C.BRAWL ? B.brawl : 1) * (x.core ? 0.5 : 1) * push[x.side], range: x.mask & C.SPIT ? B.spitRange : B.reach,
                    speed: x.core ? 0 : x.owner === 2 ? B.speed * 0.7 : x.mask & C.BRAWL ? B.speed * 1.25 : B.speed, wait: 0, care: 0.4, x: 0, y: 0
                }
                f.wait = (f.id * 7 % 5) * 0.08
                out.push(f)
                rows[x.side][x.mask & (C.SPIT | C.HEAL) && !(x.mask & (C.SHIELD | C.BRAWL)) ? 1 : 0].push(f)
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
            var living = army.filter(function(f) { return f.hp > 0 }), events = [], wounds = {}, cures = {}
            living.forEach(function(f) {
                f.wait -= dt
                var foe = null, best = Infinity
                living.forEach(function(e) { if (e.side !== f.side) { var d = distance(f, e); if (d < best) { best = d; foe = e } } })
                if (!foe) return
                f.care -= dt
                if (f.mask & C.HEAL && f.care <= 0) {
                    var friend = living.filter(function(a) { return a.side === f.side && a.hp < a.max * 0.95 && distance(a, f) < B.healRange })
                        .sort(function(a, b) { return a.hp / a.max - b.hp / b.max || a.id - b.id })[0]
                    if (friend) {
                        cures[friend.id] = (cures[friend.id] || 0) + f.max * B.heal
                        f.care = B.healPause
                        events.push({ kind: 'heal', from: f.id, to: friend.id, amount: f.max * B.heal })
                    }
                }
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
                        wounds[v.id] = (wounds[v.id] || 0) + f.hit * (v.mask & C.SHIELD ? B.armor : 1) * (v.owner === 2 && f.mask & C.HEAL ? B.healVsMold : 1)
                        events.push({ kind: f.range > 1 ? 'spit' : 'hit', from: f.id, to: v.id })
                    })
                }
            })
            living.forEach(function(f) {
                f.x += f.nx || 0; f.y += f.ny || 0
                f.nx = f.ny = 0
                f.hp = Math.min(f.max, f.hp + (cures[f.id] || 0)) - (wounds[f.id] || 0)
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
