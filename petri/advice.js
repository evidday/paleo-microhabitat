// Reads the position for the player: what can be done now and what is worth trying. Never writes state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish

    function prize(t) { return t.kind === 'beads' ? R.beadText(t.amount) : t.kind === 'bite' ? 'укус −' + t.amount : 'гриб ' + t.amount }

    // The verdict over every place while a mushroom is in hand.
    function verdicts(g, p, c) {
        return R.places(g).map(function(t) {
            var what = R.deed(p, c, t), foe = t.unit && t.unit.owner !== p
            return { tile: t.id, what: what, text: what === 'attack' ? 'побьёт' : what === 'put' ? 'встать' : what === 'merge' ? 'срастить' : what === 'swap' ? 'поменять' : foe ? 'нужен ' + R.need(c.c, t.unit) : 'твой' }
        })
    }
    // Every place where something can be done with what lies in the dish.
    function open(g, p) {
        if (g.players[p].sent >= C.plants) return []
        return R.places(g).filter(function(t) { return g.players[p].cells.some(function(c) { return c && R.deed(p, c, t) }) }).map(function(t) { return t.id })
    }

    // One sensible thing to do now, in words and as a gesture.
    function next(g, p) {
        var a = petriBot.choose(g), t, c
        if (a.type === 'P_SLIDE') return { kind: 'slide', dir: a.dir, text: 'Сдвинь чашку: одинаковые срастутся' }
        if (a.type === 'P_ROLL') return { kind: 'roll', text: 'Роллни: выпадут ' + C.rollSize + ' гриба' }
        if (a.type === 'P_END') return { kind: 'end', text: g.players[p].sent ? 'Готово. Жми стрелку' : 'Бить нечем. Копи и жми стрелку' }
        t = g.tiles[a.tile]; c = g.players[p].cells[a.cell]
        var what = R.deed(p, c, t)
        return {
            kind: 'plant', cue: { from: { zone: 'dish', id: a.cell }, to: { zone: 'field', id: a.tile } },
            text: what === 'attack' ? 'С кем драться? ' + (c.v < t.unit.mass * 2 ? 'Козырь ' : 'Твой ') + c.v + ' побьёт ' + t.unit.mass : what === 'put' ? 'Выбери место. Удержишь, получишь награду' : 'Своего можно усилить'
        }
    }

    window.petriAdvice = { prize: prize, verdicts: verdicts, open: open, next: next }
})()
