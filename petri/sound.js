// Tiny synthesised noises: boing, bonk, splat. They obey the same switch as the music.
;(function() {
    'use strict'
    var ctx = null, busyUntil = 0

    function ready() {
        if (!nurseryMusic.status().enabled || document.hidden) return false
        var Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return false
        // The browser allows sound only after a gesture; every fight starts long after the first one.
        if (!ctx) ctx = new Audio()
        if (ctx.state === 'suspended') ctx.resume()
        return true
    }

    // One voice: pitch slides through `notes` during `time` seconds.
    function voice(type, notes, time, loud, delay) {
        var t = ctx.currentTime + (delay || 0), osc = ctx.createOscillator(), gain = ctx.createGain()
        osc.type = type
        osc.frequency.setValueAtTime(notes[0], t)
        notes.slice(1).forEach(function(n, i) { osc.frequency.exponentialRampToValueAtTime(n, t + time * (i + 1) / (notes.length - 1)) })
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(loud, t + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + time)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + time + 0.02)
    }

    var SOUNDS = {
        ram: function(k) { voice('sine', [260 * k, 90], 0.14, 0.16); voice('triangle', [520 * k, 180], 0.08, 0.07) },
        belly: function(k) { voice('sine', [120 * k, 320 * k, 130 * k, 240 * k], 0.34, 0.14) },
        spit: function(k) { voice('sawtooth', [180 * k, 620 * k], 0.09, 0.035); voice('sine', [700 * k, 160], 0.16, 0.1, 0.22) },
        slap: function(k) { voice('square', [900 * k, 240], 0.05, 0.04) },
        flail: function(k) { voice('triangle', [340 * k, 200], 0.09, 0.09) },
        heal: function(k) { voice('sine', [660 * k, 665 * k], 0.14, 0.08); voice('sine', [990 * k, 995 * k], 0.22, 0.08, 0.1) },
        fly: function(k) { voice('sine', [420 * k, 1250 * k, 300 * k], 0.62, 0.09) },
        screen: function() { voice('sine', [300, 60], 0.2, 0.25, 0.4); voice('triangle', [900, 1300, 700, 1000, 500], 0.8, 0.035, 0.85) },
        cheer: function() { [523, 659, 784, 1047].forEach(function(n, i) { voice('triangle', [n, n * 1.01], 0.16, 0.08, i * 0.09) }) },
        munch: function(k) { [0, 0.11, 0.22].forEach(function(d) { voice('square', [260 * k, 120], 0.06, 0.045, d) }) },
        burp: function(k) { voice('sawtooth', [150 * k, 95, 120 * k, 62], 0.55, 0.1, 0.12); voice('square', [74 * k, 48], 0.5, 0.05, 0.14) },
        snore: function(k) { voice('sine', [150 * k, 95, 210 * k], 0.5, 0.09); voice('sine', [620 * k, 940 * k], 0.22, 0.035, 0.42) },
        plop: function(k) { voice('sine', [520 * k, 170], 0.11, 0.1) },
        giggle: function(k) { [0, 0.12, 0.24, 0.36].forEach(function(d, i) { voice('triangle', [230 * k + i % 2 * 60, 150], 0.1, 0.09, d) }) },
        coin: function(k) { voice('sine', [880 * k, 1320 * k], 0.12, 0.07) }
    }

    // `vary` makes each repeat a little different without any random numbers.
    function play(name, vary) {
        if (!ready()) return
        var loud = name === 'screen' || name === 'cheer' || name === 'fly'
        if (!loud && ctx.currentTime < busyUntil) return
        busyUntil = ctx.currentTime + 0.055
        SOUNDS[name](0.85 + ((vary || 0) * 7 % 10) / 28)
    }

    window.petriSound = { play: function(name, vary) { try { play(name, vary) } catch (e) {} } }
})()
