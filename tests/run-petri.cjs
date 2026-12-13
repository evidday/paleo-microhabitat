// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches]
globalThis.window = globalThis
var path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/advice.js', 'petri/bot.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, passed = 0, failed = 0
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function start(seed) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START'); return store.state.petri }
function row(list) { var id = 0, cells = list.map(function(t) { return t && { id: ++id, v: t[0], c: t[1] } }); while (cells.length < 16) cells.push(null); return cells }
function unit(owner, mask, mass) { return { id: 900 + mass + mask, owner: owner, mask: mask, mass: mass, max: mass, core: false, acted: false } }
function clear(g) { g.tiles.forEach(function(t) { if (!t.unit || !t.unit.core) t.unit = null }) }

// --- dish
var s = D.slide(row([[2, 0], [2, 0], [4, 0], null]), 'left')
ok(s.cells[0].v === 4 && s.cells[1].v === 4 && !s.cells[2], 'A move merges each pair once')
ok(D.slide(row([[2, 0], [2, 0], [2, 0], [2, 0]]), 'right').cells[3].v === 4, 'Slides towards the chosen wall')
;[8, 16, 32].forEach(function(v) {
    var x = D.slide(row([[v, C.BRAWL], [v, C.SPIT]]), 'left')
    ok(!x.changed && x.blocked.length === 1, v + ' + ' + v + ' of different colours must not merge')
})
s = D.slide(row([[64, C.BRAWL], [64, C.SPIT]]), 'left')
ok(s.cells[0].v === 128 && s.cells[0].c === (C.BRAWL | C.SPIT) && s.merges[0].hybrid, '64 + 64 of different colours make a hybrid')
ok(D.slide(row([[16, C.HEAL], [16, 0]]), 'left').cells[0].c === C.HEAL, 'Grey takes the colour of its partner')
ok(!D.canMerge({ v: 256, c: 0 }, { v: 256, c: 0 }), 'Top rank does not merge further')

// --- painting and planting
var g = start(1)
g.players[0].cells = row([[4, 0], [8, 0], [16, C.SHIELD]])
store.dispatch('P_PAINT', { cell: 0, color: C.BRAWL })
ok(g.players[0].cells[0].c === 0 && g.players[0].paint === C.startPaint, 'Young spores ignore pigment and nothing is spent')
store.dispatch('P_PAINT', { cell: 1, color: C.BRAWL })
ok(g.players[0].cells[1].c === C.BRAWL && g.players[0].paint === C.startPaint - 1, 'Painting an 8 costs one drop')
store.dispatch('P_PLANT', { cell: 0, tile: R.neighbours(g, g.tiles[g.bases[0]])[0].id })
ok(g.players[0].cells[0] !== null, 'Spores below 8 cannot be planted')
var spot = R.neighbours(g, g.tiles[g.bases[0]])[0]
store.dispatch('P_PLANT', { cell: 2, tile: spot.id })
ok(spot.unit && spot.unit.mass === 16 && !g.players[0].cells[2] && spot.unit.acted, 'Planting moves the mushroom out of the dish')

// --- field
ok(R.duel(unit(0, 0, 16), unit(1, 0, 10)).left === 6, 'Bigger eats smaller and loses the same mass')
ok(R.duel(unit(0, C.BRAWL, 16), unit(1, 0, 20)).win, 'Brawler beats a slightly bigger grey')
ok(!R.duel(unit(0, 0, 20), unit(1, C.SHIELD, 16)).win, 'Shield holds against a slightly bigger grey')
g = start(2); clear(g)
var mid = g.tiles.find(function(t) { return !t.q && !t.r }), near = R.neighbours(g, mid)[0], far = g.tiles.find(function(t) { return R.distance(t, mid) === 2 })
function clash(a, b, helpA) {
    clear(g); mid.unit = unit(0, a[0], a[1]); near.unit = unit(b[2] || 1, b[0], b[1])
    if (helpA) { var side = R.neighbours(g, near).find(function(t) { return t !== mid && !t.unit && R.distance(t, mid) === 1 }); side.unit = unit(0, helpA[0], helpA[1]) }
    var list = petriBattle.muster(g, mid, near)
    return petriBattle.fight(list, petriBattle.power(g, list))
}
ok(clash([0, 32], [0, 16]).winner === 0 && clash([0, 16], [0, 32]).winner === 1, 'A bigger squad wins')
ok(clash([C.BRAWL, 16], [0, 16]).winner === 0, 'Brawlers beat equal greys')
ok(clash([0, 16], [C.SHIELD, 16]).winner === 1, 'Shields hold against equal greys')
ok(clash([0, 16], [0, 18, 2]).winner === 1 && clash([C.HEAL, 16], [0, 18, 2]).winner === 0, 'Healers are strong against mold')
ok(clash([0, 16], [0, 20], [0, 32]).winner === 1 && clash([0, 16], [0, 20], [C.SPIT, 32]).winner === 0, 'Only a spitter helps its neighbours')
ok(JSON.stringify(clash([C.SPIT, 64], [C.HEAL, 64]).left) === JSON.stringify(clash([C.SPIT, 64], [C.HEAL, 64]).left), 'Fights are deterministic')
clear(g); mid.unit = unit(0, C.BRAWL, 64); near.unit = unit(1, 0, 16)
store.dispatch('P_ACT', { from: mid.id, to: near.id })
ok(near.unit && near.unit.owner === 0 && near.owner === 0 && !mid.unit, 'The winner marches into the hex')
clear(g); mid.unit = unit(0, C.BRAWL, 16)
store.dispatch('P_ACT', { from: mid.id, to: near.id })
ok(near.unit && near.owner === 0 && near.tint === C.BRAWL, 'Walking captures soil in the colour of the mushroom')
store.dispatch('P_ACT', { from: near.id, to: mid.id })
ok(near.unit, 'One action per turn')
// --- land and strength
g.tiles.forEach(function(t) { if (t.kind !== 'base') t.owner = -1 })
var gym = g.tiles.filter(function(t) { return t.kind === 'yeast' }), was0 = R.income(g, 0)
ok(was0.sugar + was0.water + was0.yeast === 0, 'No land, no income')
gym[0].owner = gym[1].owner = 0
ok(R.land(g, 0) === 2 * C.yields.yeast && R.land(g, 1) === 0, 'Each dumbbell adds strength to its owner only')
ok(clash([0, 16], [0, 18]).winner === 0, 'Land turns a losing fight into a win')
gym[1].owner = 2; gym[0].owner = -1
ok(R.land(g, 0) === 0 && clash([0, 16], [0, 18]).winner === 1, 'Moldy land gives nothing')
var honest = 0, fights = 0
;[0, 1, 2, 4, 8, 3].forEach(function(a) { [0, 1, 2, 4, 8].forEach(function(b) { [[16, 17], [64, 20], [8, 40], [33, 32], [10, 10]].forEach(function(m) {
    var r = clash([a, m[0]], [b, m[1]]), p = petriBattle.power(g, petriBattle.muster(g, mid, near))
    fights++
    if (r.winner === (p[0].total > p[1].total ? 0 : 1) && !r.draw) honest++
}) }) })
ok(honest === fights, 'The bigger number always wins (' + honest + '/' + fights + ')')

// --- capture pays at once
;['sugar', 'water'].forEach(function(kind) {
    g = start(6); clear(g)
    var at = g.tiles.find(function(t) { return t.owner < 0 && R.neighbours(g, t).some(function(n) { return n.owner < 0 && !n.unit }) }), by = R.neighbours(g, at).find(function(n) { return n.owner < 0 })
    at.kind = kind; by.unit = unit(0, 0, 16)
    var pl = g.players[0], was = [pl.moves, pl.paint, pl.cells.filter(Boolean).length]
    store.dispatch('P_ACT', { from: by.id, to: at.id })
    var got = { sugar: pl.moves - was[0], water: pl.paint - was[1] }
    ok(got[kind] === C.yields[kind] && Object.keys(got).every(function(k) { return k === kind || !got[k] }), 'Capturing pays ' + kind + ' at once')
    at.unit.acted = false; by.owner = 0; was = JSON.stringify([pl.moves, pl.paint, pl.cells])
    store.dispatch('P_ACT', { from: at.id, to: by.id }); by.unit.acted = false
    store.dispatch('P_ACT', { from: by.id, to: at.id })
    ok(JSON.stringify([pl.moves, pl.paint, pl.cells]) === was, 'Walking over own soil pays nothing')
})
ok(R.gainText('sugar', 1) === '+1 сдвиг' && R.gainText('sugar', 3) === '+3 сдвига' && R.gainText('water', 5) === '+5 красок', 'Rewards are named correctly')

// --- healer on the field
g = start(7); clear(g)
var doc = g.tiles.find(function(t) { return !t.q && !t.r }), sick = R.neighbours(g, doc)[0]
doc.unit = unit(0, C.HEAL, 16); sick.unit = unit(0, 0, 32); sick.unit.mass = 10
ok(R.heals(g, 0).length === 1 && R.heals(g, 0)[0].amount === 4, 'The healer promises four to a wounded neighbour')
g.active = 1; store.dispatch('P_END')
ok(sick.unit.mass === 14, 'And keeps the promise at the start of the turn')
g = start(4)
var island = g.tiles.find(function(t) { return R.distance(t, g.tiles[g.bases[0]]) === 3 })
island.owner = 0
var out = g.tiles.find(function(t) { return R.distance(t, g.tiles[g.bases[0]]) === 4 })
ok(!R.reach(g, 0)[out.id] && R.drops(g, 0, { v: 4, c: 0 }).length === 0, 'Cut-off soil cannot be reached and young spores stay in the dish')
// --- one gesture: a number from the dish dropped on the field
var border = g.tiles.find(function(t) { return R.distance(t, g.tiles[g.bases[0]]) === 2 }), hero = g.players[0]
border.kind = 'sugar'; hero.cells = row([[16, C.BRAWL], [8, C.BRAWL], [8, C.SPIT], [8, 0]]); hero.moves = 3
store.dispatch('P_PLANT', { cell: 0, tile: border.id })
ok(border.owner === 0 && border.unit.mass === 16 && hero.moves === 4, 'Dropped beside the colony it captures and gets the gift')
store.dispatch('P_PLANT', { cell: 1, tile: border.id })
ok(border.unit.mass === 24 && !hero.cells[1], 'Dropped on its own class it adds the numbers up')
store.dispatch('P_PLANT', { cell: 2, tile: border.id })
ok(border.unit.mass === 24 && hero.cells[2], 'Another class does not mix on the field')
border.unit = unit(1, 0, 20); border.owner = 1
var want = petriAdvice.need(g, 0, border)
ok(want === 32 && petriAdvice.signs(g, 0)[0].text === 'нужен 32', 'The sign tells the number that eats the rival')
hero.cells[5] = { id: 77, v: want, c: 0 }
ok(petriAdvice.signs(g, 0)[0].good && petriAdvice.next(g, 0).kind === 'fight', 'And says when it is ready')
store.dispatch('P_PLANT', { cell: 5, tile: border.id })
ok(border.owner === 0 && border.unit && border.unit.owner === 0 && !hero.cells[5], 'Dropped on a weaker rival it fights and takes the hex')
clear(g)
var gate = R.neighbours(g, g.tiles[g.bases[1]])[0]
gate.unit = unit(0, C.BRAWL, 128)
store.dispatch('P_ACT', { from: gate.id, to: g.bases[1] })
ok(g.phase === 'over' && g.winner === 0, 'Eating the rival mother wins')

// --- mold
g = start(3); clear(g); g.contamination = 99; g.active = 1
store.dispatch('P_END')
ok(g.waves === 1 && g.tiles.some(function(t) { return !t.q && !t.r && t.owner === 2 }), 'Mold is born in the centre at 100% contamination')

// --- symmetry of the generated field
for (var seed = 1; seed <= 200; seed++) {
    g = start(seed)
    if (!g.tiles.every(function(t) { return g.tiles.find(function(n) { return n.q === -t.q && n.r === -t.r }).kind === t.kind })) { ok(false, 'Field is symmetric, seed ' + seed); break }
}

// --- full bot matches + exact replay
var matches = Number(process.argv[2]) || 200, wins = [0, 0, 0], rounds = [], causes = {}, moldSeen = 0, hybrids = 0, first = [], planted = 0, stuck = 0
for (seed = 1; seed <= matches; seed++) {
    g = start(seed)
    var guard = 0
    while (store.state.petri.phase === 'play' && guard++ < 6000) { var a = petriBot.choose(store.state.petri); store.dispatch(a.type, a) }
    g = store.state.petri
    if (g.phase !== 'over') { stuck++; continue }
    wins[g.winner < 0 ? 2 : g.winner]++
    rounds.push(g.round); causes[g.cause] = (causes[g.cause] || 0) + 1
    if (g.waves) { moldSeen++ }
    if (Math.max(g.players[0].best, g.players[1].best) >= 128) hybrids++
    planted += g.players[0].planted + g.players[1].planted
    if (seed <= 20) {
        var end = JSON.stringify(g), history = JSON.parse(JSON.stringify(store.history))
        store.clearAll(); store.resetState(seed); petriSystem.init()
        history.forEach(function(h) { store.dispatch(h.type, h.payload) })
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
ok(stuck === 0, 'Every match ends (' + stuck + ' stuck)')
rounds.sort(function(a, b) { return a - b })
console.log('matches', matches, 'wins first/second/draw', wins.join('/'), 'rounds min/median/max', rounds[0], rounds[rounds.length >> 1], rounds[rounds.length - 1],
    'ends', JSON.stringify(causes), 'with mold', moldSeen, 'best>=128', hybrids, 'planted/side', (planted / matches / 2).toFixed(1))
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
