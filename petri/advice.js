// Reads the position for the player: what can be done now and what is worth trying. Never writes state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules
    var NAMES = { catalyst: 'Катализатор', scalpel: 'Скальпель', pipette: 'Пипетка', tonic: 'Стимулятор' }
    var HELP = { catalyst: 'удваивает гриб', scalpel: 'режет гриб пополам', pipette: 'капает гриб 8', tonic: 'отряд сильнее в полтора раза' }
    var HEAT = ['холод: защита крепче, плесень спит', 'ровно', 'жара: нападать легче, плесень бежит']

    function spell(list) { return list.map(function(c) { return c.v }).join(' + ') }

    // The verdict over every cell in reach while mushrooms are in hand. An empty text means "enough": the bold frame says it.
    function verdicts(g, p, list) {
        return R.soil(g).filter(function(t) { return R.open(g, p, t) }).map(function(t) {
            var what = R.deed(g, p, list, t), sum = R.total(list), n = R.number(g, t), text
            if (t.owner === p) text = 'в защиту'
            else if (t.unit) text = sum + ' против ' + n
            else text = what ? '' : sum * C.edge >= n ? 'в жару хватит' : 'ещё ' + (n - sum)
            return { tile: t.id, what: what, text: text, hot: !what && !t.unit && t.owner !== p && sum * C.edge >= n }
        })
    }
    // Every cell a squad may go to.
    function open(g, p) {
        return g.players[p].sealed ? [] : R.soil(g).filter(function(t) { return R.open(g, p, t) && t.owner !== p }).map(function(t) { return t.id })
    }

    // One sensible thing to do now, in words and as a gesture. `quiz` is the same without the answer.
    function next(g, p) {
        var pl = g.players[p], a = petriBot.choose(g)
        if (a.type === 'P_USE') return { kind: 'use', item: a.item, text: NAMES[pl.items[a.item]] + ': ' + HELP[pl.items[a.item]] + '. Нажми на него', quiz: 'Реактивы на полке помогают, нажми на любой' }
        if (a.type === 'P_SLIDE') return { kind: 'slide', dir: a.dir, text: 'Смахни чашку: одинаковые числа срастутся. Сдвигов: ' + pl.moves, quiz: 'Копи числа: сдвигов ' + pl.moves }
        var first = a.steps.find(function(s) { return s.cells }), heat = a.steps.find(function(s) { return s.mark !== undefined })
        if (!first) return { kind: 'order', text: heat ? 'Можно повернуть общий градусник и отправить план' : 'Сдвиги кончились. Отправь план, даже пустой' }
        var t = g.tiles[first.tile], list = first.cells.map(function(i) { return pl.cells[i] }), n = R.number(g, t)
        var task = t.owner === p ? 'Укрепи свою клетку' : t.unit ? 'Нападай: у соседа ' + n : t.mold ? 'Раствори плесень: нужно ' + n : 'Займи клетку: нужно ' + n
        return { kind: 'order', cue: { path: first.cells.map(function(i) { return { zone: 'dish', id: i } }).concat({ zone: 'field', id: first.tile }) }, text: task + '. Вот так: ' + spell(list) + (heat ? '. И подумай о градуснике' : ''), quiz: 'План: до ' + C.steps + ' шагов, походы и градусник' }
    }

    window.petriAdvice = { verdicts: verdicts, open: open, next: next, spell: spell, NAMES: NAMES, HELP: HELP, HEAT: HEAT }
})()
