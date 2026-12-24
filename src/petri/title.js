// The first picture of the game: one dish on the steel table where everybody is already fighting. No state, no rules.
;(function() {
    'use strict'
    var H = petriHero, M = petriModels, L = petriLab, gl = null, kit = null, env = null, clock = 0, R = 3.72
    // side, colour, number, place. Pairs fight each other; the last two just make a fuss.
    var CAST = [
        { side: 0, c: 2, v: 32, x: -1.62, z: 1.02, foe: 1 }, { side: 1, c: 1, v: 32, x: 0.10, z: 0.86, foe: 0 },
        { side: 0, c: 4, v: 16, x: 2.55, z: 0.30, foe: 3 }, { side: 1, c: 3, v: 16, x: 1.35, z: -1.30, foe: 2 },
        { side: 0, c: 7, v: 32, x: -1.15, z: -1.55 }, { side: 1, c: 6, v: 8, run: true }, { side: 0, c: 5, v: 4, x: 1.55, z: 2.25 }
    ]
    var SPOTS = [[0, -2.25, -0.55, 0.80, 1], [1, 0.35, -2.55, 0.74, 2], [2, 2.55, -1.15, 0.70, 4], [1, -0.75, 2.62, 0.62, 2], [0, 2.75, 1.45, 0.52, 1], [2, -2.55, 1.95, 0.58, 4], [0, 0.55, -0.35, 0.42, 1]]
    var HABIT = { 1: [M.rgb('#2468ff'), M.rgb('#0c1f66'), [0.93, 0.96, 1]], 2: [M.rgb('#f2301f'), M.rgb('#6d0d12'), [1, 0.94, 0.92]], 4: [M.rgb('#ffc917'), M.rgb('#c98a00'), [1, 0.96, 0.72]] }

    function init(tools) { env = tools; gl = env.gl; kit = env.kit; CAST.forEach(function(s, i) { s.a = H.actor(); s.id = i; s.next = 500 + i * 370; s.last = 0 }) }
    function camera(w, h) {
        var wide = w / h > 1.12, px = wide ? Math.min(w * 0.50 / (R * 2.2), h * 0.86 / (R * 2.0)) : Math.min(w * 0.98 / (R * 2.2), h * 0.56 / (R * 2.0))
        return { target: [0, 0.35, 0], pitch: 0.70, px: px, x: wide ? w * 0.70 : w * 0.5, y: wide ? h * 0.55 : h * 0.33, lens: 1.35 }
    }

    // Blows go round by a simple timetable, so the fight never ends and never repeats too soon.
    function brawl(now) {
        CAST.forEach(function(s) {
            if (s.foe === undefined || now < s.next) return
            var f = CAST[s.foe], dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz) || 1, strong = Math.floor(now / 100 + s.id * 3) % 4 === 0
            s.last = now; s.next = now + 1250 + (now * 7 + s.id * 311) % 700
            H.strike(s.a, now, dx / d, dz / d)
            H.suffer(f.a, now + 90, strong, dx / d, dz / d)
            env.burst(f.x, f.z, M.tint(s.c), strong ? 14 : 7, strong ? 2.2 : 1.4)
            env.stain(f.x / R, f.z / R, M.tint(s.c), 0.85, 0.07, 1.5)
            if (strong && CAST[4]) CAST[4].a.cheer = now
        })
    }

    function draw(now, dt, ink, own) {
        if (now - clock > 2000) CAST.forEach(function(s) { if (s.next) s.next = now + 500 + s.id * 370 })
        clock = now
        if (!env.reduced) brawl(now)
        gl.steel({ pos: [0, -0.32, 0], set: { uSize: 60, uFeet: [0, 0, R + 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0], uHue: [1, 0.95, 0.86, 1, 0.5, 0.45, 1, 0.85, 0.4] } })
        gl.agar({ pos: [0, 0, 0], ink: ink, own: own, set: { uSize: R + 0.03, uDish: 0, uFlip: 1, uHex: 90, uStep: 1, uAlarm: 0, uJelly: [0.95, 0.76, 0.42], uGlow: [0, 0, 0] } })
        L.full(kit.shot, kit.wine, -5.4, -4.9, 1.0, [0.88, 0.06, 0.05], 1, -0.32); L.full(kit.shot, kit.wine, -2.6, -6.6, 1.0, [0.98, 0.72, 0.04], 1, -0.32); L.full(kit.shot, kit.wine, 0.6, -7.6, 1.0, [0.05, 0.24, 0.92], 1, -0.32)
        L.full(kit.bottle, kit.liquid, 5.0, -6.2, 0.95, [0.55, 0.68, 0.74], 1.1, -0.32); L.full(kit.bottle, kit.liquid, 6.9, -4.9, 0.95, [0.55, 0.68, 0.74], 0.9, -0.32)
        SPOTS.forEach(function(s, i) { var c = HABIT[s[4]], r = s[3] * (1 + (env.reduced ? 0 : Math.sin(now / 900 + i * 2) * 0.02)); gl.colony({ kind: s[0], pos: [s[1], 0, s[2]], grow: [r, (s[0] === 2 ? 0.52 : 0.40) * r, 0.17 * r, i * 2.4], heart: c[1], body: c[0], pale: c[2], alpha: 1, coat: 10 }) })
        CAST.forEach(function(s) {
            var f = s.foe === undefined ? null : CAST[s.foe], state = { yaw: 0, near: !!f, quick: 1, moving: 0, soon: 0, shoots: s.c === 4 }, x = s.x, z = s.z, big = H.size(s.v)
            if (f) { state.yaw = Math.max(-0.95, Math.min(0.95, Math.atan2(f.x - s.x, Math.max(0.35, f.z - s.z + 1.1)))); state.soon = Math.max(0, 1 - (s.next - now) / 520) }
            // The bomb runs round the dish in panic and never finds the way out.
            if (s.run) { var w = env.reduced ? 1 : now / 1500; x = Math.cos(w) * 3.0; z = Math.sin(w) * 2.95; state.moving = env.reduced ? 0 : 1; state.yaw = Math.atan2(-Math.sin(w), Math.max(0.15, Math.cos(w) + 0.6)); s.x = x; s.z = z }
            var p = H.pose(s.a, { v: s.v, n: s.v, c: s.c, id: s.id }, now, dt, state, env.reduced)
            if (s.id === 6 && !env.reduced) { p.y += Math.abs(Math.sin(now / 170)) * 0.25; p.mood = 'happy'; p.left = [-0.44, 1.0, 0.08, 1]; p.right = [0.44, 1.0, 0.08, 1] }
            x += p.x; z += p.z
            gl.mark(kit.disc, { pos: [x + 0.05, 0.02, z + 0.05], scale: big * (0.80 - Math.min(0.4, p.y * 0.3)), mul: [0.02, 0.02, 0.03], alpha: 0.6 * (1 - Math.min(0.7, p.y * 0.8)), soft: true })
            H.draw(Object.assign(p, { side: s.side, c: s.c, v: s.v, x: x, y: 0.02 + p.y * big, z: z, scale: big, lean: 0.44 + p.lean, fine: true }))
        })
        gl.glass(kit.myDish, { pos: [0, 0, 0], mul: [0.84, 0.93, 0.96], wet: 0.5, lip: 0.85 })
    }

    window.petriTitle = { init: init, draw: draw, camera: camera, radius: R }
})()
