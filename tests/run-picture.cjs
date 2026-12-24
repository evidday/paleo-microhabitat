// Headless check of the drawing code:  node tests/run-picture.cjs
// Plays matches between bots, one for every mutation, and draws them on a pretended video card.
// A thing with a broken coordinate disappears from the screen without any error, so every number must be a real one.
globalThis.window = globalThis
var path = require('path'), src = path.join(__dirname, '..', 'src')
;['store/store.js', 'petri/config.js', 'petri/dish.js', 'petri/rules.js', 'petri/battle.js', 'petri/system.js', 'petri/bot.js', 'petri/shade.js', 'petri/clay.js', 'petri/gl.js', 'petri/models.js', 'petri/hero.js', 'petri/bar.js', 'petri/field.js', 'petri/bowl.js']
    .forEach(function(f) { require(path.join(src, f)) })
var C = petriConfig, places = {}, broken = {}, drawn = 0, passed = 0, failed = 0, none = function() {}, where = ''
function ok(value, text) { if (value) passed++; else { failed++; console.log('FAIL:', text) } }
// The path to the first number that is not a number, or an empty line.
function wrong(v, name) {
    if (typeof v === 'number') return isFinite(v) ? '' : name + ' = ' + v
    if (!v || typeof v !== 'object') return ''
    return Object.keys(v).reduce(function(found, k) { return found || wrong(v[k], name + '.' + k) }, '')
}
function look(kind) { return function(a, b, c, d) { drawn++; var bad = [a, b, c, d].reduce(function(found, v, i) { return found || wrong(v, kind + ' ' + i) }, ''); if (bad) broken[where + ': ' + bad] = true } }
window.petriSound = { play: none }
var gl = { mesh: function() { return 'mesh' } }, kit = new Proxy({}, { get: function(t, name) { return String(name) } })
;['body', 'glass', 'mark', 'colony', 'plate', 'bar', 'agar'].forEach(function(k) { gl[k] = look(k) })
petriHero.init(gl); petriBar.init(gl, kit)
petriBowl.init({ gl: gl, kit: kit, reduced: false, burst: look('burst'), from: function(i) { var a = petriBar.place(i); return { x: a[0], z: a[1] + 8, k: 1.4 } }, pour: look('pour'), paint: look('paint'), own: none, ink: none })
petriField.init({ gl: gl, kit: kit, reduced: false, viewer: function() { return 0 }, at: function(x, z) { return { x: x, z: z } }, burst: look('burst'), stain: look('stain'), word: none, toss: look('toss'), jolt: none, scale: function() { return 100 }, pitch: function() { return 0.9 },
    fist: function() { return 'fist' }, pane: function(dir) { return { x: dir, y: 0, size: 1, fall: 1 } }, near: function(x, y, size) { return { x: x, y: y, z: 0, k: size } } })

// Both sides own the mutation and one mushroom of every kind; the bots do the rest.
function match(strain, seed) {
    var now = 1000, seen = 0, frame = 0, id = 90000, g, end
    store.clearAll(); store.resetState(seed); petriSystem.init(); store.dispatch('P_START', { mode: 'room', level: 0 }); g = store.state.petri
    petriField.reset(); petriBowl.reset(); petriBar.reset()
    g.players.forEach(function(p) { if (strain) p.strains[strain] = 1; p.rot[15] = 1; p.cells = [1, 2, 3, 4, 5, 6, 7, 1, 2, 7].map(function(c, i) { return { id: ++id, v: 2 << i % 5, c: c } }).concat(Array(6).fill(null)) })
    end = g.round + 2
    for (var t = 0; t < 150 && g.phase === 'play' && g.round < end; t += C.tick) {
        if (++frame % 3 === 0) [0, 1].forEach(function(o) { var a = petriBot.choose(g, o, 3, {}); if (a) { store.tick(); store.dispatch(a.type, a) } })
        petriSystem.update(C.tick); now += C.tick * 1000
        petriBowl.sync(g, 0, now); petriField.sync(g, now, C.tick * 1000)
        g.events.forEach(function(e) { if (e.id > seen) { seen = e.id; petriBowl.play(e); if (e.kind === 'send') petriField.launch(e.unit, { x: 0, y: 9, z: 5, k: 1 }, now); petriField.play(e, g, now) } })
        petriBowl.sync(g, 0, now); petriField.sync(g, now, C.tick * 1000); petriBowl.glide(0.2)
        petriField.draw(g, now); petriField.plates(g, now); petriBowl.draw(50); if (g.stage === 'grow') petriBar.draw(g.players[0], now, false); petriField.drawAir(g, now)
        if (g.stage === 'grow') places[g.players[0].step] = 1; else places[g.stage] = 1
    }
    return g
}
;[''].concat(Object.keys(C.strains)).forEach(function(strain, i) {
    broken = {}; drawn = 0; where = strain || 'no mutation'
    var g = match(strain, 300 + i), bad = Object.keys(broken)
    ok(drawn > 5000 && g.eventId > 50, 'The match was drawn: ' + where + ', ' + drawn + ' things')
    ok(!bad.length, 'Broken numbers with ' + where + ': ' + bad.slice(0, 4).join('; '))
})
ok(['gift', 'pick', 'dish', 'ready', 'aim', 'fight', 'mold'].every(function(k) { return places[k] }), 'Every step was drawn: ' + Object.keys(places))
console.log(passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
