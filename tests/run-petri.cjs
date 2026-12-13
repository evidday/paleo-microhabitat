// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches]
globalThis.window = globalThis
var path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/advice.js', 'petri/bot.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, S = C.SHIELD, B = C.BRAWL, P = C.SPIT, passed = 0, failed = 0, id = 5000
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function start(seed) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START'); return store.state.petri }
function row(list) { var cells = list.map(function(t) { return t && { id: ++id, v: t[0], c: t[1] } }); while (cells.length < 16) cells.push(null); return cells }
function unit(owner, mask, mass) { return { id: ++id, owner: owner, mask: mask, mass: mass, max: mass, core: false } }
function stand(g, tile, p, mask, mass) { g.tiles[tile].unit = unit(p, mask, mass); g.tiles[tile].owner = p }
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
ok(!filled(me) && me.beads === C.startBeads, 'The dish starts empty, with beads for rolls')
store.dispatch('P_ROLL'); store.dispatch('P_ROLL')
store.dispatch('P_ROLL')
ok(filled(me) === 9 && me.beads === C.startBeads - 3 && R.price(g, 0) === 2, 'Three rolls cost a bead each, the fourth costs two')
var before = JSON.stringify(me)
store.dispatch('P_SLIDE', { dir: 'left' })
ok(me.beads === JSON.parse(before).beads && filled(me) <= 9, 'Pushing the dish is free and adds nothing')
me.cells = row([2, 4, 8, 16, 32, 64, 128, 256, 2, 4, 8, 16, 32, 64, 128].map(function(v) { return [v, B] })); me.beads = 9; me.rolled = 0
store.dispatch('P_ROLL')
ok(filled(me) === 16 && me.beads === 8, 'A crowded dish makes room for a roll')
ok(me.cells.filter(function(c) { return c.c === B && c.v === 2 }).length <= 2 && me.cells.some(function(c) { return c.v === 256 }), 'Only the smallest leave')
store.dispatch('P_ROLL')
ok(me.beads === 7 && me.cells.some(function(c) { return c.v === 256 }) && filled(me) === 16, 'A full dish can still roll')
me.cells = row([]); me.beads = 0; store.dispatch('P_ROLL')
ok(!filled(me), 'No beads, no roll')

// --- who throws out whom
function beats(c, v, mask, mass) { return R.beats({ c: c, v: v }, { mask: mask, mass: mass }) }
ok([[B, P], [P, S], [S, B]].every(function(x) { return beats(x[0], 16, x[1], 16) && !beats(x[0], 8, x[1], 16) && !beats(x[1], 16, x[0], 16) && beats(x[1], 32, x[0], 16) }), 'A trump beats an equal number, any other colour needs twice as much')
ok(!beats(B, 16, B, 16) && beats(B | P, 16, S, 16), 'Equal colours do not beat each other, a hybrid uses both of its colours')
var honest = 0, fights = 0
;[S, B, P, S | B, B | P].forEach(function(a) { [S, B, P, S | P].forEach(function(b) { [2, 8, 16, 64, 256].forEach(function(m) { [1, 2, 4].forEach(function(k) {
    var A = { id: -1, unit: unit(0, a, m * k) }, Z = { id: 2, unit: unit(1, b, m) }
    if (!beats(a, m * k, b, m)) return
    fights++
    if (petriBattle.fight(petriBattle.muster(A, Z), petriBattle.power(A.unit, Z.unit)).winner === 0) honest++
}) }) }) })
ok(honest === fights, 'The shown fight always ends as the rules say (' + honest + '/' + fights + ')')

// --- table
g = start(2); me = g.players[0]
ok(g.tiles.length === 5 && R.places(g).map(function(t) { return t.kind }).join() === 'beads,bite,gift', 'Three places and two mothers')
me.cells = row([[16, B], [8, P], [4, S]])
store.dispatch('P_PLANT', { cell: 0, tile: 1 }); store.dispatch('P_PLANT', { cell: 1, tile: 0 })
ok(g.tiles[1].unit.mass === 16 && !g.tiles[0].unit && me.cells[1], 'One mushroom per turn')
store.dispatch('P_PLANT', { cell: 1, tile: 3 }); store.dispatch('P_END')
var foe = R.mother(g, 1)
ok(foe.mass === C.hearts, 'Nothing is paid before the turn comes back')
store.dispatch('P_END')
ok(foe.mass === C.hearts - 3 && g.active === 0 && g.round === 2, 'Holding the middle bites the rival mother')
stand(g, 0, 0, B, 8); stand(g, 2, 0, B, 8); me.cells = row([]); var had = me.beads
store.dispatch('P_END'); store.dispatch('P_END')
ok(me.beads === had + C.income + 6 && filled(me) === 1 && me.cells.filter(Boolean)[0].v === 16, 'The other places pay beads and a mushroom')

g = start(3); me = g.players[0]
stand(g, 1, 1, B, 16); me.cells = row([[16, P], [16, S], [32, P], [8, S]])
var v = petriAdvice.verdicts(g, 0, me.cells[0])[1]
ok(!v.what && v.text === 'нужен 32' && petriAdvice.verdicts(g, 0, me.cells[1])[1].what === 'attack', 'The verdict tells what is missing')
store.dispatch('P_PLANT', { cell: 0, tile: 1 })
ok(g.tiles[1].owner === 1 && me.cells[0] && !me.sent, 'A hopeless attack is refused and costs nothing')
store.dispatch('P_PLANT', { cell: 1, tile: 1 })
ok(g.tiles[1].owner === 0 && g.tiles[1].unit.mass === 16 && me.kills === 1 && g.events.some(function(e) { return e.kind === 'battle' }), 'A trump throws the holder out and stays whole')
me.sent = 0; me.cells = row([[16, S], [64, B]])
store.dispatch('P_PLANT', { cell: 0, tile: 1 })
ok(g.tiles[1].unit.mass === 32 && !me.cells[0], 'An equal mushroom fuses with the own one')
me.sent = 0; store.dispatch('P_PLANT', { cell: 1, tile: 1 })
ok(g.tiles[1].unit.mass === 64 && me.cells[1] && me.cells[1].v === 32, 'A bigger one changes places with it')
R.mother(g, 1).mass = 3
store.dispatch('P_END'); store.dispatch('P_END')
ok(g.phase === 'over' && g.winner === 0 && g.cause === 'core', 'The last bite wins')
g = start(4); g.round = C.maxRounds; g.active = 1; R.mother(g, 0).mass = 5
store.dispatch('P_END')
ok(g.phase === 'over' && g.winner === 1 && g.cause === 'time', 'After the last round the healthier mother wins')

// --- matches; `habit` breaks one habit of the second bot to see whether the decision matters
function play(seed, side, habit) {
    start(seed)
    var guard = 0
    while (store.state.petri.phase === 'play' && guard++ < 6000) { var st = store.state.petri, a = petriBot.choose(st, st.active === side ? habit : null); store.dispatch(a.type, a) }
    return store.state.petri
}
var matches = Number(process.argv[2]) || 200, wins = [0, 0, 0], rounds = [], causes = {}, stuck = 0, hybrids = 0
for (var seed = 1; seed <= matches; seed++) {
    g = play(seed)
    if (g.phase !== 'over') { stuck++; continue }
    wins[g.winner < 0 ? 2 : g.winner]++
    rounds.push(g.round); causes[g.cause] = (causes[g.cause] || 0) + 1
    if (Math.max(g.players[0].best, g.players[1].best) >= 64) hybrids++
    if (seed <= 20) {
        var end = JSON.stringify(g), history = JSON.parse(JSON.stringify(store.history))
        store.clearAll(); store.resetState(seed); petriSystem.init()
        history.forEach(function(h) { store.dispatch(h.type, h.payload) })
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
ok(stuck === 0, 'Every match ends (' + stuck + ' stuck)')
rounds.sort(function(a, b) { return a - b })
console.log('matches', matches, 'wins first/second/draw', wins.join('/'), 'rounds min/median/max', rounds[0], rounds[rounds.length >> 1], rounds[rounds.length - 1], 'ends', JSON.stringify(causes), 'with 64+', hybrids)
;[['ignores trumps', { blind: 1 }, 0.55], ['never merges', { lazy: 1 }, 0.9], ['holds only the beads', { only: 0 }, 0.9], ['holds only the middle', { only: 1 }, 0.6], ['holds only the gifts', { only: 2 }, 0.9], ['picks places at random', { greedy: 1 }, 0.6], ['is the beginner rival', { blind: 1, greedy: 1 }, 0.6]].forEach(function(x) {
    var won = 0, n = Math.min(60, matches)
    for (var i = 1; i <= n; i++) if (play(i, i % 2, x[1]).winner === 1 - i % 2) won++
    console.log('  a rival that ' + x[0] + ' loses ' + won + ' of ' + n)
    ok(won > n * x[2], 'The decision matters: a rival that ' + x[0])
})
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
