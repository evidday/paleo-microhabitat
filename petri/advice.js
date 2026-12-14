// Reads the position for the player: what can be done now and what is worth trying. Never writes state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules
    var DYE = ['синими', 'жёлтыми', 'красными'], HUE = ['синие', 'жёлтые', 'красные']

    // 8×2 + 4: a mushroom in the colour of the shared dish counts twice.
    function spell(list, heat) { return list.map(function(c) { return c.v + (R.worth(c, heat) > c.v ? '×' + C.double : '') }).join(' + ') }

    // The verdict over every cell in reach while mushrooms are in hand. An empty text means "enough": the bold frame says it.
    function verdicts(g, p, list) {
        return R.soil(g).filter(function(t) { return R.open(g, p, t) }).map(function(t) {
            var what = R.deed(g, p, list, t), sum = R.total(list, g.heat), n = R.number(g, t), text
            if (t.owner === p) text = what ? n + ' + ' + sum + ' = ' + (n + sum) : ''
            else if (t.unit) text = what ? sum + ' > ' + n : 'больше ' + n
            else text = !what ? 'ещё ' + (n - sum) : R.exact(g, list, t) ? 'ровно!' : ''
            return { tile: t.id, what: what, text: text }
        })
    }
    // Every cell in reach that is not mine yet.
    function open(g, p) {
        return g.players[p].moves < 1 ? [] : R.soil(g).filter(function(t) { return t.owner !== p && R.open(g, p, t) }).map(function(t) { return t.id })
    }

    // One sensible thing to do now, in words and as a gesture. `quiz` is the same without the answer.
    function next(g, p) {
        var pl = g.players[p], a = petriBot.choose(g)
        if (a.type === 'P_HEAT') return { kind: 'heat', mark: a.mark, text: 'Поставь общую чашку на ' + C.degrees[a.mark] + '°: ' + HUE[a.mark] + ' станут вдвое сильнее' }
        if (a.type === 'P_WARM') return { kind: 'warm', mark: a.mark, text: 'Поставь свою чашку на ' + C.degrees[a.mark] + '°: сросшиеся станут ' + DYE[a.mark] }
        if (a.type === 'P_SLIDE') return { kind: 'slide', dir: a.dir, text: 'Сдвинь свою чашку: чем больше сращиваний, тем больше новых грибов', quiz: 'Сдвигай чашку: чем больше сращиваний, тем лучше' }
        if (a.type !== 'P_PLANT') return { kind: 'end', text: '' }
        var t = g.tiles[a.tile], list = a.cells.map(function(i) { return pl.cells[i] }), what = R.deed(g, p, list, t), n = R.number(g, t)
        var task = what === 'attack' ? 'Выгони чужих: собери больше ' + n : what === 'clean' ? 'Раствори плесень: собери ' + n : what === 'add' ? 'Усиль свою клетку' : 'Займи клетку: собери ' + n
        return { kind: 'plant', cue: { path: a.cells.map(function(i) { return { zone: 'dish', id: i } }).concat({ zone: 'field', id: a.tile }) }, text: task + '. Вот так: ' + spell(list, g.heat), quiz: task }
    }

    window.petriAdvice = { verdicts: verdicts, open: open, next: next, spell: spell, DYE: DYE, HUE: HUE }
})()
