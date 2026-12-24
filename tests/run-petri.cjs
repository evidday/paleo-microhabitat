// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches] [part]
// Parts that can run side by side: matches, habits1, habits2, habits3, ladder. The rules are checked in every one; no part means everything.
globalThis.window = globalThis
var fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/bot.js', 'petri/journal.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, B = petriBattle, passed = 0, failed = 0, id = 90000, none = function() {}, i, g, me
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function near(a, b) { return Math.abs(a - b) < 1e-9 }
function act(type, o, more) { store.dispatch(type, Object.assign({ o: o }, more)) }
// Without a level the match is an equal one, as between friends.
function fresh(seed, level) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START', { mode: level === undefined ? 'room' : 'solo', level: level || 0 }); return store.state.petri }
function row(list) { var cells = list.map(function(m) { return m && { id: ++id, v: m[0], c: m[1] } }); while (cells.length < 9) cells.push(null); return cells }
function filled(pl) { return pl.cells.filter(Boolean).length }
function total(pl) { return pl.cells.reduce(function(s, m) { return s + (m ? m.v : 0) }, 0) }
function run(seconds) { for (var t = 0; t < seconds; t += C.tick) petriSystem.update(C.tick) }
function until(test, seconds) { for (var t = 0; t < (seconds || 60) && !test(); t += C.tick) petriSystem.update(C.tick); return test() }
// Runs only the fighting part until somebody is gone or the seconds are over.
function fight(g, seconds) { for (var t = 0; t < seconds && g.units.some(function(u) { return u.o === 0 }) && g.units.some(function(u) { return u.o === 1 }); t += C.tick) B.step(g, C.tick, none) }
// An empty table with empty dishes, in the middle of a fight that ends only when somebody is gone.
function alone(seed) { var g = fresh(seed); g.players.forEach(function(p) { p.cells = row([]) }); g.stage = 'fight'; g.left = 1e9; g.drop = 0; return g }
// Both dishes are given and both sides are ready: the fight begins.
function meet(seed, a, b) { var g = fresh(seed); g.players[0].cells = row(a); g.players[1].cells = row(b); g.players.forEach(function(p) { p.ready = true }); petriSystem.update(C.tick); g.drop = 0; return g }
function side(g, o) { return g.units.filter(function(u) { return u.o === o }).reduce(function(s, u) { return s + u.n }, 0) }
function told(g, kind) { return g.events.filter(function(e) { return e.kind === kind }) }
var BLUE = C.BLUE, RED = C.RED, YELLOW = C.YELLOW

// --- my dish: equal ones fuse by themselves
var s = D.add(row([[2, RED], [4, RED], [8, RED]]), 2, RED, 7)
ok(s.v === 16 && s.path.length === 3 && s.path.map(function(p) { return p.v }).join() === '4,8,16' && s.cells.filter(Boolean).length === 1 && s.cells[s.cell].v === 16, 'A newcomer fuses in a chain')
s = D.add(row([[2, RED], [2, BLUE]]), 2, YELLOW, 7); ok(!s.path.length && s.cells.filter(Boolean).length === 3, 'Colours never mix')
s = D.add(row([[4, RED]]), 2, RED, 7); ok(!s.path.length, 'Different numbers never fuse')
;[[BLUE, 0], [RED, 0], [6, 1], [3, 1], [YELLOW, 2], [5, 2]].forEach(function(x) { ok(Math.floor(D.add(row([]), 2, x[0], 7).cell / 3) === x[1], 'Everybody has a favourite row: ' + C.kinds[x[0]].name) })
var packed = [[8, 1], [16, 1], [32, 1], [8, 2], [4, 2], [32, 2], [8, 4], [16, 4], [32, 4]]
s = D.add(row(packed), 8, 6, 7); ok(s.kicked && s.kicked.v === 4 && s.cell === 4 && s.cells[4].c === 6, 'In a full dish a bigger one takes the place of the smallest')
ok(!D.add(row(packed), 2, 6, 7) && D.add(row(packed), 4, 2, 7).v === 4 * 2 * 2 * 1 && D.add(row(packed), 4, 2, 7).path.length === 2, 'A smaller one finds no place, but a twin always does')
ok(!D.add(row([[C.maxValue, RED]]), C.maxValue, RED, 7).path.length, 'The biggest mushroom does not fuse')

// --- poke one of three
g = fresh(1); me = g.players[0]
ok(filled(me) === 3 && me.cells.every(function(m, n) { var w = g.players[1].cells[n]; return !m === !w && (!m || m.v === w.v && m.c === w.c) }) && JSON.stringify(me.drops) === JSON.stringify(g.players[1].drops), 'Both start with the same handful and the same drops')
var was = JSON.stringify([me.cells, me.offer]); run(20); ok(JSON.stringify([me.cells, me.offer]) === was && g.stage === 'grow', 'Nothing happens by itself, however long one thinks')
ok(R.turn(g, 0) === 'pick' && me.offer.list.length === 3, 'Three samples')
me.offer = { id: 1, list: [{ v: 2, c: RED, strain: '' }, { v: 4, c: 6, strain: '' }, { v: 0, c: 0, strain: 'fist' }] }
act('P_PICK', 0, { i: 7 }); act('P_PICK', 0); ok(me.offer.id === 1, 'There are only three')
act('P_PICK', 0, { i: 0 }); ok(me.drops[RED] === 1 && me.cells.some(function(m) { return m && m.v === 4 && m.c === RED }) && filled(me) === 3 && me.offer.id !== 1, 'It costs a drop of its colour, fuses with its twin, and three new ones come')
me.offer = { id: 2, list: [{ v: 4, c: 6, strain: '' }] }; act('P_PICK', 0, { i: 0 }); ok(!me.drops[RED] && me.drops[YELLOW] === 1 && filled(me) === 4, 'An orange one costs a red drop and a yellow one')
me.offer = { id: 3, list: [{ v: 2, c: RED, strain: '' }] }; act('P_PICK', 0, { i: 0 }); ok(me.offer.id === 3 && filled(me) === 4, 'No drop, no mushroom'); ok(R.turn(g, 0) === 'ready', 'Nothing can be bought: to the fight')
me.drops = { 1: 1, 2: 1, 4: 1 }; me.offer = { id: 4, list: [{ v: 0, c: 0, strain: 'fist' }] }; act('P_PICK', 0, { i: 0 }); ok(me.strains.fist === 1 && filled(me) === 4 && me.drops[1] + me.drops[2] + me.drops[4] === 0, 'A flask costs a drop of every colour and stays for the whole match')
var few = 0, equal = 0, flasks = 0, mixed = 0
for (i = 1; i <= 150; i++) {
    g = fresh(i); me = g.players[0]; g.round = i % C.rounds
    var pull = me.offer.list.findIndex(function(x) { return R.can(me, x) }); me.drops = { 1: 3, 2: 2, 4: 1 + i % 2 }; act('P_PICK', 0, { i: pull }); var l = me.offer.list
    if (l.filter(function(x) { return R.can(me, x) }).length < 2) few++
    l.forEach(function(x, n) { if (x.strain) { flasks++; if (!g.round) equal++ } if (R.bits(x.c).length > 1) mixed++; l.forEach(function(y, k) { if (n < k && x.c === y.c && x.v === y.v && x.strain === y.strain) equal++ }) })
}
ok(!equal, 'Three different ones, no flask in the first round'); ok(few < 5, 'While there are drops, two of three can be bought (' + few + ' of 150 not)'); ok(flasks > 15 && flasks < 90 && mixed > 60, 'Flasks and mushrooms of two colours happen')

// --- the order in the dish
g = fresh(2); me = g.players[0]; var at = me.cells.findIndex(Boolean), free = me.cells.findIndex(function(m) { return !m }), who = me.cells[at].id
act('P_MOVE', 0, { a: at, b: free }); ok(me.cells[free].id === who && !me.cells[at], 'A mushroom can be put elsewhere'); act('P_MOVE', 0, { a: free, b: 99 }); act('P_MOVE', 0, { a: at, b: free }); act('P_MOVE', 0, {}); ok(me.cells[free].id === who && me.cells.length === 9, 'But not outside, and an empty place does not move')

// --- the shared dish and its food
g = fresh(3)
ok(g.tiles.length === 39 && R.soil(g).length === 37, 'Thirty-seven hexes and two mothers')
ok(R.soil(g).filter(function(t) { return t.food > 0 }).length === C.food.pairs * 2 && g.tiles.every(function(t) { var m = g.tiles[R.mirror(t.id)]; return t.food === m.food && t.c === m.c && t.life === m.life }), 'Food grows in mirrored pairs, the same for both sides')
ok(R.soil(g).every(function(t) { return Math.hypot(t.x, t.z) < C.round }), 'Every hex can be walked on')
var lost = { x: 40, z: -30 }; R.inside(lost); ok(Math.hypot(lost.x, lost.z) <= C.round + 1e-9, 'Nobody walks through the glass')
function bare(seed) { var g = alone(seed); R.soil(g).forEach(function(t) { t.food = 0 }); g.sprout = 99; return g }
g = bare(4); me = g.players[0]; var t = g.tiles[C.middle], u = B.enlist(g, 0, 8, RED, t.x, t.z); t.food = 1; t.c = BLUE; t.life = 99; me.drops = { 1: 0, 2: 0, 4: 0 }
for (i = 0; i < 40; i++) B.step(g, C.tick, none); ok(me.drops[BLUE] === 1 && !t.food && me.eaten === 1, 'Whoever stands on food eats it and gets a drop of its colour')
g = bare(5); t = g.tiles[C.middle]; t.food = 1; t.c = RED; t.life = 0.4; run(0.5); u = g.units[0]
ok(t.mold > 0 && !t.food && told(g, 'rot').length === 1 && g.units.length === 1 && u.o === B.MOLD && u.home === t.id, 'Food that lay too long goes bad and gets up')
var hero = B.enlist(g, 0, 64, RED, t.x, t.z + 0.6); g.left = 1e9; g.over = true; until(function() { return !g.units.some(function(w) { return w.o === B.MOLD }) }, 20)
ok(!t.mold && told(g, 'food').some(function(e) { return e.tile === t.id }) && (t.food > 0 || g.players[0].eaten === 1), 'A beaten lump gives the hex back with food on it')
g = bare(6); u = B.enlist(g, B.MOLD, 8, 0, 0, 0); t = R.soil(g).filter(function(w) { return Math.hypot(w.x, w.z) > 5 })[0]; t.food = 1; t.life = 1e9; for (i = 0; i < 800 && t.food > 0; i++) B.step(g, C.tick, none); ok(t.mold > 0, 'A lump crawls to food and spoils it')
g = bare(7); u = B.enlist(g, 0, 16, BLUE, 0, 1); B.enlist(g, B.MOLD, 8, 0, 0, 0); for (i = 0; i < 60; i++) B.step(g, C.tick, none); ok(u.n < 16, 'And it bites')

// --- warmth and cold
function walk(lamp, seconds) { var g = bare(8), u = B.enlist(g, 0, 8, RED, 0, 6); B.enlist(g, 1, 8, RED, 0, -9).frost = 99; if (lamp) act('P_LAMP', 0, lamp); for (var i = 0; i < seconds / C.tick; i++) B.step(g, C.tick, none); return u }
ok(walk({ x: 7, z: 5 }, 2.5).x > 3 && Math.abs(walk(null, 2.5).x) < 0.01, 'Mushrooms run to the warm place')
g = bare(9); u = B.enlist(g, 0, 8, RED, 0, 0); act('P_LAMP', 0, { x: 0, z: 0 }); foe = B.enlist(g, 1, 64, BLUE, 0, -0.9); for (i = 0; i < 100; i++) B.step(g, C.tick, none); var hot = 64 - foe.n
g = bare(9); u = B.enlist(g, 0, 8, RED, 0, 0); var foe = B.enlist(g, 1, 64, BLUE, 0, -0.9); for (i = 0; i < 100; i++) B.step(g, C.tick, none); ok(hot > 0 && foe.n < 64 && isFinite(u.x) && hot > (64 - foe.n) * 0.9, 'In the light they strike no weaker')
g = bare(10); u = B.enlist(g, 0, 8, RED, 0, 3); act('P_LAMP', 0, { x: 0, z: 3 }); for (i = 0; i < 40; i++) B.step(g, C.tick, none); ok(isFinite(u.x) && u.heard === g.players[0].lamp.id, 'Whoever is already there stays a normal mushroom')
g = fresh(11); act('P_LAMP', 0, { x: 2, z: 3 }); ok(g.players[0].lamp.x === 2, 'The lamp can be set before the fight'); act('P_LAMP', 0, { x: 'a', z: 1 }); act('P_LAMP', 0, { x: null, z: 1 }); act('P_LAMP', 0); ok(g.players[0].lamp.x === 2, 'A broken lamp is refused')
act('P_LAMP', 0, { x: 900, z: 0 }); ok(g.players[0].lamp.x <= C.round, 'The lamp stays in the dish')
g = bare(12); B.enlist(g, 0, 8, RED, 0, 6); foe = B.enlist(g, 1, 8, RED, 0, -5); var far = B.enlist(g, 1, 8, RED, 7, -5), lump = B.enlist(g, B.MOLD, 8, 0, 1, -5)
act('P_THROW', 0, { x: 'a', z: 0 }); act('P_THROW', 0); ok(g.players[0].ice === 1, 'A broken throw is refused')
act('P_THROW', 0, { x: 0, z: -5 }); ok(g.players[0].ice === 0 && g.throws.length === 1, 'A flask flies'); run(C.ice.fly + 0.1); ok(foe.frost > 1 && lump.frost > 1 && !far.frost && !g.units[0].frost && !g.throws.length, 'It freezes rivals and mold in a circle and nobody else')
act('P_THROW', 0, { x: 0, z: 0 }); ok(!g.throws.length, 'The second one waits for the next fight'); g = fresh(12); act('P_THROW', 0, { x: 0, z: 0 }); ok(g.players[0].ice === 1, 'No throws while growing')

// --- the whole dish goes to the fight in its own order
g = fresh(13); me = g.players[0]; act('P_READY', 0); run(1); ok(g.stage === 'grow' && me.ready && R.turn(g, 0) === 'wait', 'One waits for the other'); act('P_PICK', 0, { i: 0 }); act('P_MOVE', 0, { a: 0, b: 1 }); ok(filled(me) === 3, 'Whoever is ready does not change the dish'); act('P_READY', 1); petriSystem.update(C.tick)
ok(g.stage === 'fight' && g.units.length === filled(me) * 2 && g.left > C.fight.time - 1, 'Both are ready: everybody jumps on the field')
g = meet(14, [[8, RED], null, [8, BLUE], null, null, null, [4, YELLOW]], [[8, RED]])
u = g.units.filter(function(u) { return u.o === 0 }); var post = [0, 2, 6].map(function(n) { return R.post(0, n) })
ok(post[0].x < 0 && post[1].x > 0 && post[2].z > post[0].z && near(R.post(1, 2).x, -post[1].x) && near(R.post(1, 2).z, -post[1].z), 'The upper row of the dish is the front one, the rival is mirrored')
ok(filled(g.players[0]) === 3 && g.units.length === 4 && u.every(function(w) { return g.players[0].cells.some(function(m) { return m && m.id === w.home }) }), 'The dish keeps its mushrooms: the team comes back')
g = fresh(15); act('P_READY', 0); run(C.patience - 1); ok(g.stage === 'grow', 'A friend has some time'); run(2); ok(g.stage === 'fight', 'But not for ever')
g = fresh(16); g.tiles[C.middle].mold = 1; g.players.forEach(function(p) { p.ready = true }); petriSystem.update(C.tick); ok(g.units.filter(function(w) { return w.o === B.MOLD && w.home === C.middle }).length === 1, 'Rotten hexes get up in the next fight')
g = fresh(17); g.players.forEach(function(p) { p.ready = true }); petriSystem.update(C.tick); g.over = false; var early = told(g, 'food').length; until(function() { return g.sprout >= C.food.later || g.stage !== 'fight' }, 24); ok(told(g, 'food').length > early, 'New food comes up while they fight')

// --- species
function crowd(small, big) { var g = bare(19), i; for (i = 0; i < big[0] / small[0]; i++) B.enlist(g, 0, small[0], small[1], (i - 3) * 0.6, 1.2); B.enlist(g, 1, big[0], big[1], 0, -0.8); fight(g, 60); return side(g, 0) - side(g, 1) }
ok(crowd([4, RED], [32, RED]) < 0, 'A fused one is stronger than the same sum in small ones')
function blasted(list) { var g = bare(19), was; list.forEach(function(v, n) { B.enlist(g, 0, v, RED, (n - (list.length - 1) / 2) * 0.6, 1.2) }); was = side(g, 0); B.enlist(g, 1, 16, 6, 0, -0.8); fight(g, 60); return was - side(g, 0) }
ok(blasted([4, 4, 4, 4, 4, 4, 4, 4]) > blasted([32]) * 1.5, 'A bomb is the answer to a crowd')
g = bare(20); B.enlist(g, 0, 16, 6, 0, 0.5); B.enlist(g, 1, 8, RED, -0.4, -0.4); B.enlist(g, 1, 8, RED, 0.4, -0.4); for (i = 0; i < 13; i++) B.step(g, C.tick, none); ok(!side(g, 0) && side(g, 1) < 8, 'A bomb hits everybody around and is gone')
g = bare(21); var hurt = B.enlist(g, 0, 16, BLUE, 0, 1); hurt.n = 4; B.enlist(g, 0, 16, 5, 0.6, 1.6); for (i = 0; i < 60; i++) B.step(g, C.tick, none); ok(hurt.n > 4 && hurt.n <= hurt.v, 'A healer mends, never above the number')
g = bare(22); B.enlist(g, 0, 32, 3, 0, 0.5); B.enlist(g, 1, 8, RED, 0, -0.4); for (i = 0; i < 400 && side(g, 1); i++) B.step(g, C.tick, none); ok(g.units.filter(function(u) { return u.o === 0 }).length === 2, 'The one beaten by a hypnotist gets up for him')
g = bare(23); B.enlist(g, 0, 16, 7, 0, 0).n = 0; B.step(g, C.tick, none); ok(g.units.length === 3 && g.units.map(function(u) { return u.c }).sort().join() === '1,2,4', 'A rainbow falls apart into three colours')

// --- the end of a fight: a leap, tears, leftovers, home
g = meet(37, [[64, RED], [64, RED]], [[4, BLUE]]); g.sprout = 99; until(function() { return g.over }); ok(g.left <= C.fight.rout, 'The beaten side is gone: a few seconds to eat')
g.players[1].drops = { 1: 0, 2: C.drops.max, 4: 0 }; until(function() { return g.stage === 'mold' }); var leap = told(g, 'leap')[0]
ok(leap && leap.o === 0 && leap.harm > 30 && g.players[1].hp === C.mother - leap.harm && g.players[0].hp === C.mother && g.victor === 0, 'The survivors leap on the mother')
ok(leap.tears.join() === '1,4' && g.players[1].drops[1] === 1 && g.players[1].drops[2] === C.drops.max, 'A hurt mother cries a drop of every colour, never above the limit')
R.soil(g)[3].food = 1; until(function() { return g.stage === 'grow' }); ok(g.round === 1 && filled(g.players[0]) === 2 && filled(g.players[1]) === 1 && !g.units.length && !g.players[0].lamp, 'Then both teams are at home, the beaten one too'); ok(R.soil(g)[3].mold > 0, 'What nobody ate has rotted')
ok(R.share(fresh(39, 0), 1) < 0.7 && R.share(fresh(39, 0), 0) === 1 && R.share(fresh(39), 1) === 1, 'Only a beginner gets a hungry rival')
function later(dew) { var g = fresh(40); g.players[0].drops = { 1: 0, 2: 0, 4: 0 }; if (dew) g.players[0].strains.dew = dew; g.stage = 'mold'; g.rotted = true; g.left = 0.01; petriSystem.update(C.tick); return g.players[0].drops }
ok(C.primaries.every(function(c) { return later(0)[c] === C.drops.round && later(2)[c] === C.drops.round + 2 }), 'Every round brings drops, dew brings more')

// --- mutations: with one of them a mirror fight is won
;['fist', 'coat', 'spring', 'spike', 'leech', 'bang', 'heir'].forEach(function(k) {
    var g = bare(30), i; g.players[0].strains[k] = 1
    for (i = 0; i < 4; i++) { B.enlist(g, 0, 8, RED, i - 1.5, 1.2); B.enlist(g, 1, 8, RED, 1.5 - i, -1.2) }
    fight(g, 60); ok(side(g, 0) > side(g, 1), 'A mutation helps: ' + k)
})
function hits(n) { var g = bare(31), foe; if (n) g.players[0].strains.fist = n; B.enlist(g, 0, 8, RED, 0, 0.5).cool = 0; foe = B.enlist(g, 1, 64, RED, 0, -0.5); B.step(g, C.tick, none); return 64 - foe.n }
ok(hits(2) - hits(1) > 0.2 && hits(1) - hits(0) > 0.2, 'Equal mutations stack')
function scrub(broom) { var g = bare(27), n = 0; if (broom) g.players[0].strains.broom = 1; B.enlist(g, 0, 32, BLUE, 0, 0); B.enlist(g, B.MOLD, 32, 0, 0, -0.8); while (g.units.length > 1 && n++ < 900) B.step(g, C.tick, none); return n } ok(scrub(true) * 1.8 < scrub(false), 'A broom beats mold faster')
g = fresh(43); g.players[0].strains.twin = 1; g.players[0].cells = row([[8, RED], [8, BLUE], [16, RED]]); g.players[1].cells = row([[8, RED]]); g.players.forEach(function(p) { p.ready = true }); petriSystem.update(C.tick); ok(g.units.filter(function(u) { return u.o === 0 }).length === 4 && filled(g.players[0]) === 3, 'Every third one fights with a twin')

// --- vials
var names = {}
for (var seed = 1; seed <= 60; seed++) {
    g = bare(seed); u = B.enlist(g, 0, 8, RED, g.tiles[C.middle].x, g.tiles[C.middle].z); foe = B.enlist(g, 1, 8, BLUE, -4, -6); var small = B.enlist(g, 0, 2, RED, 3, 6)
    g.vials.push({ id: ++g.nextId, tile: C.middle }); petriSystem.update(C.tick)
    var e = told(g, 'crack')[0], n = e && e.name
    names[n] = 1
    ok(!g.vials.length && ({ rain: g.units.length === 3 + C.vial.rain, double: small.v === 4, giant: u.v === 16, clone: g.units.length === 4, frost: foe.frost > 0, rainbow: u.c === 7 })[n], 'Vial: ' + n)
}
ok(Object.keys(names).length === C.surprises.length, 'Every surprise happens')

// --- the end of a match
g = meet(44, [[128, RED], [128, YELLOW]], [[2, BLUE]]); until(function() { return g.phase === 'over' }); ok(g.winner === 0 && g.cause === 'mother' && g.round === 0, 'A fallen mother ends the match')
function last(prepare) { var g = fresh(45); R.soil(g).forEach(function(t) { t.food = 0 }); prepare(g, R.soil(g)); g.stage = 'mold'; g.round = C.rounds - 1; g.left = C.after.time; run(C.after.time + 0.1); return g }
g = last(function(g) { g.players[1].hp = 40 }); ok(g.winner === 0 && g.cause === 'time', 'After the last round the healthier mother wins'); ok(last(none).winner === -1, 'Or it is a draw')
g = last(function(g, l) { l.slice(0, C.mold.limit).forEach(function(t) { t.mold = 1 }) }); ok(g.winner === -1 && g.cause === 'mold', 'Mold can win too')
g = fresh(16); g.phase = 'over'; was = JSON.stringify(g); act('P_PICK', 0, { i: 0 }); act('P_READY', 0); act('P_LAMP', 0, { x: 0, z: 0 }); petriSystem.update(1); ok(JSON.stringify(g) === was, 'Nothing moves after the end')
g = fresh(17); was = JSON.stringify(g); [['P_PICK', { o: 5, i: 0 }], ['P_PICK', { o: 0, i: 99 }], ['P_PICK', null], ['P_READY', {}], ['P_THROW', null], ['P_MOVE', { o: 0, a: 'x', b: 0 }], ['P_LAMP', { o: 9, x: 0, z: 0 }]].forEach(function(x) { store.dispatch(x[0], x[1]) }); ok(JSON.stringify(g) === was, 'Broken actions are refused')

// --- the rules of the repository
fs.readdirSync(path.join(src, 'petri')).filter(function(f) { return /\.js$/.test(f) }).forEach(function(f) {
    var text = fs.readFileSync(path.join(src, 'petri', f), 'utf8')
    ok(text.split('\n').length <= 500, f + ' is short enough')
    ok(!/Math\.random|^\s*(import|export)\s/m.test(text), f + ' has no own chance and no modules')
    if (f !== 'main.js') ok(!/Date\.now/.test(text), f + ' does not read the calendar')
})
ok(!fs.existsSync(path.join(src, '__lab.js')), 'No helper of the workshop is left in the game')
var page = fs.readFileSync(path.join(src, 'index.html'), 'utf8')
var asked = page.match(/(?:src|href)="[^"#:]+\?v=[\d.]+"/g) || []
ok(asked.length > 20 && asked.length === (page.match(/<script src=/g) || []).length + (page.match(/<link rel="stylesheet"/g) || []).length, 'Every file of the page has a version: ' + asked.length)
asked.forEach(function(x) { ok(fs.existsSync(path.join(src, x.split('"')[1].split('?')[0])), 'The page asks for a file that exists: ' + x) })
;(fs.readFileSync(path.join(src, 'petri', 'ui.js'), 'utf8').match(/\$\('([\w-]+)'\)/g) || []).forEach(function(x) { var name = x.slice(3, -2); ok(page.indexOf('id="' + name + '"') >= 0, 'The page has #' + name) })

// --- whole matches
// styles[p].level is the skill of side p; the match itself is played on `level`.
function play(seed, styles, level, record, watch) {
    var g = fresh(seed, level), wait = [0.3, 0.43], i, stage
    for (i = 0; i < 40000 && g.phase === 'play'; i++) {
        store.tick()
        ;[i % 2, 1 - i % 2].forEach(function(p) {
            wait[p] -= C.tick
            if (wait[p] > 0) return
            var lv = styles[p].level === undefined ? 3 : styles[p].level, a = petriBot.choose(g, p, lv, styles[p])
            wait[p] += g.stage === 'fight' ? C.levels[lv].pace : C.tick
            if (a) { if (record) record.push([i, a]); store.dispatch(a.type, a) }
        })
        stage = g.stage
        petriSystem.update(C.tick)
        if (watch && stage !== g.stage) watch(g, stage)
    }
    store.history.length = 0
    return g
}
var part = process.argv[3] || 'all', matches = +process.argv[2] || 100
function runs(name) { return part === 'all' || part === name }
if (runs('matches')) {
    var wins = [0, 0, 0], ends = { mother: 0, time: 0, mold: 0 }, fights = [], sums = [], lumps = 0, broken = 0, back = 0, behind = 0, endless = 0, since = 0, second = -1
    for (seed = 1; seed <= matches; seed++) {
        var record = seed <= 3 ? [] : null
        second = -1
        g = play(seed, [{}, {}], undefined, record, function(g, from) {
            if (g.stage === 'fight') { since = g.time; sums[g.round] = sums[g.round] || []; g.players.forEach(function(p) { sums[g.round].push(total(p)) }); lumps += R.rotten(g) }
            if (g.units.some(function(u) { return !isFinite(u.x + u.z + u.n) })) broken++
            if (from === 'fight') { fights.push(g.time - since); if (g.round === 1) second = g.victor }
        })
        if (g.phase !== 'over') { endless++; continue }
        wins[g.winner < 0 ? 2 : g.winner]++; ends[g.cause]++
        if (second >= 0 && g.winner >= 0) { behind++; if (second !== g.winner) back++ }
        if (record) {
            var end = JSON.stringify(g), at = 0
            g = fresh(seed)
            for (i = 0; i < 40000 && g.phase === 'play'; i++) { store.tick(); while (at < record.length && record[at][0] === i) { store.dispatch(record[at][1].type, record[at][1]); at++ } petriSystem.update(C.tick) }
            ok(JSON.stringify(g) === end, 'Replay is identical, seed ' + seed)
        }
    }
    var average = function(a) { return Math.round(a.reduce(function(x, y) { return x + y }, 0) / a.length * 10) / 10 }
    ok(!endless, 'Every match ends')
    ok(Math.abs(wins[0] - wins[1]) <= 3 * Math.sqrt(matches), 'Both sides of the table are close (' + wins.join('/') + ')')
    ok(!broken, 'Nobody gets lost on the field')
    ok(ends.mother > matches * 0.6 && ends.mold <= matches * 0.1, 'Matches are decided by mothers, mold wins rarely')
    ok(lumps > fights.length, 'Something rots in most rounds')
    ok(back > behind * 0.25, 'Whoever loses the second fight still wins often (' + back + ' of ' + behind + ')')
    ok(average(fights) > 12 && average(fights) < 24 && Math.max.apply(null, fights) <= C.fight.time + 0.1, 'Fights are short (' + average(fights) + ')')
    ok(sums.every(function(x, k) { return !k || average(x) > average(sums[k - 1]) * 1.1 }), 'The dish grows from round to round')
    console.log('matches', matches, 'first/second/draw', wins.join('/'), 'ends', JSON.stringify(ends), 'fight seconds', average(fights), 'sum in the dish', sums.map(average).join(' '), 'comebacks', back + '/' + behind)
}
// Habits against a careful bot: the largest and the smallest share of wins allowed; 1 means only measured.
;[['never uses the lamp', { dark: 1 }, 0.46, 0.12], ['puts the lamp anywhere', { wild: 1 }, 0.35], ['pokes blindly', { blind: 1 }, 0.4], ['avoids fusing', { lazy: 1 }, 0.4], ['throws no ice', { clumsy: 1 }, 0.46, 0.1], ['never takes a flask', { plain: 1 }, 0.5, 0.15],
    ['loves blue', { love: 1 }, 0.62, 0.2], ['loves red', { love: 2 }, 0.62, 0.25], ['loves yellow', { love: 4 }, 0.65, 0.25]].forEach(function(x, n) {
    if (!runs('habits' + (n % 3 + 1))) return
    var won = 0
    for (var i = 1; i <= matches; i++) { var p = i % 2, w = play(2000 + i, p ? [{}, x[1]] : [x[1], {}]).winner; if (w === p) won++ }
    console.log('  a bot that ' + x[0] + ' wins ' + won + ' of ' + matches)
    if (x[2] < 1) ok(won <= matches * x[2] && won >= matches * (x[3] || 0), 'The decision matters: a bot that ' + x[0])
})
// The ladder: an average player against every level.
if (runs('ladder')) {
    var ladder = C.levels.map(function(l, level) { var won = 0; for (var i = 1; i <= matches / 2; i++) if (play(5000 + i, [{ level: 1, wits: 0.4 }, { level: level }], level).winner === 0) won++; return won })
    console.log('  an average player wins against levels:', ladder.join(' '), 'of', matches / 2)
    ok(ladder[0] > matches * 0.35 && ladder[0] > ladder[2] && ladder[2] > ladder[5], 'The rival grows from easy to hard')
}
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
