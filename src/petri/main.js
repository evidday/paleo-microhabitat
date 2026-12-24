// Wiring: seed, modules, the fixed-step loop and the rival's hands.
;(function() {
    'use strict'
    var C = petriConfig, raw = new URLSearchParams(location.search).get('seed'), seed = raw === null ? Date.now() >>> 0 : Number(raw)
    if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) seed = 42
    var stopped = false, last = 0, debt = 0, wait = 0

    store.resetState(seed)
    petriSystem.init()
    petriRoom.init()
    try {
        petriView.init(document.getElementById('scene-canvas'), document.getElementById('scene-labels'))
    } catch (e) {
        console.error(e)
        document.getElementById('no-webgl').hidden = false
        document.getElementById('play').disabled = document.getElementById('with-friend').disabled = true
        return
    }
    petriUI.mount()
    document.getElementById('setup').addEventListener('click', function(e) { if (e.target.closest('#play')) nurseryMusic.start() })
    nurseryMusic.init()

    // The rival acts at the pace of its level and hurries up when it is waited for. In a room there is a friend instead.
    function rival(g) {
        if (g.mode !== 'solo') return
        wait -= C.tick * (g.players[0].step === 'ready' ? 8 : 1)
        if (wait > 0) return
        wait += C.levels[Math.min(C.levels.length - 1, g.level)].pace
        var a = petriBot.choose(g, 1, g.level)
        if (a) store.dispatch(a.type, a)
    }
    // The world stands still while the rules are open or the friend is away; a guest only watches the host's world.
    function running(g) { return g.phase === 'play' && (g.mode === 'solo' ? !petriUI.paused() : petriRoom.role() === 0 && petriRoom.present()) }

    function loop(t) {
        if (stopped) return
        var g = store.state.petri
        debt = Math.min(0.25, debt + (t - last) / 1000)
        last = t
        while (debt >= C.tick) {
            debt -= C.tick
            g = store.state.petri
            if (!running(g)) continue
            store.tick()
            rival(g)
            petriSystem.update(C.tick)
        }
        g = store.state.petri
        if (g.players) nurseryMusic.sync({ phase: g.phase === 'over' ? 'over' : g.stage === 'fight' ? 'battle' : 'prepare', challenge: g.stage === 'mold' })
        petriRoom.pulse(t)
        petriUI.frame()
        petriView.animate(t, g, petriRoom.viewer(g))
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(function(t) { last = t; loop(t) })
    addEventListener('pagehide', function(e) {
        if (e.persisted) return
        stopped = true
        petriView.dispose()
    })
})()
