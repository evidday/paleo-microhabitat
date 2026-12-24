// Puts a mushroom together from its parts and acts out the comedy: running, windmills, belly bumps, flying caps.
// Purely visual. A pose is a plain object; nothing here is read by the rules.
;(function() {
    'use strict'
    var M = petriModels, C = petriConfig, meshes = {}, gl = null, BLUE = 1, RED = 2, PURPLE = 3, YELLOW = 4, GREEN = 5, ORANGE = 6, RAINBOW = 7

    function init(renderer) { gl = renderer; meshes = {} }
    function mesh(key, make) { return meshes[key] || (meshes[key] = gl.mesh(make())) }
    // How the body looks: a child, a grown one, an old one.
    function age(v) { return v < 4 ? 2 : v < 8 ? 4 : v < 32 ? 8 : 32 }
    function size(v) { return 0.70 + Math.log2(v) * 0.105 }

    function rest(side) { return [side * 0.50, 0.30, 0.20, 1] }
    // p: { side, c, v, x, y, z, scale, yaw, roll, lean, sx, sy, mood, flash, cap (lift), capRoll, left, right (fists), step, over, fine, dim, ghost }
    function draw(p) {
        var o = { yaw: p.yaw || 0, roll: p.roll || 0, lean: p.lean || 0 }, m = petriGL.turn(o), s = p.scale, sx = p.sx || 1, sy = p.sy || 1, detail = p.fine ? 1 : 0.5, end = p.fine ? 'h' : 'l', a = age(p.v)
        function at(x, y, z) { x *= s * sx; y *= s * sy; z *= s * sx; return [p.x + m[0] * x + m[3] * y + m[6] * z, p.y + m[1] * x + m[4] * y + m[7] * z, p.z + m[2] * x + m[5] * y + m[8] * z] }
        function part(shape, pos, form, extra) { gl.body(shape, Object.assign({ pos: pos, scale: s, stretch: form, yaw: o.yaw, roll: o.roll, lean: o.lean, flash: p.flash, fur: p.fine ? 0.045 : 0, over: p.over, mul: p.mul, dim: p.dim, ghost: p.ghost }, extra)) }
        part(mesh('b' + p.side + p.c + a + (p.mood || '') + end, function() { return M.body(p.side, p.c, a, p.mood, detail) }), [p.x, p.y, p.z], [sx, sy, sx])
        var lift = p.cap || 0
        part(mesh('c' + p.c + (a < 8 ? 'y' : 'o') + end, function() { return M.cap(p.c, a, detail) }), at(p.capX || 0, M.NECK + lift, -0.01), [sx, sy, sx], { roll: o.roll + (p.capRoll || 0) })
        if (p.bare) return
        var hand = mesh('f' + p.side + p.c + end, function() { return M.fist(p.side, p.c, detail) }), shoe = mesh('s' + p.side + p.c + end, function() { return M.foot(p.side, p.c, detail) })
        var l = p.left || rest(-1), r = p.right || rest(1)
        part(hand, at(l[0], l[1], l[2]), [l[3], l[3], l[3]])
        part(hand, at(r[0], r[1], r[2]), [-r[3], r[3], r[3]])
        ;[-1, 1].forEach(function(q) {
            var w = p.step === undefined ? 0 : p.step + (q > 0 ? Math.PI : 0), up = p.step === undefined ? 0 : Math.max(0, Math.sin(w)) * 0.16, go = p.step === undefined ? 0 : Math.cos(w) * 0.17
            part(shoe, at(q * 0.19, up - (p.dangle || 0), 0.12 + go), [1, 1, 1])
        })
    }

    // ---------- comedy ----------
    // One mushroom's nerves. hit() and blow() are called by events, pose() turns them into a pose every frame.
    function actor() { return { hit: -9999, blow: -9999, cheer: -9999, strong: false, dx: 0, dz: 0, arm: 1, cap: 0, capV: 0, capRoll: 0, spin: 0 } }
    function strike(a, now, dx, dz) { a.blow = now; a.dx = dx; a.dz = dz; a.arm = -a.arm }
    function suffer(a, now, strong, dx, dz) {
        a.hit = now; a.strong = strong; a.kx = dx; a.kz = dz
        // Hats off: the cap jumps and comes back like on a spring.
        a.capV += strong ? 4.6 : 2.4
        a.spin = (a.spin || 0) + (dx > 0 ? -1 : 1) * (strong ? 7 : 3)
    }
    function bell(k) { return k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI) }
    function out(k) { k = Math.max(0, Math.min(1, k)); return 1 - Math.pow(1 - k, 3) }

    // u: { v, c, n, id }, near: an enemy within reach, soon: 0..1 how close the next blow is, moving: 0..1.
    function pose(a, u, now, dt, state, calm) {
        var c = u.c, id = u.id || 0, kid = u.v < 8, p = { sx: 1, sy: 1, y: 0, roll: 0, yaw: state.yaw || 0, x: 0, z: 0, mood: '', lean: 0, flash: 0 }
        var t = dt / 1000, hit = (now - a.hit) / (a.strong ? 620 : 380), blow = (now - a.blow) / 340, cheer = (now - a.cheer) / 900
        // The cap on its spring.
        a.capV += (-a.cap * 90 - a.capV * 5) * t; a.cap = Math.max(-0.05, a.cap + a.capV * t); if (a.cap < 0 && a.capV < 0) a.capV *= -0.35
        a.capRoll += a.spin * t; a.spin *= Math.pow(0.02, t); a.capRoll *= Math.pow(a.cap > 0.05 ? 0.6 : 0.001, t)
        if (calm) return Object.assign(p, { mood: hit < 1 ? 'ouch' : cheer < 1 ? 'happy' : '', cap: 0 })
        p.cap = a.cap; p.capRoll = a.capRoll
        var breath = Math.sin(now / 260 + id * 1.7), hurt = u.n < u.v * 0.34, wind = state.soon || 0, run = state.moving || 0
        p.sy = 1 + breath * 0.022; p.sx = 1 - breath * 0.016
        p.left = [-0.50, 0.30 + breath * 0.02, 0.20, 1]; p.right = [0.50, 0.30 - breath * 0.02, 0.20, 1]

        if (run > 0.1) {
            var w = now / 62 * state.quick + id
            p.step = w; p.y = Math.abs(Math.sin(w)) * 0.11; p.roll = Math.sin(w) * 0.13; p.lean = -0.10
            p.left = [-0.50, 0.36 + Math.cos(w) * 0.10, 0.18 - Math.sin(w) * 0.26, 1]; p.right = [0.50, 0.36 - Math.cos(w) * 0.10, 0.18 + Math.sin(w) * 0.26, 1]
            // A bomb runs in panic with its hands up, a ram puts its head down.
            if (c === ORANGE) { p.left = [-0.42, 0.98 + Math.sin(w * 2) * 0.12, 0.05, 1]; p.right = [0.42, 0.98 - Math.sin(w * 2) * 0.12, 0.05, 1]; p.roll *= 1.7 }
            if (c === RED && !kid) { p.lean = -0.34; p.left[2] += 0.12; p.right[2] += 0.12 }
            if (c === BLUE) { p.roll *= 1.6; p.y *= 0.6 }
            if (c === RAINBOW) p.yaw += Math.sin(w * 0.25) * 0.5
        } else if (!state.near && cheer >= 1) {
            // Bored: looks around, waves, scratches the head.
            var mood = (now / 1000 + id * 3.7) % 7
            if (mood < 1.2) p.yaw += Math.sin(mood / 1.2 * Math.PI * 2) * 0.7
            else if (mood > 5.6) p.right = [0.40, 0.80 + Math.sin(now / 60) * 0.05, 0.10, 1]
        }

        // Before the blow: a big silly wind-up.
        if (wind > 0 && blow > 1) {
            var g = wind * wind
            p.mood = 'effort'
            if (kid) { p.lean = 0.12 * g; p.left = [-0.52, 0.50 + Math.sin(now / 35) * 0.25, 0.3, 1]; p.right = [0.52, 0.50 + Math.cos(now / 35) * 0.25, 0.3, 1] }
            else if (c === RED) { var q = now / 48; p[a.arm > 0 ? 'left' : 'right'] = [-a.arm * 0.62, 0.55 + Math.sin(q) * 0.34, -0.05 + Math.cos(q) * 0.34, 1.15 + g * 0.3]; p[a.arm > 0 ? 'right' : 'left'] = [a.arm * 0.34, 0.42, 0.52, 1.1]; p.lean = 0.16 * g; p.roll = a.arm * 0.12 * g }
            else if (c === BLUE) { p.sx = 1 + g * 0.22; p.sy = 1 + g * 0.06; p.lean = 0.30 * g; p.left = [-0.66, 0.36, 0.02, 1]; p.right = [0.66, 0.36, 0.02, 1] }
            else if (c === YELLOW) { p.sy = 1 + g * 0.20; p.sx = 1 + g * 0.14; p.lean = 0.24 * g; p.cap += -0.05 * g; p.left = [-0.30, 0.34, 0.50, 1]; p.right = [0.30, 0.34, 0.50, 1] }
            else if (c === ORANGE) { p.mood = 'scared'; p.sx = 1 + g * 0.30 + Math.sin(now / 22) * 0.05; p.sy = 1 + g * 0.22 + Math.cos(now / 22) * 0.05; p.flash = (Math.sin(now / 40) * 0.5 + 0.5) * g * 0.55; p.left = [-0.36, 0.52, 0.42, 1]; p.right = [0.36, 0.52, 0.42, 1] }
            else if (c === PURPLE) { p.mood = ''; p.left = [-0.42, 0.60 + Math.sin(now / 55) * 0.09, 0.50, 1.05]; p.right = [0.42, 0.60 + Math.cos(now / 48) * 0.09, 0.50, 1.05]; p.roll = Math.sin(now / 110) * 0.16 * g }
            else if (c === RAINBOW) { p.mood = 'happy'; p.yaw -= g * 0.9; p.left = [-0.72, 0.42, 0, 1]; p.right = [0.72, 0.42, 0, 1] }
            else { p.left = [-0.60, 0.70 * g + 0.3, 0.1, 1]; p.right = [0.60, 0.70 * g + 0.3, 0.1, 1] }
        }
        if (blow >= 0 && blow < 1) {
            var b = bell(blow), far = state.shoots ? -0.22 : 0.42
            p.mood = 'effort'
            p.x += a.dx * b * far; p.z += a.dz * b * far
            if (kid) { p.y += b * 0.20; p.lean = -0.55 * b; p.left = [-0.35, 0.40, 0.20 + b * 0.5, 1]; p.right = [0.35, 0.40, 0.20 + b * 0.5, 1] }
            else if (c === RED) { p[a.arm > 0 ? 'right' : 'left'] = [a.arm * (0.42 - b * 0.2), 0.42 + b * 0.12, 0.25 + b * 0.95, 1.15 + b * 0.75]; p.roll = -a.arm * 0.28 * b; p.lean = -0.26 * b }
            else if (c === BLUE) { p.y += b * 0.42; p.sx = 1 + b * 0.34; p.sy = 1 - b * 0.16; p.lean = 0.26 * b; p.left = [-0.74, 0.62 * b + 0.3, -0.12, 1]; p.right = [0.74, 0.62 * b + 0.3, -0.12, 1] }
            else if (c === YELLOW) { p.sy = 1 - b * 0.24; p.sx = 1 + b * 0.18; p.lean = 0.34 * b; p.y += b * 0.16; if (blow < 0.12) a.capV = 3.4 }
            else if (c === GREEN) { p.mood = 'happy'; p.y += b * 0.26; p.left = [-0.34, 0.50 + b * 0.5, 0.46, 1.1]; p.right = [0.34, 0.50 + b * 0.5, 0.46, 1.1]; p.roll = Math.sin(blow * 14) * 0.18 }
            else if (c === PURPLE) { p.left = [-0.20, 0.66, 0.42 + b * 0.55, 1.25]; p.right = [0.20, 0.66, 0.42 + b * 0.55, 1.25]; p.sy = 1 + b * 0.14 }
            else if (c === RAINBOW) { p.mood = 'happy'; p.yaw += out(blow) * 12.57 - 0.9 * (1 - blow); p.y += b * 0.30; p.left = [-0.95, 0.45, 0, 1.3]; p.right = [0.95, 0.45, 0, 1.3] }
            else p.lean = -0.4 * b
        }
        // After somebody's blow: squashed like jelly; a strong one turns a somersault in the air.
        if (hit >= 0 && hit < 1) {
            var j = Math.pow(1 - hit, 2) * Math.cos(hit * 17) * 0.36
            p.mood = 'ouch'; p.sy *= 1 - j; p.sx *= 1 + j * 0.65; p.flash = hit < 0.18 ? 0.30 : 0
            p.x += (a.kx || 0) * bell(hit) * (a.strong ? 0.42 : 0.18); p.z += (a.kz || 0) * bell(hit) * (a.strong ? 0.42 : 0.18)
            if (a.strong && !kid) { p.y += bell(hit) * 0.95; p.roll += (a.kx > 0 ? -1 : 1) * out(hit) * 6.283; p.dangle = 0.05 }
            else p.roll += (a.kx > 0 ? -1 : 1) * bell(hit) * 0.34
            p.left = [-0.62, 0.72, -0.05, 1]; p.right = [0.62, 0.72, -0.05, 1]
        } else if (cheer >= 0 && cheer < 1) {
            // A won duel: jumps with both fists up and turns around for the audience.
            p.mood = 'happy'; p.y += Math.abs(Math.sin(cheer * 9.42)) * 0.5; p.yaw += out(cheer) * 6.283
            p.left = [-0.44, 1.02, 0.08, 1.15]; p.right = [0.44, 1.02, 0.08, 1.15]; p.roll = Math.sin(cheer * 19) * 0.12
        } else if (hurt) {
            // Barely standing.
            p.mood = p.mood || 'scared'; p.roll += Math.sin(now / 210 + id) * 0.17; p.sy *= 0.94; p.capRoll += 0.22
        }
        if (state.healed) { p.mood = 'happy'; p.y += bell(state.healed) * 0.4 }
        return p
    }

    // Somebody asleep blows a bubble with the nose.
    function bubble(x, y, z, scale, now, calm) { var k = calm ? 0.7 : 0.5 + Math.sin(now / 620) * 0.45; gl.glass(meshes.bubble || (meshes.bubble = gl.mesh(new petriClay.Clay().of(0, 1).ball(0, 0, 0, 1, 1, 1, [1, 1, 1], { rows: 9 }))), { pos: [x + 0.10 * k * scale, y + 0.06 * k * scale, z], scale: (0.05 + 0.17 * k) * scale, mul: [0.75, 0.92, 1] }) }

    window.petriHero = { bubble: bubble, init: init, draw: draw, size: size, actor: actor, strike: strike, suffer: suffer, pose: pose }
})()
