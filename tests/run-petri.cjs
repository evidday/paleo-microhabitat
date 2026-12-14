// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches]
globalThis.window = globalThis
var fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/advice.js', 'petri/bot.js', 'petri/journal.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, BLUE = C.SHIELD, RED = C.BRAWL, YELLOW = C.SPIT, COLD = 0, WARM = 1, HOT = 2, passed = 0, failed = 0, id = 5000
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function fresh(seed) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START'); return store.state.petri }
// Most checks need a whole ordinary turn, not the short opening one.
function start(seed) { var g = fresh(seed); g.players[0].moves = C.moves; return g }
function row(list) { var cells = list.map(function(t) { return t && { id: ++id, v: t[0], c: t[1] } }); while (cells.length < 16) cells.push(null); return cells }
function colony(g, tile, owner, items) { var t = g.tiles[tile]; t.owner = owner; t.food = null; t.mold = 0; t.unit = { id: ++id, owner: owner, items: items.map(function(m) { return { v: m[0], c: m[1] } }), core: false } }
function puddle(g, tile, need) { var t = g.tiles[tile]; t.owner = -1; t.mold = 0; t.unit = null; t.food = { id: ++id, need: need } }
function rotten(g, tile, n) { var t = g.tiles[tile]; t.owner = -1; t.food = t.unit = null; t.mold = n }
function plain(g) { R.soil(g).forEach(function(t) { puddle(g, t.id, 40) }) }
function filled(pl) { return pl.cells.filter(Boolean).length }
function plant(cells, tile) { store.dispatch('P_PLANT', { cells: cells, tile: tile }) }

// --- my dish: 2048
var s = D.slide(row([[2, 0], [2, RED], [4, BLUE], null]), 'left', YELLOW)
ok(s.cells[0].v === 4 && s.cells[0].c === YELLOW && s.cells[1].v === 4 && s.cells[1].c === BLUE && !s.cells[2], 'Equal numbers of any colour fuse once and take the colour of the dish')
ok(D.slide(row([[2, 0], [2, 0], [2, 0], [2, 0]]), 'right', RED).cells[3].v === 4, 'Slides towards the chosen wall')
ok(!D.slide(row([[2, 0], [4, 0], [2, 0], [4, 0]]), 'left', RED).changed, 'Different numbers never fuse')
ok(!D.canMerge({ v: C.maxValue, c: RED }, { v: C.maxValue, c: RED }), 'The top rank does not fuse further')
var g = fresh(1), me = g.players[0]
ok(filled(me) === 2 && me.moves === C.opening[0] && me.cells.every(function(c) { return !c || c.c === 0 }), 'The dish starts with two grey mushrooms and a short opening turn')
me.moves = 5; me.cells = row([[2, 0], [4, 0], null]); store.dispatch('P_SLIDE', { dir: 'down' })
ok(filled(me) === 2 + C.sprouts, 'A push lets a new one sprout')
me.moves = C.moves; me.cells = row([[2, 0], [2, 0]]); store.dispatch('P_SLIDE', { dir: 'left' })
ok(filled(me) === 1 + C.sprouts + C.spores && me.moves === C.moves - 1, 'A push costs a move, and a fusion throws spores')
me.cells = row([[2, 0]]); store.dispatch('P_SLIDE', { dir: 'left' })
ok(filled(me) === 1 && me.moves === C.moves - 1, 'A push that moves nothing costs nothing')
me.cells = row([2, 4, 2, 4, 8, 16, 8, 16, 2, 4, 2, 4, 8, 16, 8, 16].map(function(v) { return [v, 0] })); store.dispatch('P_SLIDE', { dir: 'up' })
ok(me.moves === C.moves - 2 && g.events[g.events.length - 1].gone.length === 2, 'A jammed dish throws the two smallest out and goes on')
store.dispatch('P_WARM', { mark: HOT })
ok(me.heat === HOT && me.moves === C.moves - 3 && g.heat === WARM, 'The own thermostat costs a move and leaves the shared one alone')
me.cells = row([[8, 0], [8, BLUE]]); store.dispatch('P_SLIDE', { dir: 'left' })
ok(me.cells[0].v === 16 && me.cells[0].c === RED && me.best === 16, 'At 40 degrees the fused ones are red')
me.moves = 1; store.dispatch('P_WARM', { mark: HOT }); ok(me.moves === 1, 'Turning to the same mark costs nothing')

// --- the shared dish
g = start(2); me = g.players[0]
ok(g.tiles.length === 19 && R.soil(g).length === 17 && g.tiles.every(function(t) { var m = g.tiles[R.mirror(t.id)]; return Math.abs(t.x + m.x) < 1e-9 && Math.abs(t.z + m.z) < 1e-9 && (!t.food || t.food.need === m.food.need) }), 'Nineteen mirrored cells, the same numbers for both sides')
ok(R.soil(g).filter(function(t) { return t.food }).length === 16 && g.tiles[9].mold === C.moldStart, 'Sixteen puddles and mold in the middle')
var a = R.near(17)[0], far = R.near(1)[0]
plain(g); puddle(g, a, 14); puddle(g, far, 4); g.tiles[9].food = null; g.tiles[9].mold = 48
me.cells = row([[8, 0], [4, 0], [2, 0], [2, 0], [16, 0]])
plant([1], far); ok(!g.tiles[far].unit && me.cells[1], 'A far cell is out of reach')
plant([1, 2, 3], a); ok(!g.tiles[a].unit && me.cells[1], 'A sum that is not enough is refused and not spent')
plant([0, 0], a); ok(!g.tiles[a].unit, 'One mushroom cannot be counted twice')
plant([0, 1, 2, 3], a); ok(!g.tiles[a].unit, 'Four do not fit')
plant([0, 1, 2], a)
ok(g.tiles[a].owner === 0 && R.number(g, g.tiles[a]) === 14 && !g.tiles[a].food && !me.cells[0] && me.moves === C.moves && me.exact === 1, 'An exact sum takes the cell for free')
puddle(g, a, 14); me.cells = row([[16, 0]]); plant([0], a)
ok(R.number(g, g.tiles[a]) === 16 && me.moves === C.moves - 1 && me.exact === 1, 'A bigger sum costs a move and stays whole')
me.cells = row([[8, 0], [2, 0], [2, 0]]); plant([0], a)
ok(R.number(g, g.tiles[a]) === 24 && g.tiles[a].unit.items.length === 2, 'An own cell can be strengthened')
plant([1, 2], a); ok(g.tiles[a].unit.items.length === 2, 'but holds only three')
ok(R.soil(g).filter(function(t) { return t.food }).length === 15, 'Nutrients never come back')

// --- temperature doubles one colour
g = start(3); me = g.players[0]; plain(g); colony(g, a, 1, [[8, BLUE], [4, 0]]); me.cells = row([[8, YELLOW], [2, 0], [4, 0]])
ok(R.number(g, g.tiles[a]) === 12 && R.number(g, g.tiles[a], COLD) === 20, 'The number on a cell follows the thermostat')
me.cells = row([[8, 0], [4, 0]]); plant([0, 1], a); ok(g.tiles[a].owner === 1 && me.cells[0], 'An equal sum does not beat a colony')
me.cells = row([[8, YELLOW]])
var v = petriAdvice.verdicts(g, 0, [me.cells[0]]).find(function(x) { return x.tile === a })
ok(v.text === '16 > 12' && petriAdvice.spell([{ v: 8, c: YELLOW }, { v: 4, c: 0 }], WARM) === '8×2 + 4', 'The verdict and the sum show the doubling')
store.dispatch('P_HEAT', { mark: COLD }); plant([0], a)
ok(g.heat === COLD && g.tiles[a].owner === 1 && me.moves === C.moves - 1, 'In the cold the same attack is hopeless')
store.dispatch('P_HEAT', { mark: WARM }); plant([0], a)
ok(g.tiles[a].owner === 0 && R.number(g, g.tiles[a]) === 16 && me.kills === 1 && me.moves === C.moves - 3, 'The bigger sum wins and stays whole')

// --- mold
g = start(4); me = g.players[0]; plain(g); rotten(g, 9, 12); var low = R.near(9)[2]; puddle(g, low, 16)
ok(R.creep(g, COLD).length === 0 && R.creep(g, WARM).length === 1 && R.creep(g, HOT).length === 2, 'It sleeps in the cold and runs in the heat')
ok(R.creep(g)[0].to === low, 'It goes to the neighbour with the smallest number')
colony(g, low, 0, [[4, RED]]); store.dispatch('P_END')
ok(g.tiles[low].mold === 4 && g.tiles[low].owner === -1 && g.active === 1, 'After a turn it takes the cell together with a weak colony')
store.dispatch('P_HEAT', { mark: COLD }); var before = R.moldy(g); store.dispatch('P_END'); ok(R.moldy(g) === before, 'In the cold it stays where it is')
rotten(g, a, 12); me.cells = row([[8, 0], [4, 0]]); plant([0, 1], a)
ok(!g.tiles[a].mold && g.tiles[a].owner === 0 && me.cleaned === 1 && me.moves === C.moves, 'Mold is dissolved by its number')
plain(g); puddle(g, 5, 72); store.dispatch('P_HEAT', { mark: WARM }); store.dispatch('P_END'); ok(g.tiles[5].mold === 72, 'When all of it is gone, the biggest puddle goes bad')
g = start(5); plain(g); R.soil(g).slice(0, C.moldLimit - 1).forEach(function(t) { rotten(g, t.id, 10) }); store.dispatch('P_END')
ok(g.phase === 'over' && g.winner === 2 && g.cause === 'mold', 'Too much mold beats both')

// --- the end
g = start(6); plain(g); me = g.players[0]
R.soil(g).filter(function(t) { return t.id !== a }).slice(-(C.goal - 1)).forEach(function(t) { colony(g, t.id, 0, [[8, 0]]) }); puddle(g, a, 16); me.cells = row([[16, 0]]); plant([0], a)
ok(g.phase === 'over' && g.winner === 0 && g.cause === 'land', 'The goal ends the match at once')
g = start(6); plain(g); g.round = C.maxRounds; g.active = 1; g.heat = COLD; colony(g, a, 1, [[8, 0]]); store.dispatch('P_END')
ok(g.phase === 'over' && g.winner === 1 && g.cause === 'time' && g.log.length > 1, 'After the last round more cells win')
g = start(6); g.heat = COLD; store.dispatch('P_END'); ok(g.players[1].moves === C.opening[1] && g.players[0].moves === 0, 'The second player gets a longer opening')
store.dispatch('P_END'); store.dispatch('P_END'); ok(g.players[1].moves === C.moves && g.round === 2, 'and then everybody has the same')
g.players[1].moves = 0; var still = JSON.stringify(g); store.dispatch('P_SLIDE', { dir: 'left' }); store.dispatch('P_HEAT', { mark: HOT }); store.dispatch('P_WARM', { mark: HOT }); plant([0], a)
ok(JSON.stringify(store.state.petri) === still, 'Without moves nothing can be done')

// --- the arena tells the truth
var honest = 0, fights = 0
;[BLUE, RED, YELLOW, 0].forEach(function(x) { [BLUE, RED, YELLOW, 0].forEach(function(y) { [COLD, WARM, HOT].forEach(function(heat) { [[[8], [2]], [[8, 8], [8, 4]], [[16, 4, 2], [8, 8, 4]], [[32], [8, 8, 8]], [[32, 32, 16], [32, 32, 8]], [[64, 2], [2]]].forEach(function(m) {
    function side(list, c) { return list.map(function(n, i) { return { v: n, c: i ? 0 : c } }) }
    var one = side(m[0], x), two = side(m[1], y), p = R.total(one, heat), q = R.total(two, heat)
    if (p <= q) return
    fights++
    if (petriBattle.fight(petriBattle.muster(0, one, 1, two, heat), petriBattle.power(p, q)).winner === 0) honest++
}) }) }) })
ok(honest === fights && fights > 150, 'The shown fight always ends as the rules say (' + honest + '/' + fights + ')')

// --- architecture
fs.readdirSync(path.join(src, 'petri')).filter(function(f) { return /\.js$/.test(f) }).forEach(function(f) {
    var text = fs.readFileSync(path.join(src, 'petri', f), 'utf8')
    ok(text.indexOf('Math.random') < 0 && !/^\s*(import|export)\s/m.test(text) && (f === 'main.js' || text.indexOf('Date.now') < 0), f + ': no random, no modules, no clock')
})

// --- matches; `habit` breaks one habit of one bot to see whether the decision matters
function play(seed, side, habit) {
    fresh(seed)
    var guard = 0
    while (store.state.petri.phase === 'play' && guard++ < 6000) {
        var st = store.state.petri, mine = side === 2 || st.active === side, a = petriBot.choose(st, mine ? habit : null), was = st.eventId
        if (mine && habit && habit.push && a.type === 'P_SLIDE') a = { type: 'P_SLIDE', dir: habit.push(st.players[st.active].cells, guard) }
        store.dispatch(a.type, a)
        if (store.state.petri.eventId === was && a.type !== 'P_END') { idle++; break }
        if (petriAdvice.next(store.state.petri, st.active).text === undefined) idle++
    }
    return store.state.petri
}
function able(cells) { return D.DIRS.filter(function(d) { return !cells.some(Boolean) || D.slide(cells, d, 0).changed || D.jammed(cells) }) }
function anyhow(cells, n) { var list = able(cells); return list[n * 7 % list.length] }
function apart(cells) { return able(cells).sort(function(a, b) { return D.slide(cells, a, 0).merges.length - D.slide(cells, b, 0).merges.length })[0] }
var matches = Number(process.argv[2]) || 200, wins = [0, 0, 0, 0], rounds = [], causes = {}, stuck = 0, idle = 0, heats = [0, 0, 0]
for (var seed = 1; seed <= matches; seed++) {
    g = play(seed)
    if (g.phase !== 'over') { stuck++; continue }
    wins[g.winner < 0 ? 3 : g.winner]++
    rounds.push(g.round); causes[g.cause] = (causes[g.cause] || 0) + 1; heats[g.heat]++
    if (seed <= 10) {
        ok(petriJournal.chart(g, ['a', 'b']).indexOf('NaN') < 0, 'The journal draws match ' + seed)
        var end = JSON.stringify(g), history = JSON.parse(JSON.stringify(store.history))
        store.clearAll(); store.resetState(seed); petriSystem.init()
        history.forEach(function(h) { store.dispatch(h.type, h.payload) })
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
ok(stuck === 0 && idle === 0, 'Every match ends and the bot never wastes an action (' + stuck + ' stuck, ' + idle + ' idle)')
ok(Math.abs(wins[0] - wins[1]) < matches * 0.2, 'The first and the second player are close (' + wins.join('/') + ')')
ok(heats.every(function(n) { return n > matches * 0.08 }), 'All three temperatures are in use (' + heats.join('/') + ')')
rounds.sort(function(a, b) { return a - b })
console.log('matches', matches, 'wins first/second/mold/draw', wins.join('/'), 'rounds min/median/max', rounds[0], rounds[rounds.length >> 1], rounds[rounds.length - 1], 'ends', JSON.stringify(causes))
;[['never fights', { calm: 1 }, 0.7], ['never touches the shared thermostat', { stiff: 1 }, 0.7], ['plants anywhere', { wild: 1 }, 0.7], ['avoids fusing in the own dish', { push: apart }, 0.6], ['pushes the own dish anyhow', { push: anyhow }, 0.5], ['never touches the own thermostat', { tepid: 1 }, -1], ['ignores exact sums', { blunt: 1 }, -1], ['ignores mold', { dirty: 1 }, 0], ['is the first rival of a newcomer', { wild: 1, stiff: 1 }, 0.7]].forEach(function(x) {
    var won = 0, lost = 0
    for (var i = 1; i <= matches; i++) { var w = play(i, i % 2, x[1]).winner; if (w === 1 - i % 2) won++; else if (w === i % 2) lost++ }
    console.log('  a bot that ' + x[0] + ' wins ' + lost + ', loses ' + won + ', neither ' + (matches - won - lost))
    // An exact sum is a pleasant bonus and yellow is as good as any other colour: measured, not required.
    if (x[2] >= 0) ok(won > lost && won > matches * x[2], 'The decision matters: a bot that ' + x[0])
})
var eaten = 0
for (seed = 1; seed <= matches; seed++) if (play(seed, 2, { dirty: 1 }).winner === 2) eaten++
console.log('  both ignore mold: it wins ' + eaten + ' of ' + matches)
ok(eaten > matches * 0.5, 'Mold wins when nobody cares')
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
