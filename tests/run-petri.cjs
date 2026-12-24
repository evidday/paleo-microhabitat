// Headless checks of the petri-dish game:  node tests/run-petri.cjs [matches] [part]
// Parts that can run side by side: matches, habits1, habits2, habits3, ladder. The rules are checked in every one; no part means everything.
globalThis.window = globalThis
var fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/breed.js', 'petri/battle.js', 'petri/system.js', 'petri/bot.js', 'petri/journal.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, D = petriDish, R = petriRules, B = petriBattle, E = petriBreed, passed = 0, failed = 0, id = 90000, none = function() {}, i, g, me
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
function near(a, b) { return Math.abs(a - b) < 1e-9 }
function act(type, o, more) { store.dispatch(type, Object.assign({ o: o }, more)) }
// Without a level the match is an equal one, as between friends.
function fresh(seed, level) { store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START', { mode: level === undefined ? 'room' : 'solo', level: level || 0 }); return store.state.petri }
function row(list) { var cells = list.map(function(m) { return m && { id: ++id, v: m[0], c: m[1] } }); while (cells.length < 16) cells.push(null); return cells }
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
var BLUE = C.BLUE, RED = C.RED, YELLOW = C.YELLOW, SOLID = Array.from({ length: 16 }, function(x, n) { return [n % 2 ? 4 : 2, RED] })

// --- my dish: 2048 with paints
var s = D.slide(row([[2, BLUE], [2, BLUE], [4, RED], null]), 'left')
ok(s.cells[0].v === 4 && s.cells[1].v === 4 && !s.cells[2], 'Equal numbers fuse once per push')
ok(!D.slide(row([[2, RED], [4, RED], [2, RED], [4, RED]]), 'left').changed, 'Different numbers never fuse')
;[[RED, YELLOW, 6], [BLUE, YELLOW, 5], [BLUE, RED, 3], [6, BLUE, 7], [6, RED, 6], [RED, RED, RED]].forEach(function(x) {
    ok(D.slide(row([[8, x[0]], [8, x[1]]]), 'left').cells[0].c === x[2], 'Paints ' + x[0] + ' and ' + x[1] + ' make ' + x[2])
})
ok(!D.slide(row([[C.maxValue, RED], [C.maxValue, RED]]), 'left').merges.length, 'The biggest mushroom does not fuse')

// --- one thing at a time: push, choose, push
g = fresh(1); me = g.players[0]
ok(filled(me) === C.startWith && me.cells.every(function(m, n) { var w = g.players[1].cells[n]; return !m === !w && (!m || m.v === w.v && m.c === w.c) }), 'Both start with the same handful')
var was = JSON.stringify(me.cells); run(20)
ok(JSON.stringify(me.cells) === was && !me.offer && g.stage === 'grow', 'Nothing grows by itself, however long one thinks')
ok(R.turn(g, 0) === 'slide', 'First a push'); act('P_PICK', 0, { i: 0 }); act('P_READY', 0); ok(JSON.stringify(me.cells) === was && !me.ready, 'And nothing else')
me.cells = row([null, [2, RED], [2, YELLOW]]); act('P_SLIDE', 0, { dir: 'left' })
ok(filled(me) === 1 && me.cells[0].c === 6 && me.mixes === 1 && me.food === C.food.start - 1, 'A push fuses, mixes and costs a drop')
ok(R.turn(g, 0) === 'pick' && me.offer.list.length === 3 && me.offer.cells.length === 1 && !me.cells[me.offer.cells[0]], 'Then three spores and a marked cell')
var one = me.offer.list[1], cell = me.offer.cells[0], food = me.food; act('P_SLIDE', 0, { dir: 'right' }); ok(me.food === food, 'No push before the choice')
act('P_PICK', 0, { i: 7 }); act('P_PICK', 0); ok(me.offer, 'There are only three'); act('P_PICK', 0, { i: 1 })
ok(!me.offer && me.cells[cell].v === one.v && me.cells[cell].c === one.c && filled(me) === 2 && me.food === food && R.turn(g, 0) === 'slide', 'The chosen one lands on the marked cell, for free')
me.cells = row([[2, RED], [4, RED], [2, RED], [4, RED]]); act('P_SLIDE', 0, { dir: 'left' }); ok(me.food === food && !me.offer, 'A push that moves nobody costs nothing')
me.food = 0; ok(R.turn(g, 0) === 'ready', 'No drops: to the fight'); me.food = 9; me.cells = row([[2, 1], [4, 1], [2, 1], [4, 1], [4, 1], [2, 1], [4, 1], [2, 1], [2, 1], [4, 1], [2, 1], [4, 1], [4, 1], [2, 1], [4, 1], [2, 1]]); ok(R.turn(g, 0) === 'ready', 'Nowhere to push: to the fight too')

// --- the thermostat is the speed of growth
function grown(heat, seed) { var g = fresh(seed), p = g.players[0]; act('P_HEAT', 0, { heat: heat }); p.food = 99; p.cells = row([[2, RED], null, null, null, null, [4, BLUE]]); return g }
var mean = [0, 0.5, 1].map(function(heat) {
    var sum = 0, n = 0, equal = 0, mono = 0
    for (var k = 1; k <= 60; k++) {
        var g = grown(heat, k), p = g.players[0]
        act('P_SLIDE', 0, { dir: 'right' })
        if (!heat) { if (R.turn(g, 0) !== 'slide' || !p.offer) equal++; act('P_SLIDE', 0, { dir: 'left' }) }
        if (R.turn(g, 0) !== 'pick' || p.offer.cells.length !== R.climate(heat).count) equal++
        var l = p.offer.list
        l.forEach(function(x, a) { sum += x.v; n++; l.forEach(function(y, b) { if (a < b && x.c === y.c && x.v === y.v) equal++ }) })
        if (l.every(function(x) { return x.c === l[0].c })) mono++
        var before = filled(p); act('P_PICK', 0, { i: 0 }); if (filled(p) !== before + R.climate(heat).count) equal++
    }
    ok(!equal && !mono, 'Three different spores at heat ' + heat)
    return sum / n
})
ok(mean[0] > 6.5 && mean[1] > 2.6 && mean[1] < 3.6 && mean[2] === 2, 'Cold grows big ones, warm ordinary ones, heat only twos')
act('P_HEAT', 0, { heat: 7 }); act('P_HEAT', 0, { heat: 'x' }); ok(store.state.petri.players[0].heat === 1, 'A broken temperature is refused')
act('P_HEAT', 0, { heat: 0.4 }); ok(store.state.petri.players[0].heat === 0.5, 'The thermostat has three marks')

// --- the shared dish
g = fresh(3)
ok(g.tiles.length === 39 && R.soil(g).length === 37 && g.tiles.every(function(t) { return t.c === g.tiles[R.mirror(t.id)].c }), 'Thirty-seven hexes and two mothers, the same for both sides')
ok(R.soil(g).every(function(t) { return Math.hypot(t.x, t.z) < C.round }), 'Every hex can be walked on')
var lost = { x: 40, z: -30 }; R.inside(lost); ok(Math.hypot(lost.x, lost.z) <= C.round + 1e-9, 'Nobody walks through the glass')

// --- the whole dish goes to the fight in its own order
g = fresh(4); me = g.players[0]; me.food = 0; g.players[1].food = 0; act('P_READY', 0); run(1); ok(g.stage === 'grow' && me.ready && R.turn(g, 0) === 'wait', 'One waits for the other'); act('P_READY', 1); petriSystem.update(C.tick)
ok(g.stage === 'fight' && g.units.length === filled(me) * 2 && g.left > C.fight.time - 1, 'Both are ready: everybody jumps on the field')
g = meet(5, [[8, RED], null, null, [8, BLUE], null, null, null, null, null, null, null, null, [4, YELLOW]], [[8, RED]])
var u = g.units.filter(function(u) { return u.o === 0 }), post = [0, 3, 12].map(function(n) { return R.post(0, n) })
ok(post[0].x < 0 && post[1].x > 0 && post[2].z > post[0].z && near(R.post(1, 3).x, -post[1].x) && near(R.post(1, 3).z, -post[1].z), 'The upper row of the dish is the front one, the rival is mirrored')
ok(filled(g.players[0]) === 3 && g.units.length === 4 && u.every(function(w) { return g.players[0].cells.some(function(m) { return m && m.id === w.home }) }), 'The dish keeps its mushrooms: the team comes back')
g = fresh(6); act('P_READY', 0); g.players[0].food = 0; act('P_READY', 0); run(C.patience - 1); ok(g.stage === 'grow', 'A friend has some time'); run(2); ok(g.stage === 'fight', 'But not for ever')

// --- hexes, small and big ones
g = alone(7); B.enlist(g, 0, 8, RED, 0, 5); for (i = 0; i < 2400; i++) B.step(g, C.tick, none); ok(R.land(g, 0) > 18, 'Left alone, a mushroom takes the hexes')
g = alone(8); g.tiles[C.middle].owner = 1; B.enlist(g, 0, 8, RED, g.tiles[C.middle].x, g.tiles[C.middle].z); B.enlist(g, 1, 8, BLUE, g.tiles[C.middle].x + 0.8, g.tiles[C.middle].z); B.step(g, C.tick, none); ok(g.tiles[C.middle].owner === 1, 'A hex with an enemy on it cannot be taken')
function crowd(small, big) { var g = alone(19), i; for (i = 0; i < big[0] / small[0]; i++) B.enlist(g, 0, small[0], small[1], (i - 3) * 0.6, 1.2); B.enlist(g, 1, big[0], big[1], 0, -0.8); fight(g, 60); return side(g, 0) - side(g, 1) }
ok(crowd([4, RED], [32, RED]) < 0, 'A fused one is stronger than the same sum in small ones'); function blast(list) { var g = alone(19), was; list.forEach(function(v, n) { B.enlist(g, 0, v, RED, (n - (list.length - 1) / 2) * 0.6, 1.2) }); was = side(g, 0); B.enlist(g, 1, 16, 6, 0, -0.8); fight(g, 60); return was - side(g, 0) }
ok(blast([4, 4, 4, 4, 4, 4, 4, 4]) > blast([32]) * 1.5, 'A bomb is the answer to a crowd')

// --- species
;[[RED, YELLOW], [YELLOW, BLUE], [BLUE, RED]].forEach(function(x) {
    var g = alone(6); B.enlist(g, 0, 16, x[0], -0.8, 0); B.enlist(g, 1, 16, x[1], 0.8, 0); fight(g, 60)
    ok(side(g, 0) > 0 && !side(g, 1), 'The circle of pure colours: ' + x[0] + ' beats ' + x[1])
})
g = alone(8); B.enlist(g, 0, 16, 6, 0, 0.5); B.enlist(g, 1, 8, RED, -0.4, -0.4); B.enlist(g, 1, 8, RED, 0.4, -0.4); for (i = 0; i < 13; i++) B.step(g, C.tick, none)
ok(!side(g, 0) && side(g, 1) < 8, 'A bomb hits everybody around and is gone')
g = alone(9); var hurt = B.enlist(g, 0, 16, BLUE, 0, 1); hurt.n = 4; B.enlist(g, 0, 16, 5, 0.6, 1.6); for (i = 0; i < 60; i++) B.step(g, C.tick, none)
ok(hurt.n > 4 && hurt.n <= hurt.v, 'A healer mends, never above the number')
g = alone(10); B.enlist(g, 0, 32, 3, 0, 0.5); B.enlist(g, 1, 8, RED, 0, -0.4); for (i = 0; i < 400 && side(g, 1); i++) B.step(g, C.tick, none)
ok(g.units.filter(function(u) { return u.o === 0 }).length === 2, 'The one beaten by a hypnotist gets up for him')
g = alone(11); B.enlist(g, 0, 16, 7, 0, 0).n = 0; B.step(g, C.tick, none)
ok(g.units.length === 3 && g.units.map(function(u) { return u.c }).sort().join() === '1,2,4', 'A rainbow falls apart into three colours')

// --- classes: the sum of a colour in the dish, a mix belongs to two of them
var sum = E.census(row([[16, 6], [8, RED], [2, BLUE]])); ok(sum[RED] === 16 && sum[YELLOW] === 8 && sum[BLUE] === 2, 'A mix shares its number between its colours')
C.steps.forEach(function(n, k) { ok(E.level(E.kin(row([[n / 2, RED], [n / 2, RED]])), RED) === k + 1 && E.level(E.kin(row([[n - 2, RED]])), RED) === k, 'Step ' + (k + 1) + ' of a class at ' + n) })
ok(E.kin(row([[8, RED], [8, RED]])).join() === E.kin(row([[16, RED]])).join(), 'Fusing one colour never costs a step')
ok(!E.kin(row([[2, RED], [4, YELLOW]])).length, 'A few small ones are no class')
Object.keys(C.classes).map(Number).forEach(function(c) {
    // Two equal teams, only one of them has the class.
    function team(step) { var g = alone(30), k; g.players[0].kin = step ? [c + '-' + step] : []; for (k = 0; k < 4; k++) { B.enlist(g, 0, 8, c, k - 1.5, 1.2); B.enlist(g, 1, 8, c, 1.5 - k, -1.2) } fight(g, 90); return side(g, 0) - side(g, 1) }
    ok(team(1) > 0 && team(3) > team(1), 'A class helps and a higher step helps more: ' + C.classes[c].name)
})
g = alone(31); g.players[0].kin = [RED + '-3']; var b = E.boost(g, 0); ok(E.of(b, { c: 6 }, 'blow') > 1 && E.of(b, { c: YELLOW }, 'blow') === 1, 'A class works for its own colour and its mixes only')
g = fresh(32); g.players[0].cells = row([[8, RED], [8, RED]]); petriSystem.update(C.tick); ok(g.players[0].kin.join() === '2-1' && told(g, 'kin').length === 1, 'A new step is announced'); petriSystem.update(C.tick); ok(told(g, 'kin').length === 1, 'Once')

// --- secret sets
Object.keys(C.sets).forEach(function(k) {
    var of = C.sets[k].of, list = of.map(function(c) { return [C.member, c] })
    ok(E.kin(row(list)).indexOf(k) >= 0 && E.kin(row(list.slice(1))).indexOf(k) < 0 && E.kin(row(of.map(function(c) { return [4, c] }))).indexOf(k) < 0, 'A secret set gathers: ' + C.sets[k].name)
})
g = meet(34, C.sets.lights.of.map(function(c) { return [8, c] }), [[8, RED]]); ok(g.units.every(function(u) { return u.o ? u.frost > 0 : !u.frost }), 'The traffic lights stop the rival')
g = meet(35, C.sets.all.of.map(function(c) { return [8, c] }), [[8, RED]]); ok(g.units.filter(function(u) { return u.o === 0 }).length === 6 + C.sets.all.rain && filled(g.players[0]) === 6, 'The whole palette brings a rain of helpers for one fight')

// --- ice: one flask in a fight
g = alone(36); B.enlist(g, 0, 8, RED, 0, 6); var foe = B.enlist(g, 1, 8, RED, 0, -5), far = B.enlist(g, 1, 8, RED, 7, -5)
act('P_THROW', 0, { x: 'a', z: 0 }); act('P_THROW', 0, { x: null, z: 0 }); act('P_THROW', 0); ok(g.players[0].ice === 1, 'A broken throw is refused')
act('P_THROW', 0, { x: 0, z: -5 }); ok(g.players[0].ice === 0 && g.throws.length === 1, 'A flask flies'); run(C.ice.fly + 0.1); ok(foe.frost > 1 && !far.frost && !g.units[0].frost && !g.throws.length, 'It freezes enemies in a circle and nobody else')
act('P_THROW', 0, { x: 0, z: 0 }); ok(!g.throws.length, 'The second one waits for the next fight'); g = fresh(36); act('P_THROW', 0, { x: 0, z: 0 }); ok(g.players[0].ice === 1, 'No throws while growing')

// --- the end of a fight: a leap, tears, mold, harvest, home
g = meet(37, [[64, RED], [64, RED]], [[4, BLUE]]); until(function() { return g.over }); var tired = g.left; ok(g.victor === 0 && tired <= C.fight.rout, 'The beaten side is gone: a few seconds to tidy up')
var foeFood = g.players[1].food; until(function() { return g.stage === 'mold' }); var leap = told(g, 'leap')[0]
ok(leap && leap.o === 0 && leap.harm > 40 && g.players[1].hp === C.mother - leap.harm && g.players[0].hp === C.mother, 'The survivors leap on the mother')
ok(g.players[1].food === Math.min(C.food.max, foeFood + Math.floor(leap.harm / C.food.tears)) && leap.tears === g.players[1].food - foeFood, 'A hurt mother cries drops for the beaten side')
until(function() { return g.stage === 'grow' }); ok(g.round === 1 && filled(g.players[0]) === 2 && filled(g.players[1]) === 1 && !g.units.length, 'After the mold both teams are at home, the beaten one too')
var h = told(g, 'harvest'); ok(h.length === 1 && h[0].gain.every(function(n) { return n >= C.food.base }), 'One harvest in between')
g = alone(38); R.soil(g).slice(0, 20).forEach(function(t) { t.owner = 0 }); [BLUE, RED, YELLOW].forEach(function(c) { ok(R.income(g, 0, c) === C.food.base + R.soil(g).slice(0, 20).filter(function(t) { return t.c === c }).length && R.income(g, 1, c) === C.food.base, 'Every own hex of the drawn colour pays a drop: ' + c) })
g.players[0].strains.dew = 2; ok(R.income(g, 1, RED) === C.food.base && R.income(g, 0, RED) === C.food.base + 6 + R.soil(g).slice(0, 20).filter(function(t) { return t.c === RED }).length, 'Dew brings more drops')
g.stage = 'mold'; g.left = C.after.harvest + 0.01; g.spores = 0; petriSystem.update(C.tick); var colour = told(g, 'harvest')[0].c; ok(R.soil(g).every(function(t) { return t.food === C.food.portions - (t.owner === 0 && t.c === colour ? 1 : 0) }), 'A harvest eats a portion of these hexes')
R.soil(g).forEach(function(t) { t.food = 0 }); ok(R.income(g, 0, RED) === C.food.base + 6, 'An eaten hex pays nothing')
ok(R.share(fresh(39, 0), 1) < 0.7 && R.share(fresh(39, 0), 0) === 1 && R.share(fresh(39), 1) === 1, 'Only a beginner gets a hungry rival')

// --- mold
function molded(prepare) { var g = alone(40); prepare(R.soil(g)); g.stage = 'mold'; g.left = 3; g.spores = 7; g.spore = 0; run(2.8); return g }
ok(!R.rotten(molded(function(l) { l.forEach(function(t, n) { t.owner = n % 2 }) })), 'Mold does not touch a hex that somebody eats')
g = molded(function(l) { l.forEach(function(t, n) { t.owner = 0; if (n < 12) t.food = 0 }) }); ok(R.rotten(g) === 7 && R.soil(g).slice(12).every(function(t) { return !t.mold }) && R.soil(g).every(function(t) { return !t.mold || t.owner < 0 }), 'It settles on the eaten ones and takes them away')
function scrub(broom) { var g = alone(27), t = g.tiles[C.middle], u = B.enlist(g, 0, 16, BLUE, t.x, t.z), n = 0; if (broom) g.players[0].strains.broom = 1; t.mold = 1; t.food = 0; while (t.mold > 0 && n++ < 400) { u.x = t.x; u.z = t.z; B.step(g, C.tick, none) } return { n: n, t: t, u: u } }
var plain = scrub(), quickly = scrub(true); ok(plain.n < 200 && plain.t.owner === 0 && plain.t.food === C.food.portions && plain.u.n < 16, 'A mushroom scrubs mold off for some of its strength and gets a fresh hex'); ok(quickly.n * 2 < plain.n, 'A broom scrubs faster')

// --- a gift of three before every new round
function gifted(seed) { var g = fresh(seed); g.stage = 'mold'; g.round = 0; g.left = 0.01; petriSystem.update(C.tick); return g }
g = gifted(41); me = g.players[0]; ok(R.turn(g, 0) === 'gift' && me.gifts.length === 3 && me.gifts[0].strain && me.gifts[1].strain && me.gifts[0].strain !== me.gifts[1].strain && me.gifts[2].give, 'Two mutations and an exchange'); act('P_SLIDE', 0, { dir: 'left' }); ok(R.turn(g, 0) === 'gift', 'First the gift')
var strain = me.gifts[1].strain; act('P_PICK', 0, { i: 1 }); ok(me.strains[strain] === 1 && !me.gifts && R.turn(g, 0) === 'slide', 'A mutation is for the whole match')
g = gifted(42); me = g.players[0]; me.gifts[2] = { id: 1, strain: '', price: [1, 2], give: { v: 32, c: 3 } }; me.cells = row([[2, BLUE], [2, RED], [16, BLUE]]); act('P_PICK', 0, { i: 2 }); ok(me.gifts && filled(me) === 3, 'No exchange without the mushrooms for it')
me.cells = row([[16, BLUE], [4, BLUE], [8, 5], [4, RED], [32, YELLOW]]); act('P_PICK', 0, { i: 2 }); ok(!me.gifts && filled(me) === 4 && me.cells[1].v === 32 && me.cells[1].c === 3 && !me.cells[3], 'Mushrooms are changed for a mushroom')
var cells = row([[16, BLUE], [4, BLUE], [8, 5], [4, RED], [32, YELLOW]]); ok(E.pay(cells, [1, 2]).sort().join() === '1,3' && E.pay(cells, [4]).join() === '2', 'The cheapest mushrooms pay'); ok(E.pay(cells, [1, 1, 4]).length === 3 && !E.pay(cells, [2, 2]) && !E.pay(row([[4, 6]]), [2, 4]), 'One mushroom pays one colour')

// --- mutations: with one of them a mirror fight is won
;['fist', 'coat', 'spring', 'spike', 'leech', 'bang', 'heir'].forEach(function(k) {
    var g = alone(30), i; g.players[0].strains[k] = 1
    for (i = 0; i < 4; i++) { B.enlist(g, 0, 8, RED, i - 1.5, 1.2); B.enlist(g, 1, 8, RED, 1.5 - i, -1.2) }
    fight(g, 60); ok(side(g, 0) > side(g, 1), 'A mutation helps: ' + k)
})
function hits(n) { var g = alone(31), foe; if (n) g.players[0].strains.fist = n; B.enlist(g, 0, 8, RED, 0, 0.5).cool = 0; foe = B.enlist(g, 1, 64, RED, 0, -0.5); B.step(g, C.tick, none); return 64 - foe.n }
ok(hits(2) - hits(1) > 0.2 && hits(1) - hits(0) > 0.2, 'Equal mutations stack')
g = fresh(43); g.players[0].strains.twin = 1; g.players[0].cells = row([[8, RED], [8, BLUE], [16, RED]]); g.players[1].cells = row([[8, RED]]); g.players.forEach(function(p) { p.ready = true }); petriSystem.update(C.tick); ok(g.units.filter(function(u) { return u.o === 0 }).length === 4 && filled(g.players[0]) === 3, 'Every third one fights with a twin')

// --- vials
var names = {}
for (var seed = 1; seed <= 60; seed++) {
    g = alone(seed); u = B.enlist(g, 0, 8, RED, g.tiles[C.middle].x, g.tiles[C.middle].z); foe = B.enlist(g, 1, 8, BLUE, -4, -6); var small = B.enlist(g, 0, 2, RED, 3, 6)
    g.vials.push({ id: ++g.nextId, tile: C.middle }); petriSystem.update(C.tick)
    var e = told(g, 'crack')[0], n = e && e.name
    names[n] = 1
    ok(!g.vials.length && ({ rain: g.units.length === 3 + C.vial.rain, double: small.v === 4, giant: u.v === 16, clone: g.units.length === 4, frost: foe.frost > 0, rainbow: u.c === 7 })[n], 'Vial: ' + n)
}
ok(Object.keys(names).length === C.surprises.length, 'Every surprise happens')

// --- the end of a match
g = meet(44, [[128, RED], [128, YELLOW]], [[2, BLUE]]); until(function() { return g.phase === 'over' }); ok(g.winner === 0 && g.cause === 'mother' && g.round === 0, 'A fallen mother ends the match')
function last(prepare) { var g = alone(45); prepare(g, R.soil(g)); g.stage = 'mold'; g.round = C.rounds - 1; g.spores = 0; g.left = C.after.time; run(C.after.time); return g }
g = last(function(g, l) { l[0].owner = 1 }); ok(g.winner === 1 && g.cause === 'time' && !told(g, 'harvest').length, 'After the last round more hexes win')
g = last(function(g) { g.players[1].hp = 40 }); ok(g.winner === 0, 'Equal land: the healthier mother wins'); ok(last(none).winner === -1, 'Or it is a draw')
g = last(function(g, l) { l.forEach(function(t, n) { if (n > 6) t.mold = 1; else t.owner = 0 }) }); ok(g.winner === -1 && g.cause === 'mold', 'Mold can win too')
g = fresh(16); g.phase = 'over'; was = JSON.stringify(g); act('P_SLIDE', 0, { dir: 'left' }); act('P_READY', 0); petriSystem.update(1); ok(JSON.stringify(g) === was, 'Nothing moves after the end')
g = fresh(17); was = JSON.stringify(g); [['P_SLIDE', { o: 5, dir: 'left' }], ['P_SLIDE', { o: 0, dir: 'sideways' }], ['P_PICK', { o: 0, i: 99 }], ['P_PICK', null], ['P_READY', {}], ['P_THROW', null]].forEach(function(x) { store.dispatch(x[0], x[1]) }); ok(JSON.stringify(g) === was, 'Broken actions are refused')

// --- the rules of the repository
fs.readdirSync(path.join(src, 'petri')).filter(function(f) { return /\.js$/.test(f) }).forEach(function(f) {
    var text = fs.readFileSync(path.join(src, 'petri', f), 'utf8')
    ok(text.split('\n').length <= 500, f + ' is short enough')
    ok(!/Math\.random|^\s*(import|export)\s/m.test(text), f + ' has no own chance and no modules')
    if (f !== 'main.js') ok(!/Date\.now/.test(text), f + ' does not read the calendar')
})
ok(!fs.existsSync(path.join(src, '__lab.js')), 'No helper of the workshop is left in the game')
var page = fs.readFileSync(path.join(src, 'index.html'), 'utf8')
;(page.match(/(?:src|href)="[^"#:]+\?v=\d+"/g) || []).forEach(function(x) { ok(fs.existsSync(path.join(src, x.split('"')[1].split('?')[0])), 'The page asks for a file that exists: ' + x) })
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
    var wins = [0, 0, 0], ends = { mother: 0, time: 0, mold: 0 }, fights = [], sums = [[], [], [], []], back = 0, behind = 0, endless = 0, since = 0, second = -1
    for (seed = 1; seed <= matches; seed++) {
        var record = seed <= 3 ? [] : null
        second = -1
        g = play(seed, [{}, {}], undefined, record, function(g, from) {
            if (g.stage === 'fight') { since = g.time; g.players.forEach(function(p) { sums[g.round].push(total(p)) }) }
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
    ok(ends.mother > matches * 0.2 && ends.time > matches * 0.1, 'Both ways to win happen')
    ok(back > behind * 0.2, 'Whoever loses the second fight still wins sometimes (' + back + ' of ' + behind + ')')
    ok(average(fights) > 9 && average(fights) < 20 && Math.max.apply(null, fights) <= C.fight.time + C.fight.rout + 0.1, 'Fights are short (' + average(fights) + ')')
    ok(sums.every(function(x, k) { return !k || average(x) > average(sums[k - 1]) * 1.2 }), 'The dish grows from round to round')
    console.log('matches', matches, 'first/second/draw', wins.join('/'), 'ends', JSON.stringify(ends), 'fight seconds', average(fights), 'sum in the dish', sums.map(average).join(' '), 'comebacks', back + '/' + behind)
}
// Habits against a careful bot: the largest and the smallest share of wins allowed; 1 means only measured.
;[['always keeps the cold', { heat: 0 }, 0.56, 0.24], ['always keeps the middle', { heat: 0.5 }, 0.6, 0.3], ['always keeps the heat', { heat: 1 }, 0.62, 0.3], ['picks blindly', { blind: 1 }, 0.5], ['avoids fusing', { lazy: 1 }, 0.46], ['never exchanges', { poor: 1 }, 0.64, 0.36],
    ['always exchanges', { trader: 1 }, 0.52], ['never mixes on purpose', { pure: 1 }, 0.68, 0.36], ['throws no ice', { clumsy: 1 }, 0.5], ['forgets the order in the dish', { mess: 1 }, 1]].forEach(function(x, n) {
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
    ok(ladder[0] > matches * 0.4 && ladder[0] > ladder[2] && ladder[2] > ladder[5], 'The rival grows from easy to hard')
}
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
