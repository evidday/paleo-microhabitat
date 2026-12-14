// Reads the position for the player: what can be done now and what is worth trying. Never writes state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules

    function spell(list) { return list.map(function(c) { return c.v }).join(' + ') }

    // The verdict over every cell in reach while mushrooms are in hand. An empty text means "enough": the green frame says it.
    function verdicts(g, p, list) {
        return R.soil(g).filter(function(t) { return R.open(g, p, t) && R.number(t) }).map(function(t) {
            var what = R.deed(g, p, list, t), sum = R.total(list), own = t.unit && t.unit.owner === p, best = false, text
            if (own) sum += t.unit.mass
            if (t.unit && !own) { best = !!what; text = what ? sum + ' − ' + t.unit.mass + ' = ' + (sum - t.unit.mass) : 'больше ' + t.unit.mass }
            else if (t.mold) { best = !!what; text = what ? '' : 'ещё ' + (t.mold - sum) }
            else if (sum < t.food.need) text = 'ещё ' + (t.food.need - sum)
            else if (!what) text = 'тут уже трое'
            else { best = true; text = sum === t.food.need ? 'ровно! ×' + C.exact : '' }
            return { tile: t.id, what: what, best: best, text: text }
        })
    }
    // Every cell in reach that has a number on it.
    function open(g, p) {
        return g.players[p].sent >= C.throws ? [] : R.soil(g).filter(function(t) { return R.open(g, p, t) && R.number(t) && !(t.unit && t.unit.owner === p) }).map(function(t) { return t.id })
    }

    // One sensible thing to do now, in words and as a gesture. `quiz` is the same without the answer.
    function next(g, p) {
        var pl = g.players[p], a = pl.sent >= C.throws ? { type: 'P_END' } : petriBot.choose(g)
        if (a.type === 'P_HEAT') return { kind: 'heat', text: a.by < 0 ? 'Охлади общую чашку: плесень уснёт на круг' : 'Подогрей общую чашку: капель станет больше' }
        if (a.type === 'P_WARM') return { kind: 'roll', text: 'Роллни: вырастут ' + C.rollSize + ' гриба' }
        if (a.type === 'P_SLIDE') return { kind: 'slide', dir: a.dir, text: 'Сдвинь чашку: одинаковые срастутся' }
        if (a.type === 'P_ROLL') return { kind: 'roll', text: 'Роллни: вырастут ' + C.rollSize + ' гриба' }
        if (a.type === 'P_END') return { kind: 'end', text: pl.sent >= C.throws ? 'Ход сделан. Жми «Готово»' : 'Сажать больше нечего. Жми «Готово»' }
        var t = g.tiles[a.tile], list = a.cells.map(function(i) { return pl.cells[i] }), what = R.deed(g, p, list, t), n = R.number(t)
        var task = what === 'attack' ? 'Выгони чужую колонию: нужно больше ' + n : what === 'clean' ? 'Раствори плесень: нужно ' + n : 'Посади колонию: собери ' + (what === 'add' ? t.food.need - n : t.food.need)
        return { kind: 'plant', cue: { path: a.cells.map(function(i) { return { zone: 'dish', id: i } }).concat({ zone: 'field', id: a.tile }) }, text: task + '. Вот так: ' + spell(list), quiz: task }
    }

    window.petriAdvice = { verdicts: verdicts, open: open, next: next, spell: spell }
})()
