// The hex-field half of the game. Pure queries, no state writes.
// Owner: -1 nobody, 0 you, 1 rival, 2 black mold.
;(function() {
    'use strict'
    var C = petriConfig

    function distance(a, b) {
        return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r))
    }

    function neighbours(g, t) {
        return g.tiles.filter(function(n) { return distance(n, t) === 1 })
    }

    // What the land of one colony gives every turn. Moldy hexes belong to the mold and give nothing.
    function income(g, p) {
        var sum = { sugar: 0, water: 0, yeast: 0, from: [] }
        g.tiles.forEach(function(t) {
            if (t.owner !== p || !C.yields[t.kind]) return
            sum[t.kind] += C.yields[t.kind]
            sum.from.push({ tile: t.id, kind: t.kind, amount: C.yields[t.kind] })
        })
        return sum
    }
    // Strength that the land adds to every mushroom of the colony.
    function land(g, p) { return p === 0 || p === 1 ? income(g, p).yeast : 0 }

    // The reward in plain words, the same everywhere.
    function gainText(kind, n) {
        var one = n % 10 === 1 && n % 100 !== 11, few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
        if (kind === 'yeast') return '+' + n + (one ? ' сила' : few ? ' силы' : ' сил')
        return '+' + n + (kind === 'sugar' ? (one ? ' сдвиг' : few ? ' сдвига' : ' сдвигов') : one ? ' краска' : few ? ' краски' : ' красок')
    }

    // What every healer of this colony will restore at the start of its next turn.
    function heals(g, p) {
        var list = [], after = {}
        g.tiles.forEach(function(t) {
            if (!t.unit || t.unit.owner !== p || !(t.unit.mask & C.HEAL)) return
            var power = healPower(t.unit)
            neighbours(g, t).concat([t]).forEach(function(n) {
                var u = n.unit
                if (!u || u.owner !== p) return
                var now = after[n.id] === undefined ? Math.min(u.max, u.mass + (u.core ? C.coreRegen : 0)) : after[n.id], amount = Math.min(u.max - now, power)
                if (amount < 1) return
                after[n.id] = now + amount
                list.push({ from: t.id, to: n.id, amount: amount })
            })
        })
        return list
    }
    function healPower(u) { return Math.max(2, Math.round(u.mass * C.healShare)) }

    // The mycelium: own hexes connected to the mother. Cut it, and the far part cannot sprout.
    function network(g, p) {
        var seen = {}, queue = [g.tiles[g.bases[p]]]
        seen[g.bases[p]] = true
        while (queue.length) neighbours(g, queue.shift()).forEach(function(n) {
            if (n.owner === p && !seen[n.id]) { seen[n.id] = true; queue.push(n) }
        })
        return seen
    }

    function attackFactor(unit, target) {
        return (unit.mask & C.BRAWL ? C.brawlAttack : 1) * (target.owner === 2 && unit.mask & C.HEAL ? C.healVsMold : 1)
    }

    function defenceFactor(unit) {
        return unit.mask & C.SHIELD ? C.shieldDefence : 1
    }

    // Fully deterministic, so the player sees the exact outcome before attacking.
    function duel(att, def) {
        var af = attackFactor(att, def), df = defenceFactor(def)
        var a = att.mass * af, d = def.mass * df
        if (a > d) return { win: true, left: Math.max(1, Math.ceil((a - d) / af)), defLeft: 0 }
        return { win: false, left: 0, defLeft: a === d ? 0 : Math.max(1, Math.ceil((d - a) / df)) }
    }

    // Everything the unit standing on `from` may do right now.
    function actions(g, from) {
        var u = from.unit
        if (!u || u.core || u.acted || u.owner === 2) return []
        var list = []
        g.tiles.forEach(function(t) {
            var d = distance(from, t)
            if (d === 0) return
            if (d === 1) {
                if (!t.unit) list.push({ to: t.id, kind: 'move' })
                else if (t.unit.owner !== u.owner) list.push({ to: t.id, kind: 'attack' })
                else if (!t.unit.core && t.unit.mask === u.mask && t.unit.mass + u.mass <= C.maxValue) list.push({ to: t.id, kind: 'join' })
            }
        })
        return list
    }

    // Where the colony can drop a mushroom from the dish: its connected land and every hex beside it.
    function reach(g, p) {
        var net = network(g, p), out = {}
        g.tiles.forEach(function(t) { if (net[t.id] || neighbours(g, t).some(function(n) { return net[n.id] })) out[t.id] = true })
        return out
    }
    // Free soil is captured, a rival is attacked, an own mushroom of the same class adds the numbers up.
    function drops(g, p, tile) {
        if (!tile || tile.v < C.minPlant) return []
        var near = reach(g, p), list = []
        g.tiles.forEach(function(t) {
            if (!near[t.id]) return
            if (!t.unit) list.push({ to: t.id, kind: 'plant' })
            else if (t.unit.core) return   // a mother is reached only on foot, so the rival has a turn to defend
            else if (t.unit.owner !== p) list.push({ to: t.id, kind: 'attack' })
            else if ((t.unit.mask === tile.c || !tile.c) && t.unit.mass + tile.v <= C.maxValue) list.push({ to: t.id, kind: 'join' })
        })
        return list
    }

    function paintReason(g, p, cell) {
        var pl = g.players[p], tile = pl.cells[cell]
        if (!tile) return 'Здесь пусто'
        if (tile.v < C.minPaint) return 'Слишком молодой: краситель берёт с ' + C.minPaint
        if (petriDish.bits(tile.c).length > 1) return 'Гибрид уже не перекрасить'
        if (pl.paint < 1) return 'Пигмент кончился. Захвати клетку с колбой'
        return ''
    }

    function count(g, p) {
        return g.tiles.filter(function(t) { return t.owner === p }).length
    }

    function contamination(g) {
        var M = C.mold
        var fed = g.tiles.filter(function(t) { return (t.owner === 0 || t.owner === 1) && ['sugar', 'water', 'yeast'].indexOf(t.kind) >= 0 }).length
        return M.base + fed * M.perNutrient + (g.round >= M.lateRound ? M.lateExtra : 0)
    }

    window.petriRules = {
        distance: distance, neighbours: neighbours, income: income, land: land, gainText: gainText, heals: heals, healPower: healPower, network: network, duel: duel,
        actions: actions, reach: reach, drops: drops, paintReason: paintReason, count: count,
        contamination: contamination, defenceFactor: defenceFactor
    }
})()
