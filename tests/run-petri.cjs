// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches]
globalThis.window = globalThis
var fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/advice.js', 'petri/bot.js', 'petri/journal.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, passed = 0, failed = 0, id = 5000
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function fresh(seed) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START'); return store.state.petri }
function row(list) { var cells = list.map(function(v) { return v && { id: ++id, v: v, c: D.hue(v) } }); while (cells.length < 16) cells.push(null); return cells }
function colony(g, tile, owner, values) { var t = g.tiles[tile]; t.owner = owner; t.food = null; t.mold = 0; t.unit = { id: ++id, owner: owner, items: values.map(function(v) { return { v: v, c: D.hue(v) } }), core: false } }
function wild(g, tile, need) { var t = g.tiles[tile]; t.owner = -1; t.mold = 0; t.unit = null; t.food = { id: ++id, need: need } }
function filled(pl) { return pl.cells.filter(Boolean).length }
function orders(a, b) { store.dispatch('P_ORDER', a); store.dispatch('P_ORDER', b) }
var NONE = { steps: [] }
function go(cells, tile) { return { cells: cells, tile: tile } }
var A = C.bases[0], B = C.bases[1], mineNear = R.near(A)[0], theirNear = R.near(B)[0]

// --- my dish: 2048
var s = D.slide(row([2, 2, 4, null]), 'left')
ok(s.cells[0].v === 4 && s.cells[1].v === 4 && !s.cells[2], 'Equal numbers fuse once')
ok(!D.slide(row([2, 4, 2, 4]), 'left').changed, 'Different numbers never fuse')
ok([2, 4, 8, 16, 32, 64, 512].map(D.hue).join() === [0, C.SHIELD, C.SPIT, C.BRAWL, C.BRAWL | C.SPIT, 7, 7].join(), 'The colour shows the number')
var g = fresh(1), me = g.players[0]
ok(filled(me) === 3 && me.moves === C.pushes && g.active === 0, 'Three mushrooms and four pushes to start')
me.cells = row([2, 2]); store.dispatch('P_SLIDE', { dir: 'left' })
ok(filled(me) === 2 && me.moves === C.pushes - 1, 'A push costs one and lets one sprout')
me.cells = row([2]); store.dispatch('P_SLIDE', { dir: 'left' }); ok(me.moves === C.pushes - 1, 'A push that moves nothing costs nothing')

// --- reagents
g = fresh(2); me = g.players[0]; me.cells = row([8, 4]); me.items = ['catalyst', 'scalpel', 'pipette']
store.dispatch('P_USE', { item: 0, cell: 0 }); ok(me.cells[0].v === 16 && me.cells[0].c === D.hue(16) && me.items.length === 2, 'Catalyst doubles a mushroom')
store.dispatch('P_USE', { item: 0, cell: 0 }); ok(me.cells[0].v === 8 && filled(me) === 3, 'Scalpel cuts it in two')
store.dispatch('P_USE', { item: 0 }); ok(filled(me) === 4 && me.cells.some(function(c) { return c && c.v === C.pipette }) && !me.items.length, 'Pipette drops an eight')
me.items = ['tonic']; store.dispatch('P_USE', { item: 0 }); ok(me.tonic && !me.items.length, 'Tonic waits for the next fight')
me.items = ['scalpel']; me.cells = row([2]); store.dispatch('P_USE', { item: 0, cell: 0 }); ok(me.items.length === 1, 'A two cannot be cut')

// --- the shared dish
g = fresh(3)
ok(g.tiles.length === 13 && R.soil(g).length === 11 && g.tiles.every(function(t) { var m = g.tiles[R.mirror(t.id)]; return t.type === m.type && (!t.food || t.food.need === m.food.need) }), 'Thirteen mirrored cells, the same for both sides')
ok(g.tiles[6].mold === C.moldStart && g.tiles[6].type === 'star', 'Mold sits on the middle star')
wild(g, mineNear, 12); g.players[0].cells = row([8, 4, 2, 2])
store.dispatch('P_ORDER', { steps: [go([3], mineNear)] }); ok(!g.players[0].sealed, 'A squad too small for a wild cell even in the heat is refused')
store.dispatch('P_ORDER', { steps: [go([0, 1], theirNear)] }); ok(!g.players[0].sealed, 'A far cell is out of reach')
store.dispatch('P_ORDER', { steps: [go([0, 1, 2, 3], mineNear)] }); ok(!g.players[0].sealed, 'Four do not fit')
store.dispatch('P_ORDER', { steps: [go([0], mineNear), go([0, 1], mineNear)] }); ok(!g.players[0].sealed, 'One mushroom cannot march twice')
store.dispatch('P_ORDER', { steps: [go([0, 1], mineNear)] })
ok(g.players[0].sealed && g.active === 1 && filled(g.players[0]) === 2 && g.players[1].moves === C.pushes, 'The order is sealed and the turn passes')
store.dispatch('P_ORDER', NONE)
ok(g.tiles[mineNear].owner === 0 && R.number(g, g.tiles[mineNear]) === 12 && g.round === 2 && g.active === 1, 'Orders open at the end of the round, the cell is taken, the other one starts the next round')

// --- fights and the shared temperature
function fightCase(mine, theirs, home, plans) {
    // Cell 5 sits between a cell of mine below it and a cell of theirs above it.
    var g = fresh(4), t = 5
    colony(g, R.near(5).find(function(n) { return n > 6 }), 0, [4]); colony(g, R.near(5).find(function(n) { return n < 5 }), 1, [4])
    if (home) colony(g, t, 1, home); else wild(g, t, 4)
    g.players[0].cells = row(mine); g.players[1].cells = row(theirs)
    function steps(list, p) { return (plans[p] || []).map(function(s) { return s === 'go' ? go(list.map(function(v, i) { return i }), t) : { mark: s } }) }
    orders({ steps: steps(mine, 0) }, theirs.length ? { steps: steps(theirs, 1) } : { steps: (plans[1] || []).filter(function(s) { return s !== 'go' }).map(function(s) { return { mark: s } }) })
    return g.tiles[t].owner
}
ok(fightCase([16], [8], null, [['go'], ['go']]) === 0 && fightCase([8], [16], null, [['go'], ['go']]) === 1, 'Two squads on a free cell: the bigger sum wins')
ok(fightCase([8], [8], null, [['go'], ['go']]) === 1, 'A draw goes to the second squad')
ok(fightCase([16], [], [12], [['go'], []]) === 0 && fightCase([8], [], [12], [['go'], []]) === 1, 'Against a garrison the sum must be bigger')
ok(fightCase([12], [], [10], [['go'], [0]]) === 1 && fightCase([12], [], [10], [['go'], []]) === 0, 'Cold turned in the same step helps the defence')
ok(fightCase([12], [], [14], [[2, 'go'], []]) === 0 && fightCase([12], [], [14], [['go', 2], []]) === 1, 'Heat helps only the steps after it')
ok(fightCase([12], [], [14], [[2, 'go'], [0]]) === 1, 'Two hands turning different ways leave it in the middle')
g = fresh(5); colony(g, mineNear, 0, [8]); g.players[0].cells = row([4, 2]); orders({ steps: [go([0, 1], mineNear)] }, NONE)
ok(R.number(g, g.tiles[mineNear]) === 14, 'A squad sent home strengthens the cell')
g = fresh(5); wild(g, 10, 12); g.players[0].cells = row([8, 2]); orders({ steps: [{ mark: 2 }, go([0, 1], 10)] }, NONE)
ok(g.tiles[10].owner === 0 && g.heat === 1, 'In the heat 10 takes a wild 12, and the dish cools down after the round')
var honest = 0, fights = 0
;[[[8], [2]], [[8, 8], [8, 4]], [[16, 4, 2], [8, 8, 4]], [[32], [8, 8, 8]], [[64, 2], [2]], [[16, 16, 2], [32]]].forEach(function(m) {
    function side(list) { return list.map(function(n) { return { v: n, c: D.hue(n) } }) }
    var one = side(m[0]), two = side(m[1]), p = R.total(one), q = R.total(two)
    ;[1, 2].forEach(function(foe) { fights++; if (petriBattle.fight(petriBattle.muster(0, one, foe, two), [{ own: p, total: p }, { own: q, total: q }]).winner === 0) honest++ })
})
ok(honest === fights, 'The shown fight always ends as the rules say (' + honest + '/' + fights + ')')

// --- harvest, catching up and mold
g = fresh(6); var broth = R.soil(g).find(function(t) { return t.type === 'broth' && R.near(A).indexOf(t.id) >= 0 }), star = R.soil(g).find(function(t) { return t.type === 'star' && t.id !== 6 })
colony(g, broth.id, 0, [8]); colony(g, star.id, 0, [32]); g.players[0].cells = row([]); g.players[1].items = []
orders(NONE, NONE)
ok(filled(g.players[0]) === 1 && g.players[0].stars === 1 && g.players[1].items.length === 1, 'Broth grows a mushroom, a star gives a star, whoever lags gets a reagent')
var store1 = R.soil(g).find(function(t) { return t.type === 'store' }); colony(g, store1.id, 0, [8]); g.players[0].items = []
orders(NONE, NONE); ok(g.round === 3 && g.players[0].items.length === 1, 'A store hands out a reagent every second round')
g = fresh(7); colony(g, 5, 0, [8]); colony(g, 7, 1, [4]); colony(g, 3, 0, [2])
g.heat = 0; ok(!R.creep(g).length, 'Mold sleeps in the cold')
g.heat = 1; g.round = 1; ok(!R.creep(g).length, 'rests every second round at 25')
g.heat = 2; ok(R.creep(g).length === 1, 'runs every round in the heat')
g.heat = 1; g.round = 2; ok(R.creep(g)[0] === 3, 'and grows towards the leader, to the weakest cell')

// --- the end
g = fresh(8); g.players[0].stars = C.goal - 1; colony(g, 5, 0, [8]); orders(NONE, NONE)
ok(g.phase === 'over' && g.winner === 0 && g.cause === 'stars', 'Eight stars win')
g = fresh(8); g.round = C.maxRounds; colony(g, 10, 1, [8]); orders(NONE, NONE)
ok(g.phase === 'over' && g.winner === 1 && g.cause === 'time', 'After the last round more stars, then more cells win')

// --- architecture
fs.readdirSync(path.join(src, 'petri')).filter(function(f) { return /\.js$/.test(f) }).forEach(function(f) {
    var text = fs.readFileSync(path.join(src, 'petri', f), 'utf8')
    ok(text.indexOf('Math.random') < 0 && !/^\s*(import|export)\s/m.test(text) && (f === 'main.js' || text.indexOf('Date.now') < 0), f + ': no random, no modules, no clock')
})
ok(!/\.plan\b/.test(fs.readFileSync(path.join(src, 'petri', 'bot.js'), 'utf8')), 'The bot never reads a sealed plan')

// --- matches
function able(cells) { return D.DIRS.filter(function(d) { return !cells.some(Boolean) || D.slide(cells, d).changed || D.jammed(cells) }) }
var z = 1
function anyhow(cells) { var l = able(cells); z = (z * 1103515245 + 12345) & 0x7fffffff; return l[(z >> 8) % l.length] }
function play(seed, side, habit) {
    fresh(seed)
    var guard = 0
    while (store.state.petri.phase === 'play' && guard++ < 6000) {
        var st = store.state.petri, mine = side === 2 || st.active === side, a = petriBot.choose(st, mine ? habit : null), was = st.eventId
        if (mine && habit && habit.push && a.type === 'P_SLIDE') a = { type: 'P_SLIDE', dir: anyhow(st.players[st.active].cells) }
        store.dispatch(a.type, a)
        if (store.state.petri.eventId === was) { idle++; break }
    }
    return store.state.petri
}
var matches = Number(process.argv[2]) || 200, wins = [0, 0, 0, 0], rounds = [], stuck = 0, idle = 0, behind = 0, back = 0
for (var seed = 1; seed <= matches; seed++) {
    g = play(seed)
    if (g.phase !== 'over') { stuck++; continue }
    wins[g.winner < 0 ? 3 : g.winner]++
    rounds.push(g.round)
    var mid = g.log[Math.floor(g.log.length / 2)]
    if (mid[0] !== mid[1]) { behind++; if (g.winner === (mid[0] < mid[1] ? 0 : 1)) back++ }
    if (seed <= 10) {
        ok(petriJournal.chart(g, ['a', 'b']).indexOf('NaN') < 0, 'The journal draws match ' + seed)
        var end = JSON.stringify(g), history = JSON.parse(JSON.stringify(store.history))
        store.clearAll(); store.resetState(seed); petriSystem.init()
        history.forEach(function(h) { store.dispatch(h.type, h.payload) })
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
ok(stuck === 0 && idle === 0, 'Every match ends and the bot never wastes an action (' + stuck + ' stuck, ' + idle + ' idle)')
ok(Math.abs(wins[0] - wins[1]) < matches * 0.15, 'The first and the second player are close (' + wins.join('/') + ')')
ok(back > behind * 0.2, 'Whoever is behind halfway still wins sometimes (' + back + ' of ' + behind + ')')
rounds.sort(function(a, b) { return a - b })
console.log('matches', matches, 'wins first/second/draw', wins[0] + '/' + wins[1] + '/' + wins[3], 'rounds min/median/max', rounds[0], rounds[rounds.length >> 1], rounds[rounds.length - 1], 'comebacks', back + '/' + behind)
;[['never fights the rival', { calm: 1 }, 0.5], ['plants anywhere', { wild: 1 }, 0.6], ['avoids fusing', { lazy: 1 }, 0.6], ['never uses reagents', { dry: 1 }, 0.6], ['pushes the own dish anyhow', { push: true }, -1], ['never touches the thermostat', { cool: 1 }, -1], ['is the first rival of a newcomer', { wild: 1, lazy: 1, dry: 1, cool: 1 }, 0.7]].forEach(function(x) {
    var won = 0, lost = 0
    for (var i = 1; i <= matches; i++) { var w = play(i, i % 2, x[1]).winner; if (w === 1 - i % 2) won++; else if (w === i % 2) lost++ }
    console.log('  a bot that ' + x[0] + ' wins ' + lost + ', loses ' + won + ', neither ' + (matches - won - lost))
    // The thermostat and random pushes are measured, not required: the bot uses the thermostat badly, people may not.
    if (x[2] >= 0) ok(won > lost && won > matches * x[2], 'The decision matters: a bot that ' + x[0])
})
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
