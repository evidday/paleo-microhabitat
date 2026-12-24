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
// A dish of [number, species] pairs in the order of its places.
function row(list) { var cells = list.map(function(m) { return m && { id: ++id, v: m[0], c: m[1] } }); while (cells.length < D.ALL) cells.push(null); return cells }
function filled(pl) { return pl.cells.filter(Boolean).length }
function total(pl) { return pl.cells.reduce(function(s, m) { return s + (m ? m.v : 0) }, 0) }
function run(seconds) { for (var t = 0; t < seconds; t += C.tick) petriSystem.update(C.tick) }
function until(test, seconds) { for (var t = 0; t < (seconds || 60) && !test(); t += C.tick) petriSystem.update(C.tick); return test() }
// Runs only the fighting part until somebody is gone or the seconds are over.
function fight(g, seconds) { for (var t = 0; t < seconds && g.units.some(function(u) { return u.o === 0 }) && g.units.some(function(u) { return u.o === 1 }); t += C.tick) B.step(g, C.tick, none) }
function steps(g, n) { for (var i = 0; i < n; i++) B.step(g, C.tick, none) }
// An empty field without broth, in the middle of a fight that ends only when somebody is gone.
function bare(seed) { var g = fresh(seed); g.players.forEach(function(p) { p.cells = row([]) }); g.stage = 'fight'; g.left = 1e9; g.pools = []; g.over = false; return g }
// Both dishes are given and both sides went to the field; `aims` sends them to the pools.
function meet(seed, a, b, aims) {
    var g = fresh(seed)
    g.players[0].cells = row(a); g.players[1].cells = row(b); g.players.forEach(function(p) { p.step = 'ready' })
    petriSystem.update(C.tick)
    if (aims) { act('P_AIM', 0, { i: aims[0] }); act('P_AIM', 1, { i: aims[1] }); petriSystem.update(C.tick) }
    return g
}
function side(g, o) { return g.units.filter(function(u) { return u.o === o }).reduce(function(s, u) { return s + u.n }, 0) }
function told(g, kind) { return g.events.filter(function(e) { return e.kind === kind }) }
function one(v, c) { return { id: ++id, v: v, c: c } }
var BLUE = C.BLUE, RED = C.RED, YELLOW = C.YELLOW, GREEN = 5, PURPLE = 3, BOMB = 6, SLEEPY = 7

// --- the shop: five by chance, as many as the drops allow
g = fresh(1); me = g.players[0]
ok(me.step === 'pick' && me.shelf.length === C.shelf && !filled(me) && me.drops === C.drops.start, 'The match begins in the shop with an empty dish')
var was = JSON.stringify(me); run(30); ok(JSON.stringify(me) === was && g.stage === 'grow', 'Nothing happens by itself, however long one thinks')
me.shelf = [one(4, RED), one(2, RED), one(2, RED), one(16, BLUE), one(2, GREEN)]; me.drops = 9
act('P_BUY', 0, { i: 0 }); ok(me.drops === 5 && filled(me) === 1 && !me.shelf[0] && me.shelf[1], 'A mushroom costs its number, the others wait')
act('P_BUY', 0, { i: 3 }); ok(me.drops === 5 && filled(me) === 1, 'Not enough drops, no mushroom')
act('P_BUY', 0, { i: 0 }); act('P_BUY', 0, { i: 99 }); act('P_BUY', 0); ok(filled(me) === 1, 'An empty place of the shelf sells nothing')
act('P_BUY', 0, { i: 1 }); act('P_BUY', 0, { i: 2 }); ok(filled(me) === 3 && me.drops === 1, 'Equal ones do not fuse by themselves: that is my work')
act('P_FUSE', 0, { b: me.cells.findIndex(Boolean) }); act('P_READY', 0); act('P_SELL', 0, { a: me.cells.findIndex(Boolean) }); ok(filled(me) === 3 && me.step === 'pick', 'In the shop one only takes')
was = me.shelf.slice(); act('P_SHAKE', 0); ok(me.drops === 0 && me.shelf.every(function(m, n) { return m && m !== was[n] }), 'A drop brings five new ones'); was = JSON.stringify(me.shelf); act('P_SHAKE', 0); ok(JSON.stringify(me.shelf) === was, 'Without drops nothing new comes')
me.drops = 2; me.shelf = [null, null, one(2, BLUE), null, null]; act('P_BUY', 0, { i: 2 }); ok(me.shelf.every(Boolean) && me.drops === 0, 'An empty shelf is filled for nothing')
me.cells = row(Array.from({ length: D.ALL }, function(x, n) { return [n ? 4 : 2, [RED, BLUE, YELLOW, GREEN][n % 4]] })); me.shelf[0] = one(2, RED); me.shelf[1] = one(8, RED); me.drops = 20
ok(R.no(me, me.shelf[1]) === 'room' && !R.no(me, me.shelf[0]), 'In a full dish only a twin finds a place'); act('P_BUY', 0, { i: 0 }); ok(me.cells[0].v === 4 && filled(me) === D.ALL && me.drops === 18, 'It fuses with its twin at once')
var seen = {}, largest = []
for (i = 1; i <= 150; i++) { g = fresh(i); g.round = i % C.rounds; g.players[0].drops = 9; act('P_SHAKE', 0); g.players[0].shelf.forEach(function(m) { seen[m.c] = 1; largest[g.round] = Math.max(largest[g.round] || 0, m.v); if (m.v > C.kinds[m.c].most) failed++ }) }
ok(Object.keys(seen).length === 7 && largest[0] === 4 && largest[C.rounds - 1] === 32, 'All species come, and later bigger ones (' + largest.join(' ') + ')')

// --- the dish: pairs, selling, heat
g = fresh(2); me = g.players[0]; act('P_DISH', 0); ok(me.step === 'dish', 'From the shop to the dish'); act('P_BUY', 0, { i: 0 }); ok(!filled(me), 'Nothing is sold there'); act('P_SHOP', 0); ok(me.step === 'pick', 'And back for more'); act('P_DISH', 0)
me.cells = row([[4, RED], [4, RED], [4, BLUE], [8, RED], null, [4, RED]]); var who = me.cells[1].id
ok(D.twin(me.cells, 0) === 1 && D.twin(me.cells, 2) < 0 && D.twin(me.cells, 3) < 0 && D.twin(me.cells, 4) < 0, 'The nearest twin has the same number and species')
act('P_FUSE', 0, { b: 1 }); ok(me.cells[1].v === 8 && me.cells[1].id === who && !me.cells[0] && filled(me) === 4, 'A tap calls the twin, two become one')
act('P_FUSE', 0, { a: 1, b: 2 }); act('P_FUSE', 0, { a: 1, b: 1 }); act('P_FUSE', 0, { b: 2 }); act('P_FUSE', 0, {}); ok(filled(me) === 4, 'Different ones never fuse')
act('P_FUSE', 0, { a: 1, b: 3 }); ok(me.cells[3].v === 16 && told(g, 'fuse').pop().star, 'A dragged one fuses where it was put; the boxer has got his trick')
var had = me.drops; act('P_SELL', 0, { a: 3 }); ok(!me.cells[3] && me.drops === had + 16, 'Whoever is taken out turns into the same drops'); act('P_SELL', 0, { a: 3 }); act('P_SELL', 0, {}); ok(me.drops === had + 16, 'Only once')
ok(!D.heat(row(Array(C.cozy).fill([2, RED]))) && D.heat(row(Array(C.cozy + 3).fill([2, RED]))) === 3, 'Every mushroom above ' + C.cozy + ' heats')
function warm(n, rot) { var g = fresh(3), p = g.players[0]; p.cells = row(Array.from({ length: n }, function(x, k) { return [k ? 4 : 2, k % 2 ? RED : BLUE] })); (rot || []).forEach(function(i) { p.rot[i] = 1 }); g.stage = 'mold'; g.rotted = g.bitten = true; g.left = 0.01; petriSystem.update(C.tick); return p }
me = warm(C.cozy + 2); ok(me.rot.filter(Boolean).length === 2 && filled(me) === C.cozy + 2, 'After the fight the heat costs free places')
me = warm(D.ALL); ok(filled(me) === C.cozy && me.rot.filter(Boolean).length === D.ALL - C.cozy && !me.cells[0], 'With no free place it costs the smallest mushrooms')
me = warm(3, [9, 10, 15]); ok(me.rot.filter(Boolean).length === 3 - C.clean, 'In a cool dish places get clean')
ok(D.seat(row([]), Array(D.ALL).fill(1), one(2, RED)) < 0 && D.doomed(row(Array(C.cozy + 1).fill([2, RED])), Array(D.ALL).fill(0)).length === 1, 'Nobody stands in mold, and the doomed place is known before')

// --- gifts
g = fresh(4); g.round = C.gifts.rounds[0] - 1; g.stage = 'mold'; g.rotted = g.bitten = true; g.left = 0.01; petriSystem.update(C.tick); me = g.players[0]
ok(me.step === 'gift' && me.gifts.length === C.gifts.count && me.gifts.every(function(k, n) { return C.strains[k] && me.gifts.indexOf(k) === n }), 'Some rounds begin with three different gifts')
act('P_BUY', 0, { i: 0 }); act('P_GIFT', 0, { i: 9 }); ok(me.step === 'gift' && !filled(me), 'First the gift'); var gift = me.gifts[1]; act('P_GIFT', 0, { i: 1 }); ok(me.strains[gift] === 1 && me.step === 'pick' && !me.gifts.length, 'One of three, then the shop'); act('P_GIFT', 0, { i: 0 }); ok(Object.keys(me.strains).length === 1, 'Only one')

// --- the shared dish
g = fresh(5)
ok(g.tiles.length === 39 && g.tiles.filter(function(t) { return t.kind === 'mother' }).length === 2, 'Thirty-seven hexes and two mothers')
var lost = { x: 40, z: -30 }; R.inside(lost); ok(Math.hypot(lost.x, lost.z) <= C.round + 1e-9, 'Nobody walks through the glass')
g = meet(6, [[8, RED], [8, BLUE], null, null, [16, RED], [2, GREEN], [8, SLEEPY]], [[8, RED]])
ok(g.stage === 'aim' && g.units.length === 5 && g.pools.length === 4 && filled(g.players[0]) === 5, 'Everybody comes out, the sleepyhead stays at home')
var post = R.posts(g.players[0]); ok(post[0].cell === 4 && Math.abs(post[0].x) <= Math.abs(post[1].x) + 1e-9 && post.every(function(a, n) { return post.every(function(b, m) { return n >= m || Math.hypot(a.x - b.x, a.z - b.z) > 0.9 }) }), 'The biggest stands in the middle and nobody stands on another')
ok(near(g.pools[0].food, g.pools[3].food) && near(g.pools[0].z, -g.pools[3].z) && near(g.pools[1].x, -g.pools[2].x) && g.pools[1].food + g.pools[2].food > 2 * g.pools[0].food, 'Two small pools at home, two rich ones in the middle')
run(40); ok(g.stage === 'fight' || g.mode === 'room' && g.players[0].aim < 0 && g.stage === 'aim', 'The squads wait for the choice')
act('P_AIM', 0, { i: 9 }); act('P_AIM', 0); ok(g.players[0].aim < 0, 'There are only four pools'); act('P_AIM', 0, { i: 2 }); act('P_AIM', 0, { i: 1 }); ok(g.players[0].aim === 2 && g.stage === 'aim', 'The choice is made once and waits for the rival')
run(C.patience + 0.2); ok(g.stage === 'fight' && g.players[1].call.x === g.pools[3].x && g.players[1].call.z === g.pools[3].z, 'A friend who thinks too long goes to his own pool')
g = fresh(7); act('P_DISH', 0); act('P_READY', 0); run(C.patience - 1); ok(g.stage === 'grow' && g.players[0].step === 'ready', 'A friend at home has some time too'); run(2); ok(g.stage === 'aim', 'But not for ever')
g = meet(8, [[8, RED], [8, RED]], [[8, RED]], [2, 0]); g.units = g.units.filter(function(u) { return u.o === 0 }); g.over = true; steps(g, 100); ok(g.units.every(function(u) { return Math.hypot(u.x - g.pools[2].x, u.z - g.pools[2].z) < C.pools.radius + 1.5 }), 'The squad runs to the chosen pool')

// --- broth and mold
function pool(g, food, x, z) { var q = { id: ++g.nextId, x: x || 0, z: z || 0, food: food, full: food, life: 1e9, who: -1 }; g.pools.push(q); return q }
g = bare(9); me = g.players[0]; me.drops = 0; var q = pool(g, 5); B.enlist(g, 0, 8, RED, 0, 0.4); steps(g, 160); ok(me.drops > 0 && me.drops < 5 && q.food < 5, 'Whoever stands in a pool alone drinks'); steps(g, 900); ok(me.drops === 5 && !(q.food > 0) && me.eaten === 5, 'To the last drop')
g = bare(10); g.players[0].drops = g.players[1].drops = 0; q = pool(g, 5); u = B.enlist(g, 0, 64, BLUE, -0.5, 0); foe = B.enlist(g, 1, 64, BLUE, 0.5, 0); steps(g, 40); ok(!g.players[0].drops && !g.players[1].drops && near(q.food, 5), 'While both stand there nobody drinks')
var u, foe
g = bare(11); q = pool(g, 6); q.life = 0.3; run(0.5); u = g.units[0]; ok(g.units.length === 1 && u.o === B.MOLD && u.v === 6 && told(g, 'rot').length === 1 && !(q.food > 0), 'What lies too long gets up as mold with the same number')
B.enlist(g, 0, 64, RED, 0, 0.8); g.left = 1e9; g.over = false; for (i = 0; i < 600 && g.units.some(function(w) { return w.o === B.MOLD }); i++) B.step(g, C.tick, none); ok(g.pools.some(function(w) { return w.food > 0 }) || g.players[0].eaten > 0, 'Beaten mold gives a part of the broth back')
g = bare(12); B.enlist(g, B.MOLD, 8, 0, 3, 0); q = pool(g, 4); steps(g, 500); ok(q.food < 4 && g.units[0].v > 8, 'Mold drinks and grows'); u = B.enlist(g, 0, 16, BLUE, g.units[0].x, g.units[0].z + 1); steps(g, 60); ok(u.n < 16, 'And bites')
g = bare(13); g.stage = 'mold'; g.rotted = g.bitten = false; g.left = C.after.time; pool(g, 20); run(C.after.time + 0.1); ok(told(g, 'bite')[0].harm === Math.floor(20 * C.mold.harm) && g.players.every(function(p) { return p.hp === C.mother - Math.floor(20 * C.mold.harm) }), 'What nobody drank bites both mothers')
ok(g.stage === 'grow' && g.round === 1 && g.units.length === 1 && !g.pools.length, 'Mold stays for the next round')

g = bare(14); q = pool(g, 6); q.life = 0.2; foe = pool(g, 5, 1.5); foe.life = 0.2; run(0.5); ok(g.units.length === 1 && g.units[0].v === 11, 'Two pools that lie close become one lump'); B.spill(g, 6, 0, 3, none); B.spill(g, 7, 0, 4, none); ok(g.pools.filter(function(w) { return w.food > 0 }).length === 1 && g.pools.some(function(w) { return w.food === 7 }), 'Spilt broth joins the pool that is close')

// --- species and their numbers
C.shown.forEach(function(c) { var k = C.kinds[c]; ok(!R.star({ c: c, v: k.star / 2 }) && R.star({ c: c, v: k.star }) && k.name && k.trick && k.does, k.name + ' shows the trick from ' + k.star) })
ok(C.shown.map(function(c) { return C.kinds[c].star }).join() === '2,2,4,8,8,16,32', 'Some are good at two, others only at thirty-two'); ok(!R.fights({ c: SLEEPY, v: 16 }) && R.fights({ c: SLEEPY, v: 32 }), 'The sleepyhead wakes up at thirty-two')
function crowd(small, big) { var g = bare(19), i; for (i = 0; i < big[0] / small[0]; i++) B.enlist(g, 0, small[0], small[1], (i - 3) * 0.6, 1.2); B.enlist(g, 1, big[0], big[1], 0, -0.8); fight(g, 60); return side(g, 0) - side(g, 1) }
ok(crowd([4, RED], [32, RED]) < 0, 'A fused one is stronger than the same sum in small ones')
g = bare(20); B.enlist(g, 0, 16, BOMB, 0, 0.5); B.enlist(g, 1, 16, BLUE, -0.6, -0.5); B.enlist(g, 1, 16, BLUE, 0.6, -0.5); steps(g, 30); ok(told(g, 'boom').length >= 0 && g.units.filter(function(w) { return w.o === 1 }).every(function(w) { return w.n < 16 }), 'A big bomb hits everybody around')
g = bare(21); u = B.enlist(g, 0, 32, BLUE, 0, 1); u.n = 8; B.enlist(g, 0, 2, GREEN, 0.6, 1.6); steps(g, 60); ok(u.n > 9 && u.n <= u.v, 'A healer of two mends a giant, never above its number')
g = bare(22); B.enlist(g, 0, 2, PURPLE, 0, 1.2); foe = B.enlist(g, 1, 64, RED, 0, -0.6); var slept = 0; for (i = 0; i < 60; i++) { B.step(g, C.tick, none); if (foe.frost > 0) slept++ } ok(slept > 5, 'A lullaby of two puts a giant to sleep')
function spit(v) { var g = bare(23), k; B.enlist(g, 0, v, YELLOW, 0, 1).cool = 0; for (k = 0; k < 3; k++) B.enlist(g, 1, 16, BLUE, (k - 1) * 0.8, -0.8); steps(g, 40); return g.units.filter(function(w) { return w.o === 1 && w.n < w.v }).length }
ok(spit(8) > 1 && spit(2) === 1, 'A grown spitter hits three, a small one hits one')

// --- the end of a fight and of a match
g = meet(37, [[64, RED], [64, RED]], [[4, BLUE]], [1, 1]); until(function() { return g.over }); ok(g.left <= C.fight.rout, 'The beaten side is gone: a few seconds to drink')
had = g.players[1].drops; until(function() { return g.stage === 'mold' }); var leap = told(g, 'leap')[0]
ok(leap && leap.o === 0 && leap.harm > 30 && g.players[1].hp === C.mother - leap.harm && g.players[0].hp === C.mother && g.victor === 0, 'The survivors leap on the mother'); ok(g.players[1].drops === had + leap.tears, 'A hurt mother cries drops for the beaten side')
until(function() { return g.stage === 'grow' }); ok(g.round === 1 && filled(g.players[0]) === 2 && filled(g.players[1]) === 1 && !g.units.some(function(w) { return w.o < 2 }) && g.players.every(function(p) { return p.shelf.every(Boolean) }), 'Then both squads are at home, the beaten one too, and the shelf is new')
ok(R.share(fresh(39, 0), 1) < 0.7 && R.share(fresh(39, 0), 0) === 1 && R.share(fresh(39), 1) === 1, 'Only a beginner gets a hungry rival')
function later(dew) { var g = fresh(40); g.players[0].drops = 0; if (dew) g.players[0].strains.dew = dew; g.stage = 'mold'; g.rotted = g.bitten = true; g.left = 0.01; petriSystem.update(C.tick); return g.players[0].drops }
ok(later(0) === C.drops.round + C.drops.more && later(2) === later(0) + 2 * C.dew, 'Every round brings drops, dew brings more')
g = meet(44, [[128, RED], [128, YELLOW]], [[2, BLUE]], [0, 3]); until(function() { return g.phase === 'over' }); ok(g.winner === 0 && g.cause === 'mother' && g.round === 0, 'A fallen mother ends the match')
function last(prepare) { var g = fresh(45); prepare(g); g.stage = 'mold'; g.rotted = g.bitten = false; g.round = C.rounds - 1; g.left = C.after.time; run(C.after.time + 0.1); return g }
g = last(function(g) { g.players[1].hp = 40 }); ok(g.winner === 0 && g.cause === 'time', 'After the last round the healthier mother wins'); ok(last(none).winner === -1, 'Or it is a draw')
g = last(function(g) { g.players.forEach(function(p) { p.hp = 3 }); pool(g, 40) }); ok(g.winner === -1 && g.cause === 'mold', 'Mold can win too')

// --- mutations: with one of them a mirror fight is won
;['fist', 'coat', 'spring', 'spike', 'leech', 'bang', 'heir'].forEach(function(k) {
    var g = bare(30), i; g.players[0].strains[k] = 1
    for (i = 0; i < 4; i++) { B.enlist(g, 0, 8, RED, i - 1.5, 1.2); B.enlist(g, 1, 8, RED, 1.5 - i, -1.2) }
    fight(g, 60); ok(side(g, 0) > side(g, 1), 'A gift helps: ' + k)
})
function hits(n) { var g = bare(31), foe; if (n) g.players[0].strains.fist = n; B.enlist(g, 0, 8, RED, 0, 0.5).cool = 0; foe = B.enlist(g, 1, 64, BLUE, 0, -0.5); B.step(g, C.tick, none); return 64 - foe.n }
ok(hits(2) > hits(1) && hits(1) > hits(0), 'Equal gifts stack')
function scrub(broom) { var g = bare(27), n = 0; if (broom) g.players[0].strains.broom = 1; B.enlist(g, 0, 32, BLUE, 0, 0); B.enlist(g, B.MOLD, 32, 0, 0, -0.8); while (g.units.length > 1 && n++ < 900) B.step(g, C.tick, none); return n }
ok(scrub(true) < scrub(false), 'A broom cleans faster')
g = fresh(43); g.players[0].strains.twin = 1; g.players[0].cells = row([[8, RED], [8, BLUE], [16, RED]]); g.players[1].cells = row([[8, RED]]); g.players.forEach(function(p) { p.step = 'ready' }); petriSystem.update(C.tick); ok(g.units.filter(function(w) { return w.o === 0 }).length === 4, 'Every third one brings a double')

// --- broken or foreign actions change nothing
g = fresh(16); g.phase = 'over'; was = JSON.stringify(g); ['P_BUY', 'P_DISH', 'P_READY', 'P_AIM', 'P_SHAKE'].forEach(function(t) { act(t, 0, { i: 0 }) }); petriSystem.update(1); ok(JSON.stringify(g) === was, 'Nothing moves after the end')
g = fresh(17); was = JSON.stringify(g); [['P_BUY', { o: 5, i: 0 }], ['P_BUY', { o: 0, i: 'x' }], ['P_BUY', null], ['P_READY', {}], ['P_READY', { o: 0 }], ['P_AIM', { o: 0, i: 1 }], ['P_GIFT', { o: 0, i: 0 }], ['P_FUSE', { o: 0, a: 'x', b: 0 }], ['P_SELL', { o: 9, a: 0 }]].forEach(function(x) { store.dispatch(x[0], x[1]) })
ok(JSON.stringify(g) === was, 'Broken actions and actions of another step are ignored'); ok(JSON.stringify(JSON.parse(JSON.stringify(g))) === was, 'The state can be saved')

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
    for (i = 0; i < 60000 && g.phase === 'play'; i++) {
        store.tick()
        ;[i % 2, 1 - i % 2].forEach(function(p) {
            wait[p] -= C.tick
            if (wait[p] > 0) return
            var a = petriBot.choose(g, p, styles[p].level === undefined ? 4 : styles[p].level, styles[p])
            wait[p] += C.tick
            if (a) { if (record) record.push([i, a]); store.dispatch(a.type, a) }
        })
        stage = g.stage
        petriSystem.update(C.tick)
        if (watch && stage !== g.stage) watch(g, stage)
    }
    store.history.length = 0
    return g
}
var part = process.argv[3] || 'all', matches = +process.argv[2] || 60
function runs(name) { return part === 'all' || part === name }
if (runs('matches')) {
    var wins = [0, 0, 0], ends = { mother: 0, time: 0, mold: 0 }, fights = [], sums = [], counts = [], lumps = 0, broken = 0, back = 0, behind = 0, endless = 0, since = 0, second = -1
    for (var seed = 1; seed <= matches; seed++) {
        var record = seed <= 3 ? [] : null
        second = -1
        g = play(seed, [{}, {}], undefined, record, function(g, from) {
            if (g.stage === 'aim') { sums[g.round] = sums[g.round] || []; g.players.forEach(function(p) { sums[g.round].push(total(p)); counts.push(filled(p)) }); if (R.filth(g)) lumps++ }
            if (g.stage === 'fight') since = g.time
            if (g.units.some(function(u) { return !isFinite(u.x + u.z + u.n) })) broken++
            if (from === 'fight') { fights.push(g.time - since); if (g.round === 1) second = g.victor }
        })
        if (g.phase !== 'over') { endless++; continue }
        wins[g.winner < 0 ? 2 : g.winner]++; ends[g.cause]++
        if (second >= 0 && g.winner >= 0) { behind++; if (second !== g.winner) back++ }
        if (record) {
            var end = JSON.stringify(g), at = 0
            g = fresh(seed)
            for (i = 0; i < 60000 && g.phase === 'play'; i++) { store.tick(); while (at < record.length && record[at][0] === i) { store.dispatch(record[at][1].type, record[at][1]); at++ } petriSystem.update(C.tick) }
            ok(JSON.stringify(g) === end, 'Replay is identical, seed ' + seed)
        }
    }
    var average = function(a) { return Math.round(a.reduce(function(x, y) { return x + y }, 0) / a.length * 10) / 10 }
    ok(!endless, 'Every match ends')
    ok(Math.abs(wins[0] - wins[1]) <= 3 * Math.sqrt(matches), 'Both sides of the table are close (' + wins.join('/') + ')')
    ok(!broken, 'Nobody gets lost on the field')
    ok(ends.mold <= matches * 0.2, 'Mold wins rarely')
    ok(lumps > fights.length * 0.5, 'Something rots in most rounds')
    ok(back > behind * 0.25, 'Whoever loses the second fight still wins often (' + back + ' of ' + behind + ')')
    ok(average(fights) > 12 && average(fights) < 24 && Math.max.apply(null, fights) <= C.fight.time + 0.1, 'Fights are short (' + average(fights) + ')')
    ok(sums.every(function(x, k) { return !k || average(x) > average(sums[k - 1]) * 1.1 }), 'The squad grows from round to round'); ok(average(counts) < C.cozy + 2, 'Nobody hoards without end (' + average(counts) + ')')
    console.log('matches', matches, 'first/second/draw', wins.join('/'), 'ends', JSON.stringify(ends), 'fight seconds', average(fights), 'sum in the dish', sums.map(average).join(' '), 'comebacks', back + '/' + behind)
}
// Habits against a careful bot: the largest and the smallest share of wins allowed.
;[['never fuses', { lazy: 1 }, 0.25], ['hoards and ignores the heat', { hoard: 1 }, 0.3], ['takes whatever it can', { blind: 1 }, 0.25],
    ['always goes to the near pool', { aim: 'near' }, 0.62, 0.2], ['always goes to the richest pool', { aim: 'rich' }, 0.65, 0.2], ['never asks for new ones', { stiff: 1 }, 0.3],
    ['loves the spitter', { love: 4 }, 0.72, 0.25], ['loves the bomb', { love: 6 }, 0.72, 0.22], ['waits for the sleepyhead', { love: 7 }, 0.72, 0.15]].forEach(function(x, n) {
    if (!runs('habits' + (n % 3 + 1))) return
    var won = 0
    for (var i = 1; i <= matches; i++) { var p = i % 2, w = play(2000 + i, p ? [{}, x[1]] : [x[1], {}]).winner; if (w === p) won++ }
    console.log('  a bot that ' + x[0] + ' wins ' + won + ' of ' + matches)
    ok(won <= matches * x[2] && won >= matches * (x[3] || 0), 'The decision matters: a bot that ' + x[0])
})
// The ladder: an average player against every level.
if (runs('ladder')) {
    var ladder = C.levels.map(function(l, level) { var won = 0; for (var i = 1; i <= matches / 2; i++) if (play(5000 + i, [{ level: 1, wits: 0.4 }, { level: level }], level).winner === 0) won++; return won })
    console.log('  an average player wins against levels:', ladder.join(' '), 'of', matches / 2)
    ok(ladder[0] > matches * 0.35 && ladder[0] > ladder[2] && ladder[2] > ladder[5], 'The rival grows from easy to hard')
}
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
