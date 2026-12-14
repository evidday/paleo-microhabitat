// Wiring: seed, modules, render loop and the rival's thinking pace.
;(function() {
    'use strict'
    var raw = new URLSearchParams(location.search).get('seed'), seed = raw === null ? Date.now() >>> 0 : Number(raw)
    if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) seed = 42
    var timer = null, stopped = false, pace = { P_SLIDE: 420, P_PLANT: 1050, P_WARM: 700, P_HEAT: 1100 }, REST = 1100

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

    function schedule() {
        clearTimeout(timer)
        var g = store.state.petri
        if (g.players) nurseryMusic.sync({ phase: g.phase === 'over' ? 'over' : petriRules.moldy(g) > 4 ? 'battle' : 'prepare', challenge: g.round > 4 })
        if (stopped || g.phase !== 'play') return
        // The moves are over: everybody looks at the last one, then the turn passes by itself. In a room the host does it.
        if (g.players[g.active].moves < 1) { if (g.mode !== 'room' || petriRoom.role() === 0) timer = setTimeout(function act() { if (petriView.busy() && !document.hidden) timer = setTimeout(act, 150); else store.dispatch('P_END') }, REST); return }
        if (g.mode !== 'solo' || g.active !== 1) return
        var a = petriBot.choose(g, petriUI.beginner() ? { wild: 1, stiff: 1 } : null)   // an easier rival until the first win
        timer = setTimeout(function act() {
            // The rival thinks only after the fight has been watched.
            if (petriView.busy()) { timer = setTimeout(act, 150); return }
            store.dispatch(a.type, a)
        }, pace[a.type] || 300)
    }
    var off = store.subscribeTo('petri', schedule)

    function loop(t) {
        if (stopped) return
        petriView.animate(t)
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    addEventListener('pagehide', function(e) {
        if (e.persisted) return
        stopped = true
        clearTimeout(timer)
        off()
        petriView.dispose()
    })
})()
