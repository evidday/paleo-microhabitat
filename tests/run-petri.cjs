// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches]
globalThis.window = globalThis
var path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/advice.js', 'petri/bot.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, S = C.SHIELD, B = C.BRAWL, P = C.SPIT, passed = 0, failed = 0, id = 5000
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function start(seed) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START'); return store.state.petri }
function row(list) { var cells = list.map(function(t) { return t && { id: ++id, v: t[0], c: t[1] } }); while (cells.length < 16) cells.push(null); return cells }
function unit(owner, mask, mass) { return { id: ++id, owner: owner, mask: mask, mass: mass, items: [{ v: mass, c: mask }], core: false } }
function puddle(g, tile, kind, need, count) { g.tiles[tile].food = { id: ++id, kind: kind, need: need, count: count, life: C.fresh } }
function clear(g) { g.tiles.forEach(function(t) { t.food = null; t.mold = 0; if (t.kind === 'soil') { t.unit = null; t.owner = -1 } }); g.creep = []; g.twins = [] }
function next() { store.dispatch('P_END'); store.dispatch('P_END') }
function filled(pl) { return pl.cells.filter(Boolean).length }

// --- dish: merging
var s = D.slide(row([[2, B], [2, B], [4, B], null]), 'left')
ok(s.cells[0].v === 4 && s.cells[1].v === 4 && !s.cells[2], 'A push merges each pair once')
ok(D.slide(row([[2, B], [2, B], [2, B], [2, B]]), 'right').cells[3].v === 4, 'Slides towards the chosen wall')
ok([2, 8, 16].every(function(v) { return !D.slide(row([[v, B], [v, P]]), 'left').changed }), 'Different colours do not merge while small')
s = D.slide(row([[32, B], [32, P]]), 'left')
ok(s.cells[0].v === 64 && s.cells[0].c === (B | P) && s.merges[0].hybrid, '32 + 32 of different colours make a hybrid')
ok(!D.canMerge({ v: C.maxValue, c: B }, { v: C.maxValue, c: B }), 'Top rank does not merge further')
ok(D.path(row([[2, B], null, null, null, null, [2, B]]), 3).length === 2 && D.path(row([[2, B], [4, B]]), 3) === null, 'The shortest way to a merge is found')

// --- roll
var g = start(1), me = g.players[0]
ok(!filled(me) && me.rolls === C.startRolls, 'The dish starts empty, with rolls')
store.dispatch('P_ROLL'); store.dispatch('P_ROLL')
ok(filled(me) === 6 && me.rolls === C.startRolls - 2, 'A roll gives three mushrooms')
store.dispatch('P_SLIDE', { dir: 'left' })
ok(me.rolls === C.startRolls - 2 && filled(me) <= 6, 'Pushing the dish is free and adds nothing')
me.cells = row([2, 4, 8, 16, 32, 64, 128, 256, 2, 4, 8, 16, 32, 64, 128].map(function(v) { return [v, B] })); me.rolls = 1
store.dispatch('P_ROLL')
ok(filled(me) === 16 && !me.rolls && me.cells.some(function(c) { return c.v === 256 }), 'A crowded dish lets the smallest go')
me.cells = row([]); store.dispatch('P_ROLL')
ok(!filled(me), 'No rolls left, nothing grows')
var loved = [0, 0, 0]
for (var mark = 0; mark < 3; mark++) {
    store.dispatch('P_WARM', { mark: mark })
    for (var n = 0; n < 60; n++) { me.cells = row([]); me.rolls = 1; store.dispatch('P_ROLL'); loved[mark] += me.cells.filter(function(c) { return c && c.c === C.strains[mark] }).length }
}
ok(loved.every(function(v) { return v > 80 && v < 120 }) && me.sent === 0, 'Every mark of the own thermostat has its strain, for free (' + loved.join(' ') + ' of 180)')

// --- the shared dish
g = start(2); me = g.players[0]
ok(g.tiles.length === 19 && R.soil(g).length === 17 && g.tiles.every(function(t) { var m = g.tiles[R.mirror(t.id)]; return Math.abs(t.x + m.x) < 1e-9 && Math.abs(t.z + m.z) < 1e-9 }), 'Nineteen mirrored cells, two of them are mothers')
var foods = g.tiles.filter(function(t) { return t.food })
ok(foods.length === 6 && foods.some(function(t) { return R.open(g, 0, t) }) && foods.some(function(t) { return R.open(g, 1, t) }), 'Both sides start with nutrients in reach')
clear(g)
var a = R.near(17)[0], far = 9
puddle(g, a, 'grow', 14, 2); puddle(g, far, 'grow', 4, 1)
me.cells = row([[8, B], [4, B], [2, S], [2, P], [16, B]])
store.dispatch('P_PLANT', { cells: [1], tile: far }); ok(!g.tiles[far].unit && me.cells[1], 'A far cell is out of reach')
store.dispatch('P_PLANT', { cells: [1, 2, 3], tile: a }); ok(!g.tiles[a].unit, 'Three mushrooms that are not enough are refused')
store.dispatch('P_PLANT', { cells: [0, 0], tile: a }); ok(!g.tiles[a].unit, 'One mushroom cannot be counted twice')
store.dispatch('P_PLANT', { cells: [0, 1, 2], tile: a })
ok(g.tiles[a].unit.mass === 14 && !me.cells[0] && me.sent === 1, 'Three mushrooms add up')
next()
ok(R.mother(g, 0).mass === 4 && g.tiles[a].owner === 0 && !g.tiles[a].unit && me.exact === 1, 'An exact sum eats a double portion and leaves the land')
clear(g); puddle(g, a, 'grow', 14, 2); me.cells = row([[16, B]]); store.dispatch('P_PLANT', { cells: [0], tile: a }); next()
ok(R.mother(g, 0).mass === 6, 'Leftovers give the plain portion')
clear(g); puddle(g, a, 'rolls', 6, 2); me.cells = row([[2, B], [2, S], [2, P]]); me.rolls = 0; store.dispatch('P_PLANT', { cells: [0, 1, 2], tile: a }); next()
ok(me.rolls === C.income + 4 + C.salad, 'Golden spores and three colours give rolls')

// --- fights
clear(g); puddle(g, a, 'grow', 6, 1); g.tiles[a].unit = unit(1, S, 10); me.cells = row([[8, B], [2, B], [16, P]]); me.sent = 0
store.dispatch('P_PLANT', { cells: [0, 1], tile: a }); ok(g.tiles[a].unit.owner === 1 && me.cells[0], 'An equal sum does not win and is not spent')
var v = petriAdvice.verdicts(g, 0, [{ v: 16, c: P }]).find(function(x) { return x.tile === a })
ok(v.text === '16 − 10 = 6', 'The verdict shows the subtraction')
store.dispatch('P_PLANT', { cells: [2], tile: a })
ok(g.tiles[a].unit.owner === 0 && g.tiles[a].unit.mass === 6 && me.kills === 1, 'The bigger sum wins and keeps the difference')
var honest = 0, fights = 0
;[S, B, P, B | P].forEach(function(x) { [S, B, P, 0].forEach(function(y) { [[4, 2], [6, 4], [16, 14], [32, 10], [50, 48], [100, 6]].forEach(function(m) {
    fights++
    var foe = y ? unit(1, y, m[1]) : { id: -2, owner: 2, mask: 0, mass: m[1] }
    if (petriBattle.fight(petriBattle.muster(unit(0, x, m[0]), foe, { id: 1 }), petriBattle.power(m[0], m[1])).winner === 0) honest++
}) }) })
ok(honest === fights, 'The shown fight always ends as the rules say (' + honest + '/' + fights + ')')

// --- mold
clear(g); puddle(g, far, 'grow', 12, 2); g.tiles[far].food.life = 1; next()
ok(g.tiles[far].mold === 12 && !g.tiles[far].food && g.creep.length > 0, 'Nutrients that nobody took turn into mold')
var to = R.creeping(g)[0].to; g.tiles[to].owner = 0; next()
ok(g.tiles[to].mold > 0 && g.tiles[to].owner === -1, 'Mold goes where it was reaching and takes the land')
clear(g); g.tiles[a].mold = 12; me.cells = row([[8, B], [8, S]]); me.sent = 0; var big = R.mother(g, 0).mass
store.dispatch('P_PLANT', { cells: [0], tile: a }); ok(g.tiles[a].mold === 12, 'A small sum does not dissolve it')
store.dispatch('P_PLANT', { cells: [0, 1], tile: a })
ok(!g.tiles[a].mold && g.tiles[a].owner === 0 && R.mother(g, 0).mass === big + C.cleanGrow, 'Dissolved mold becomes land and feeds the mother')
clear(g); R.soil(g).slice(0, C.moldLimit - 1).forEach(function(t) { t.mold = 4 }); g.creep = R.creep(g, function() { return 0 }); next()
ok(g.phase === 'over' && g.winner === 2 && g.cause === 'mold', 'Too much mold beats both')

// --- the shared thermostat
g = start(5); me = g.players[0]; clear(g); puddle(g, far, 'grow', 12, 2); g.tiles[far].food.life = 1
ok(R.portion(g, g.tiles[far].food) === 2, 'Room temperature changes nothing')
store.dispatch('P_HEAT', { by: -1 })
ok(g.heat === 0 && me.sent === 1 && R.portion(g, g.tiles[far].food) === 1, 'Cold costs an action and makes portions smaller')
store.dispatch('P_HEAT', { by: -1 }); ok(g.heat === 0 && me.sent === 1, 'There is nothing colder')
next(); ok(g.tiles[far].food && g.tiles[far].food.life === 1 && g.heat === 1, 'In the cold nothing rots, and after a circle it is warm again')
g.tiles[far].food.life = 2; store.dispatch('P_HEAT', { by: 1 }); ok(R.portion(g, g.tiles[far].food) === 3, 'Heat makes portions bigger')
next(); ok(g.tiles[far].mold === 12, 'and rots them twice as fast')
g = start(4); g.round = C.maxRounds; g.active = 1; R.mother(g, 1).mass = 5
store.dispatch('P_END')
ok(g.phase === 'over' && g.winner === 1 && g.cause === 'time' && g.log.length > 1, 'After the last round the bigger mother wins')
require(path.join(src, 'petri/journal.js'))
ok(petriJournal.chart(g, ['a', 'b']).indexOf('NaN') < 0, 'The journal draws any match')

// --- matches; `habit` breaks one habit of the second bot to see whether the decision matters
function play(seed, side, habit) {
    start(seed)
    var guard = 0
    while (store.state.petri.phase === 'play' && guard++ < 6000) { var st = store.state.petri, a = petriBot.choose(st, st.active === side ? habit : null); store.dispatch(a.type, a) }
    return store.state.petri
}
var matches = Number(process.argv[2]) || 120, wins = [0, 0, 0, 0], rounds = [], causes = {}, stuck = 0, hybrids = 0
for (var seed = 1; seed <= matches; seed++) {
    g = play(seed)
    if (g.phase !== 'over') { stuck++; continue }
    wins[g.winner < 0 ? 3 : g.winner]++
    rounds.push(g.round); causes[g.cause] = (causes[g.cause] || 0) + 1
    if (Math.max(g.players[0].best, g.players[1].best) >= 64) hybrids++
    if (seed <= 10) {
        var end = JSON.stringify(g), history = JSON.parse(JSON.stringify(store.history))
        store.clearAll(); store.resetState(seed); petriSystem.init()
        history.forEach(function(h) { store.dispatch(h.type, h.payload) })
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
ok(stuck === 0, 'Every match ends (' + stuck + ' stuck)')
rounds.sort(function(a, b) { return a - b })
console.log('matches', matches, 'wins first/second/mold/draw', wins.join('/'), 'rounds min/median/max', rounds[0], rounds[rounds.length >> 1], rounds[rounds.length - 1], 'ends', JSON.stringify(causes), 'with 64+', hybrids)
;[['never merges', { lazy: 1 }, 0.7], ['never fights', { calm: 1 }, 0.7], ['takes only the spores', { only: 'rolls' }, 0.9], ['sits anywhere', { greedy: 1 }, 0.7], ['never touches the shared thermostat', { stiff: 1 }, 0.5], ['is the beginner rival', { greedy: 1, sloppy: 1 }, 0.7]].forEach(function(x) {
    var won = 0, n = Math.min(40, matches)
    for (var i = 1; i <= n; i++) if (play(i, i % 2, x[1]).winner === 1 - i % 2) won++
    console.log('  a rival that ' + x[0] + ' loses ' + won + ' of ' + n)
    ok(won > n * x[2], 'The decision matters: a rival that ' + x[0])
})
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
