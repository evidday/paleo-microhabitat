// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches] [part]
// Parts that can run side by side: matches, habits1, habits2, ladder. The rules are checked in every one; no part means everything.
globalThis.window = globalThis
var fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/breed.js', 'petri/battle.js', 'petri/system.js', 'petri/bot.js', 'petri/journal.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, B = petriBattle, E = petriBreed, passed = 0, failed = 0, id = 90000, none = function() {}
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function near(a, b) { return Math.abs(a - b) < 1e-9 }
// Without a level the match is an equal one, as between friends.
function fresh(seed, level) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START', { mode: level === undefined ? 'room' : 'solo', level: level || 0 }); return store.state.petri }
function row(list) { var cells = list.map(function(m) { return m && { id: ++id, v: m[0], c: m[1] } }); while (cells.length < 16) cells.push(null); return cells }
function filled(pl) { return pl.cells.filter(Boolean).length }
// Runs only the fighting part until somebody is gone or the seconds are over.
function fight(g, seconds) { for (var t = 0; t < seconds && g.units.some(function(u) { return u.o === 0 }) && g.units.some(function(u) { return u.o === 1 }); t += C.tick) B.step(g, C.tick, none) }
// An empty table in the middle of the second fight, when everything is allowed.
function alone(seed) { var g = fresh(seed); g.time = C.length / C.rounds + C.phases[0].time + 1; g.players.forEach(function(p) { p.cells = row([]) }); return g }
function side(g, o) { return g.units.filter(function(u) { return u.o === o }).reduce(function(s, u) { return s + u.n }, 0) }
function count(g, kind) { return g.events.filter(function(e) { return e.kind === kind }).length }
var BLUE = C.BLUE, RED = C.RED, YELLOW = C.YELLOW

// --- my dish: 2048 with paints
var s = D.slide(row([[2, BLUE], [2, BLUE], [4, RED], null]), 'left')
ok(s.cells[0].v === 4 && s.cells[1].v === 4 && !s.cells[2], 'Equal numbers fuse once per push')
ok(!D.slide(row([[2, RED], [4, RED], [2, RED], [4, RED]]), 'left').changed, 'Different numbers never fuse')
;[[RED, YELLOW, 6], [BLUE, YELLOW, 5], [BLUE, RED, 3], [6, BLUE, 7], [6, RED, 6], [RED, RED, RED]].forEach(function(x) {
    ok(D.slide(row([[8, x[0]], [8, x[1]]]), 'left').cells[0].c === x[2], 'Paints ' + x[0] + ' and ' + x[1] + ' make ' + x[2])
})
ok(!D.slide(row([[C.maxValue, RED], [C.maxValue, RED]]), 'left').merges.length, 'The biggest mushroom does not fuse')
var g = fresh(1), me = g.players[0]
ok(filled(me) === C.startWith && filled(g.players[1]) === C.startWith && g.time === 0, 'Both start with the same handful')
me.cells = row([[2, RED], [2, YELLOW]]); store.dispatch('P_SLIDE', { o: 0, dir: 'left' })
ok(filled(me) === 1 && me.cells[0].c === 6 && me.mixes === 1, 'A push fuses, mixes and brings nobody new')

// --- the thermostat decides which colour grows
function born(heat) {
    var g = fresh(7), n = { 1: 0, 2: 0, 4: 0 }, sum = 0, from = g.eventId
    g.bloom = g.drop = 1e9
    store.dispatch('P_HEAT', { o: 0, heat: heat })
    for (var i = 0; i < 6000; i++) { g.time = 1; g.players[0].cells = row([]); petriSystem.update(C.tick); g.players[0].cells.forEach(function(m) { if (m) { n[m.c]++; sum++ } }) }
    return { n: n, sum: sum }
}
var cold = born(0), warm = born(0.5), hot = born(1)
ok(cold.n[BLUE] > cold.sum * 0.7 && warm.n[YELLOW] > warm.sum * 0.7 && hot.n[RED] > hot.sum * 0.7, 'Cold grows blue, warm yellow, heat red')
ok(cold.n[RED] > 0 && hot.n[BLUE] > 0, 'A stray colour appears now and then')
ok(hot.sum > cold.sum * 1.8, 'Heat grows much faster')
ok(R.between(C.grow.four, 0) > 0.6 && R.between(C.grow.four, 1) < 0.25, 'Cold grows bigger ones')
;[0, 0.2, 0.5, 0.8, 1].forEach(function(h) { var o = R.chances(h); ok(near(o[1] + o[2] + o[4], 1), 'Chances add up at ' + h) })
store.dispatch('P_HEAT', { o: 0, heat: 7 }); store.dispatch('P_HEAT', { o: 0, heat: 'x' }); ok(store.state.petri.players[0].heat === 1, 'A broken temperature is refused')

// --- the shared dish
g = fresh(3)
ok(g.tiles.length === 39 && R.soil(g).length === 37 && g.tiles.every(function(t) { return t.c === g.tiles[R.mirror(t.id)].c }), 'Thirty-seven hexes and two mothers, the same for both sides')
ok(R.soil(g).every(function(t) { return Math.hypot(t.x, t.z) < C.round }) && R.soil(g).every(function(t) { return Math.hypot(t.x - g.tiles[C.middle].x, t.z - g.tiles[C.middle].z) < C.hex * 6 }), 'Every hex can be walked on')
var lost = { x: 40, z: -30 }; R.inside(lost); ok(Math.hypot(lost.x, lost.z) <= C.round + 1e-9, 'Nobody walks through the glass')
g.players[0].cells = row([[8, RED]])
store.dispatch('P_SEND', { o: 0, cell: 5 }); ok(!g.units.length, 'An empty cell sends nobody')
store.dispatch('P_SEND', { o: 0, cell: 0 })
ok(g.units.length === 1 && !filled(g.players[0]) && g.units[0].x < 0 && g.units[0].z > 0, 'A mushroom enters on the side where it stood')
g = alone(4); B.enlist(g, 0, 8, RED, 0, 5)
for (var i = 0; i < 2400; i++) B.step(g, C.tick, none)
ok(R.land(g, 0) > 18 && g.players[1].hp < C.mother.hp, 'Left alone, it takes the hexes and goes for the mother')
g = alone(5); g.tiles[C.middle].owner = 1; B.enlist(g, 0, 8, RED, g.tiles[C.middle].x, g.tiles[C.middle].z); B.enlist(g, 1, 8, BLUE, g.tiles[C.middle].x + 0.8, g.tiles[C.middle].z); B.step(g, C.tick, none)
ok(g.tiles[C.middle].owner === 1, 'A hex with an enemy on it cannot be taken')

// --- small and big ones
ok(B.quick(4, C.nimble.blow) > 1 && B.quick(8, 1) === 1 && B.quick(64, C.nimble.blow) < B.quick(16, C.nimble.blow) && B.quick(2, C.nimble.blow) < 1, 'Fours are quick, big ones slow, twos are babies')
g = alone(18); g.players[0].cells = row([[2, RED], [4, RED], [2, BLUE], [8, RED], [8, BLUE], [2, YELLOW]])
store.dispatch('P_SEND', { o: 0, cell: 0 }); ok(g.units.length === 3 && g.units.every(function(u) { return u.v === 2 }) && g.players[0].sent === 3, 'Small ones leave as a flock of the same number')
store.dispatch('P_SEND', { o: 0, cell: 3 }); ok(g.units.length === 4 && g.players[0].cells[4].v === 8, 'Big ones leave one by one')
function crowd(small, big) { var g = alone(19), i; for (i = 0; i < big[0] / small[0]; i++) B.enlist(g, 0, small[0], small[1], (i - 3) * 0.6, 1.2); B.enlist(g, 1, big[0], big[1], 0, -0.8); fight(g, 60); return side(g, 0) - side(g, 1) }
ok(crowd([4, RED], [32, RED]) > -12, 'A flock is a match for a giant of the same sum')
ok(crowd([4, RED], [32, 6]) < crowd([4, RED], [32, RED]), 'A bomb is the answer to a flock')

// --- species
;[[RED, YELLOW], [YELLOW, BLUE], [BLUE, RED]].forEach(function(x) {
    var g = alone(6); B.enlist(g, 0, 16, x[0], -0.8, 0); B.enlist(g, 1, 16, x[1], 0.8, 0); fight(g, 40)
    ok(side(g, 0) > 0 && !side(g, 1), 'The circle of pure colours: ' + x[0] + ' beats ' + x[1])
})
g = alone(8); B.enlist(g, 0, 16, 6, 0, 0.5); B.enlist(g, 1, 8, RED, -0.4, -0.4); B.enlist(g, 1, 8, RED, 0.4, -0.4); B.step(g, C.tick, none); for (i = 0; i < 12; i++) B.step(g, C.tick, none)
ok(!side(g, 0) && side(g, 1) < 8, 'A bomb hits everybody around and is gone')
g = alone(9); var hurt = B.enlist(g, 0, 16, BLUE, 0, 1); hurt.n = 4; B.enlist(g, 0, 16, 5, 0.6, 1.6); for (i = 0; i < 60; i++) B.step(g, C.tick, none)
ok(hurt.n > 4 && hurt.n <= hurt.v, 'A healer mends, never above the number')
g = alone(10); B.enlist(g, 0, 32, 3, 0, 0.5); B.enlist(g, 1, 8, RED, 0, -0.4); for (i = 0; i < 400 && side(g, 1); i++) B.step(g, C.tick, none)
ok(g.units.filter(function(u) { return u.o === 0 }).length === 2, 'The one beaten by a hypnotist gets up for him')
g = alone(11); B.enlist(g, 0, 16, 7, 0, 0).n = 0; B.step(g, C.tick, none)
ok(g.units.length === 3 && g.units.map(function(u) { return u.c }).sort().join() === '1,2,4', 'A rainbow falls apart into three colours')

// --- rounds and phases
function when(t) { return R.phase({ time: t }) }
ok(near(C.rounds * C.phases.reduce(function(n, p) { return n + p.time }, 0), C.length), 'Four rounds make a match')
ok(when(0).key === 'grow' && when(C.phases[0].time).key === 'fight' && when(C.length / C.rounds - 0.1).key === 'mold' && when(C.length / C.rounds).round === 1 && when(C.length - 0.01).round === C.rounds - 1, 'Growth, fight, mold, and again')
g = alone(20); g.time = 1; B.enlist(g, 0, 8, RED, -0.3, 0); B.enlist(g, 1, 8, RED, 0.3, 0); for (i = 0; i < 60; i++) B.step(g, C.tick, function(g, kind) { if (kind === 'blow') g.fought = true })
ok(!g.fought, 'Nobody fights in a truce'); g.time = C.phases[0].time + 1; for (i = 0; i < 60; i++) B.step(g, C.tick, function(g, kind) { if (kind === 'blow') g.fought = true }); ok(g.fought, 'And everybody does after it')

g = alone(36); B.enlist(g, 0, 32, RED, g.tiles[g.bases[1]].x, g.tiles[g.bases[1]].z + 1); g.time = C.phases[0].time + 1; for (i = 0; i < 200; i++) B.step(g, C.tick, none); ok(g.players[1].hp === C.mother.hp, 'In the first round mothers sit under glass')

// --- drops: pushes are not endless, hexes bring them
g = alone(21); me = g.players[0]; me.cells = row([null, [2, RED]]); me.food = 1; store.dispatch('P_SLIDE', { o: 0, dir: 'left' }); ok(near(me.food, 0) && me.cells[0], 'A push costs a drop')
var still = JSON.stringify(me.cells); store.dispatch('P_SLIDE', { o: 0, dir: 'right' }); ok(JSON.stringify(me.cells) === still && count(g, 'dry') === 1, 'No drops, no push')
g = alone(22); me = g.players[0]; me.food = g.players[1].food = 0; g.bloom = g.drop = 1e9; R.soil(g).slice(0, 20).forEach(function(t) { t.owner = 0 }); g.time = C.length / C.rounds - 0.01; petriSystem.update(C.tick)
ok(Math.floor(me.food) === C.food.base + Math.floor(20 * C.food.share) && Math.floor(g.players[1].food) === C.food.base, 'A new round pays for every hex')
ok(R.soil(g)[0].food === C.food.portions - 1, 'And the hex is eaten a little'); R.soil(g).forEach(function(t) { t.food = 0 }); ok(R.income(g, 0) === C.food.base, 'An eaten hex pays nothing')
g = alone(23); g.players[0].food = 0; var spot = g.tiles[C.middle]; B.enlist(g, 0, 8, RED, spot.x, spot.z); B.step(g, C.tick, none); ok(near(g.players[0].food, C.food.take) && spot.owner === 0, 'A new hex pays at once')
function dried(heat) { var g = alone(24); g.players[0].heat = heat; for (var i = 0; i < 100; i++) petriSystem.update(C.tick); return C.food.start - g.players[0].food }
ok(dried(1) > 0.5 && near(dried(0.5), 0) && near(dried(0), 0), 'Drops dry up only in the heat')

// --- nobody walks for ever; mold
g = alone(25); u = B.enlist(g, 0, 8, RED, 0, 0); for (i = 0; i < 40; i++) { R.soil(g).forEach(function(t) { t.owner = 1 }); B.step(g, C.tick, none) } var spent = u.n; ok(spent < 8 && spent > 6, 'Foreign ground tires')
g.time = 1; R.soil(g).forEach(function(t) { t.owner = 0 }); for (i = 0; i < 40; i++) B.step(g, C.tick, none); ok(u.n > spent && u.n <= u.v, 'The own one gives strength back')
g = alone(26); R.soil(g).forEach(function(t, n) { t.owner = n % 2 }); g.time = C.phases[0].time + C.phases[1].time + 0.01; g.bloom = g.drop = 1e9; for (i = 0; i < 100; i++) petriSystem.update(C.tick); ok(!R.rotten(g), 'Mold does not touch a hex that somebody eats')
R.soil(g).slice(0, 12).forEach(function(t) { t.food = 0 }); for (i = 0; i < 40; i++) petriSystem.update(C.tick); ok(R.rotten(g) > 2 && R.soil(g).slice(12).every(function(t) { return !t.mold }) && R.soil(g).every(function(t) { return !t.mold || t.owner < 0 }), 'It settles on the eaten ones and takes them away')
function scrub(broom) { var g = alone(27), t = g.tiles[C.middle], u = B.enlist(g, 0, 16, BLUE, t.x, t.z), n = 0; if (broom) g.players[0].strains.broom = 1; g.time = 1; t.mold = 1; t.food = 0; while (t.mold > 0 && n++ < 400) { u.x = t.x; u.z = t.z; B.step(g, C.tick, none) } return { n: n, t: t, u: u } }
var plain = scrub(), quickly = scrub(true); ok(plain.n < 200 && plain.t.owner === 0 && plain.t.food === C.food.portions && plain.u.n < 16, 'A mushroom scrubs mold off for some of its strength and gets a fresh hex')
ok(quickly.n * 2 < plain.n, 'A broom scrubs faster')
g = alone(28); R.soil(g).forEach(function(t, n) { if (n > 6) t.mold = 1; else t.owner = 0 }); g.time = C.length - 0.001; petriSystem.update(C.tick); ok(g.winner === -1 && g.cause === 'mold', 'Mold can win too')

// --- barter
g = alone(29); me = g.players[0]; me.cells = row([[16, BLUE], [4, BLUE], [8, 5], [4, RED], [32, YELLOW]])
ok(E.pay(me.cells, [1, 2]).sort().join() === '1,3' && E.pay(me.cells, [4]).join() === '2', 'The cheapest mushrooms pay')
ok(E.pay(me.cells, [1, 1, 4]).length === 3 && !E.pay(me.cells, [2, 2]) && !E.pay(row([[4, 6]]), [2, 4]), 'One mushroom pays one colour')
ok(!E.pay(row([[2, BLUE], [2, RED]]), [1, 2]), 'Babies do not pay')
g.market[0] = { id: 777, price: [1, 2], strain: 'fist', give: null }; g.market[1] = { id: 778, price: [4], strain: '', give: { v: 16, c: 3 } }; g.players[1].cells = row([[4, BLUE], [4, RED]])
store.dispatch('P_BUY', { o: 0, id: 1 }); ok(filled(me) === 5, 'There is nothing to buy under a wrong number')
store.dispatch('P_BUY', { o: 0, id: 777 }); store.dispatch('P_BUY', { o: 1, id: 777 }); ok(me.strains.fist === 1 && filled(me) === 3 && !g.players[1].strains.fist && filled(g.players[1]) === 2, 'Whoever pays first gets the sample')
store.dispatch('P_BUY', { o: 0, id: 778 }); ok(filled(me) === 3 && me.cells.some(function(m) { return m && m.v === 16 && m.c === 3 }), 'Mushrooms are changed for a mushroom')
g.bloom = g.drop = 1e9; for (i = 0; i < C.market.again / C.tick - 5; i++) petriSystem.update(C.tick); ok(!g.market[0], 'The place is empty for a while'); for (i = 0; i < 10; i++) petriSystem.update(C.tick); ok(g.market[0] && g.market[0].strain && g.market[1].give, 'Then a new sample comes')

// --- mutations: with one of them a mirror fight is won
;['fist', 'coat', 'spring', 'spike', 'leech', 'bang', 'heir'].forEach(function(k) {
    var g = alone(30), i; g.players[0].strains[k] = 1
    for (i = 0; i < 4; i++) { B.enlist(g, 0, 8, RED, i - 1.5, 1.2); B.enlist(g, 1, 8, RED, 1.5 - i, -1.2) }
    fight(g, 60); ok(side(g, 0) > side(g, 1), 'A mutation helps: ' + k)
})
function hits(n) { var g = alone(31), foe; if (n) g.players[0].strains.fist = n; B.enlist(g, 0, 8, RED, 0, 0.5).cool = 0; foe = B.enlist(g, 1, 64, RED, 0, -0.5); B.step(g, C.tick, none); return 64 - foe.n }
ok(hits(2) - hits(1) > 0.2 && hits(1) - hits(0) > 0.2, 'Equal mutations stack')
g = alone(32); g.players[0].strains.twin = 1; g.players[0].cells = row([[8, RED], [8, BLUE], [16, RED]]); [0, 1, 2].forEach(function(c) { store.dispatch('P_SEND', { o: 0, cell: c }) }); ok(g.units.length === 4, 'Every third one leaves with a twin')
g = alone(33); g.players[0].strains.dew = 2; ok(R.income(g, 0) === C.food.base + 8, 'Dew brings drops')

// --- families and secret sets
function gang(list, foes) { var g = alone(34); g.bloom = g.drop = 1e9; list.forEach(function(c, i) { B.enlist(g, 0, 8, c, i - 2, 7) }); (foes || []).forEach(function(c, i) { B.enlist(g, 1, 8, c, i - 2, -7) }); petriSystem.update(C.tick); return g }
Object.keys(C.families).forEach(function(c) { var f = C.families[c], list = Array.from({ length: f.need }, function() { return Number(c) }); ok(gang(list).players[0].kin.indexOf(c) >= 0 && gang(list.slice(1)).players[0].kin.indexOf(c) < 0, 'A family gathers: ' + f.name) })
Object.keys(C.sets).forEach(function(k) { ok(gang(C.sets[k].of).players[0].kin.indexOf(k) >= 0, 'A secret set gathers: ' + C.sets[k].name) })
g = gang(C.sets.lights.of, [RED]); ok(g.units.every(function(u) { return u.o ? u.frost > 0 : !u.frost }), 'The traffic lights stop the rival')
g = gang(C.sets.all.of); ok(filled(g.players[0]) === C.sets.all.rain, 'The whole palette brings a mushroom rain'); var told = count(g, 'kin'); g.players[0].kin = []; petriSystem.update(C.tick); ok(filled(g.players[0]) === C.sets.all.rain && count(g, 'kin') > told, 'But once a round')

g = alone(35); [0, 1, 2].forEach(function(i) { B.enlist(g, 0, 2, BLUE, i, 7) }); petriSystem.update(C.tick); ok(!g.players[0].kin.length, 'Babies are no family')

// --- blooming hexes, vials
g = alone(12); R.soil(g).forEach(function(t) { t.owner = 0 }); g.players.forEach(function(p) { p.grow = 1e9 }); g.drop = 1e9; g.bloom = 0.01; petriSystem.update(C.tick)
var gift = g.events.find(function(e) { return e.kind === 'sprout' && e.how === 'bloom' })
ok(filled(g.players[0]) === 1 && !filled(g.players[1]) && gift.c === g.tiles[gift.tile].c, 'A blooming hex gives its owner a mushroom of its colour')
var names = {}
for (var seed = 1; seed <= 60; seed++) {
    g = alone(seed); g.players.forEach(function(p) { p.grow = 1e9 }); g.bloom = g.drop = 1e9
    g.players[0].cells = row([[2, RED], [4, BLUE]])
    var u = B.enlist(g, 0, 8, RED, g.tiles[C.middle].x, g.tiles[C.middle].z), foe = B.enlist(g, 1, 8, BLUE, -4, -6)
    g.vials.push({ id: ++g.nextId, tile: C.middle }); petriSystem.update(C.tick)
    var e = g.events.find(function(e) { return e.kind === 'crack' }), n = e && e.name
    names[n] = 1
    ok(!g.vials.length && ({ rain: filled(g.players[0]) === 2 + C.vial.rain, double: g.players[0].cells[0].v === 4, giant: u.v === 16, clone: g.units.length === 3, frost: foe.frost > 0, rainbow: u.c === 7 })[n], 'Vial: ' + n)
}
ok(Object.keys(names).length === C.surprises.length, 'Every surprise happens')

// --- the end of a match, help for the one behind
g = fresh(13); g.players[1].hp = -1; petriSystem.update(C.tick); ok(g.phase === 'over' && g.winner === 0 && g.cause === 'mother', 'A fallen mother ends the match')
g = alone(14); g.tiles[C.middle].owner = 0; g.time = C.length - 0.001; petriSystem.update(C.tick); ok(g.winner === 0 && g.cause === 'time', 'At time-out more hexes win')
g = fresh(15); ok(R.hunger(g, 0) === 1, 'Equal land, equal growth'); R.soil(g).forEach(function(t) { t.owner = 1 }); ok(near(R.hunger(g, 0), 1 - C.grow.mercy) && R.hunger(g, 1) === 1, 'Whoever lost the land grows faster')
ok(R.hunger(fresh(15, 0), 1) > 1.3 && R.hunger(fresh(15, 5), 1) === 1, 'Only a beginner gets a slower rival, nobody gets a faster one')
g = fresh(16); g.phase = 'over'; var was = JSON.stringify(g); store.dispatch('P_SLIDE', { o: 0, dir: 'left' }); store.dispatch('P_SEND', { o: 0, cell: 0 }); petriSystem.update(1); ok(JSON.stringify(g) === was, 'Nothing moves after the end')
g = fresh(17); was = JSON.stringify(g); [['P_SLIDE', { o: 5, dir: 'left' }], ['P_SLIDE', { o: 0, dir: 'sideways' }], ['P_SEND', { o: 0, cell: 99 }], ['P_SEND', null]].forEach(function(x) { store.dispatch(x[0], x[1]) }); ok(JSON.stringify(g) === was, 'Broken actions are refused')

// --- the rules of the repository
fs.readdirSync(path.join(src, 'petri')).filter(function(f) { return /\.js$/.test(f) }).forEach(function(f) {
    var text = fs.readFileSync(path.join(src, 'petri', f), 'utf8')
    ok(text.split('\n').length <= 500, f + ' is short enough')
    ok(!/Math\.random|^\s*(import|export)\s/m.test(text), f + ' has no own chance and no modules')
    if (f !== 'main.js') ok(!/Date\.now/.test(text), f + ' does not read the calendar')
})
var page = fs.readFileSync(path.join(src, 'index.html'), 'utf8')
;(page.match(/(?:src|href)="[^"#:]+\?v=\d+"/g) || []).forEach(function(x) { ok(fs.existsSync(path.join(src, x.split('"')[1].split('?')[0])), 'The page asks for a file that exists: ' + x) })
;(fs.readFileSync(path.join(src, 'petri', 'ui.js'), 'utf8').match(/\$\('([\w-]+)'\)/g) || []).forEach(function(x) { var name = x.slice(3, -2); ok(page.indexOf('id="' + name + '"') >= 0, 'The page has #' + name) })

// --- whole matches
// styles[p].level is the skill of side p; the match itself is played on `level`.
function play(seed, styles, level, record) {
    var g = fresh(seed, level), wait = [0.3, 0.43], half = 0
    for (var i = 0; i < C.length / C.tick + 5 && store.state.petri.phase === 'play'; i++) {
        store.tick()
        ;[i % 2, 1 - i % 2].forEach(function(p) {
            wait[p] -= C.tick
            if (wait[p] > 0) return
            var lv = styles[p].level === undefined ? 3 : styles[p].level, a = petriBot.choose(g, p, lv, styles[p])
            wait[p] += C.levels[lv].pace
            if (a) { if (record) record.push([i, a]); store.dispatch(a.type, a) }
        })
        petriSystem.update(C.tick)
        if (!half && g.time >= 40) half = Math.sign(R.land(g, 0) - R.land(g, 1)) || 2
    }
    g.early = half
    return g
}
var part = process.argv[3] || 'all', bought = 0, families = 0
function runs(name) { return part === 'all' || part === name }
var matches = +process.argv[2] || 100, wins = [0, 0, 0], ends = { mother: 0, time: 0, mold: 0 }, times = [], back = 0, behind = 0, endless = 0
if (runs('matches')) { for (seed = 1; seed <= matches; seed++) {
    var record = seed <= 3 ? [] : null
    g = play(seed, [{}, {}], undefined, record)
    if (g.phase !== 'over') { endless++; continue }
    wins[g.winner < 0 ? 2 : g.winner]++; ends[g.cause]++; times.push(Math.round(g.time))
    if (Math.abs(g.early) === 1 && g.winner >= 0) { behind++; if ((g.early > 0 ? 0 : 1) !== g.winner) back++ }
    if (record) {
        delete g.early
        var end = JSON.stringify(g), at = 0
        fresh(seed)
        for (i = 0; i < C.length / C.tick + 5 && store.state.petri.phase === 'play'; i++) { store.tick(); while (at < record.length && record[at][0] === i) { store.dispatch(record[at][1].type, record[at][1]); at++ } petriSystem.update(C.tick) }
        ok(JSON.stringify(store.state.petri) === end, 'Replay is identical, seed ' + seed)
    }
}
times.sort(function(a, b) { return a - b })
ok(!endless, 'Every match ends')
ok(Math.abs(wins[0] - wins[1]) <= 3 * Math.sqrt(matches), 'Both sides of the table are close (' + wins.join('/') + ')')
ok(ends.mother > matches * 0.2 && ends.time > matches * 0.1, 'Both ways to win happen')
ok(back > behind * 0.2, 'Whoever is behind at 40 seconds still wins sometimes (' + back + ' of ' + behind + ')')
console.log('matches', matches, 'first/second/draw', wins.join('/'), 'ends', JSON.stringify(ends), 'seconds min/median/max', times[0], times[times.length >> 1], times[times.length - 1], 'comebacks', back + '/' + behind) }

// Habits against a careful bot: the largest and the smallest share of wins allowed; 1 means only measured.
;[['always keeps the cold', { heat: 0.05 }, 0.55], ['always keeps the middle', { heat: 0.5 }, 0.6], ['always keeps the heat', { heat: 0.95 }, 0.6], ['never looks at the rival', { wits: 0 }, 1], ['swarms with small ones', { big: 4 }, 0.62, 0.36], ['waits for 32', { big: 32 }, 0.64, 0.38], ['never mixes on purpose', { pure: 1 }, 1], ['avoids fusing', { lazy: 1 }, 0.45], ['never barters', { poor: 1 }, 0.5]].forEach(function(x, n) {
    if (!runs('habits' + (n % 2 + 1))) return
    var won = 0
    for (var i = 1; i <= matches; i++) { var p = i % 2, w = play(2000 + i, p ? [{}, x[1]] : [x[1], {}]).winner; if (w === p) won++ }
    console.log('  a bot that ' + x[0] + ' wins ' + won + ' of ' + matches)
    if (x[2] < 1) ok(won <= matches * x[2] && won >= matches * (x[3] || 0), 'The decision matters: a bot that ' + x[0])
})
// The ladder: an average player against every level.
if (runs('ladder')) { var ladder = C.levels.map(function(l, level) { var won = 0; for (var i = 1; i <= matches / 2; i++) if (play(5000 + i, [{ level: 1, wits: 0, big: 8 }, { level: level }], level).winner === 0) won++; return won })
console.log('  an average player wins against levels:', ladder.join(' '), 'of', matches / 2)
ok(ladder[0] > matches * 0.4 && ladder[0] > ladder[3] && ladder[3] > ladder[5], 'The rival grows from easy to hard') }
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
