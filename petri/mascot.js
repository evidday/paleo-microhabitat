// How one fighter acts on stage: wind-up, blow, wobble, panic, flight out of the dish. Visual only.
// `x` is the replay record of the fighter: { wind, lunge, hit, goo, patch, fall, last } are moments in ms.
;(function() {
    'use strict'
    var C = petriConfig
    var WIND = 220, BLOW = 320, WOBBLE = 620, FLY = 950, SCREEN = 1900

    function clamp(k) { return Math.max(0, Math.min(1, k)) }
    function ease(k) { k = clamp(k); return k * k * (3 - 2 * k) }
    function since(now, t, life) { return t === undefined || now < t ? 1 : clamp((now - t) / life) }

    // The main class decides the fighting style; hybrids use their first one.
    function style(army) {
        if (army.core) return 'core'
        if (army.owner === 2) return 'mold'
        return army.mask & C.BRAWL ? 'ram' : army.mask & C.SHIELD ? 'belly' : army.mask & C.SPIT ? 'spit' : army.mask & C.HEAL ? 'slap' : 'flail'
    }

    function face(x, now, scene) {
        if (x.fall !== undefined || since(now, x.hit, 420) < 1) return 'ouch'
        if (scene.cheer) return 'happy'
        if (since(now, x.patch, 800) < 1) return 'happy'
        return scene.losing ? 'scared' : ''
    }

    // Returns the pose: offsets on the ground, height, tilt, turn and squash.
    function pose(army, x, now, scene) {
        var dir = scene.dir, p = { x: 0, y: 0, h: 0, roll: 0, yaw: dir * 0.5, sx: 1, sy: 1 }, kind = style(army)
        var wind = since(now, x.wind, WIND), blow = since(now, x.lunge && x.lunge.t, BLOW), hit = since(now, x.hit, WOBBLE), i = scene.i
        if (scene.reduced) { p.sx = p.sy = 1 - (hit < 1 ? 0.08 : 0); return p }
        if (scene.moving) { p.h = Math.abs(Math.sin(now / 75 + i)) * 0.24; p.roll = Math.sin(now / 75 + i) * 0.24 }
        else { p.sy = 1 + Math.sin(now / 170 + i) * 0.035; p.sx = 2 - p.sy }
        if (scene.losing) p.x += Math.sin(now / 19 + i) * 0.045

        if (wind < 1 && blow === 1) {
            var w = Math.sin(wind * Math.PI / 2)
            if (kind === 'spit') { p.sx *= 1 + w * 0.5; p.sy *= 1 + w * 0.12 }                              // cheeks full
            else if (kind === 'belly') { p.sy *= 1 - w * 0.38; p.sx *= 1 + w * 0.25 }                        // crouches to jump
            else { p.x -= dir * w * 0.3; p.roll += dir * w * 0.45; p.sy *= 1 + w * 0.18 }                    // leans back
        }
        if (blow < 1) {
            var b = Math.sin(blow * Math.PI), far = { ram: 0.8, belly: 0.6, slap: 0.45, flail: 0.5, spit: 0, core: 0.1, mold: 0.4 }[kind]
            p.x += x.lunge.x * b * far; p.y += x.lunge.y * b * far
            if (kind === 'ram') { p.roll -= dir * b * 1.25; p.h += b * 0.25; if (x.blows % 3 === 0) p.yaw += blow * Math.PI * 2 }
            if (kind === 'belly') { p.h += b * 0.75; p.sx *= 1 + b * 0.35; p.sy *= 1 - b * 0.15 }
            if (kind === 'slap') p.yaw += Math.sin(blow * Math.PI * 4) * 1.4
            if (kind === 'flail') { p.roll += Math.sin(blow * Math.PI * 6) * 0.5; p.h += b * 0.2 }
            if (kind === 'spit') { p.sx *= 1 - b * 0.3; p.sy *= 1 + b * 0.25; p.roll += dir * b * 0.4; p.x -= dir * b * 0.2 }
            if (kind === 'core') { p.sx *= 1 + b * 0.18; p.sy *= 1 - b * 0.2 }
            if (kind === 'mold') { p.sx *= 1 + b * 0.3; p.sy *= 1 + b * 0.2 }
        }
        if (hit < 1) {
            // Jelly: flat as a pancake first, then a few springy bounces.
            var jelly = Math.pow(1 - hit, 2) * Math.cos(hit * 17) * (army.core ? 0.18 : 0.6)
            p.sy *= 1 - jelly; p.sx *= 1 + jelly * 0.6
            p.x -= dir * Math.sin(Math.min(1, hit * 2) * Math.PI) * 0.16
        }
        if (since(now, x.patch, 500) < 1) p.h += Math.sin(since(now, x.patch, 500) * Math.PI) * 0.35
        if (scene.cheer) {
            var beat = now / 190
            p.h += Math.abs(Math.sin(beat)) * 0.6; p.yaw = Math.sin(beat / 2) * 0.9; p.roll = Math.sin(beat) * 0.22
            p.sy *= 1 + Math.sin(beat * 2) * 0.1
        }
        return p
    }

    function draw(env, army, f, x, now, scene) {
        var gl = env.gl, kit = env.kit, mood = face(x, now, scene), p = pose(army, x, now, scene)
        // Fighters deflate with wounds and puff up again when healed.
        var full = army.core ? 1.15 : 0.62 + Math.min(0.4, Math.sqrt(army.max) * 0.11), size = full * (army.core ? 1 : 0.68 + 0.32 * clamp(f.hp / army.max))
        var mesh = army.owner === 2 ? kit.mold : army.core ? kit['mother' + army.owner] : env.figure(army.owner, army.mask, Math.max(8, army.max * 2), mood)
        var px = f.x + p.x, pz = f.y + p.y

        if (x.fall !== undefined) {
            if (x.last && !scene.reduced) { screenSplat(env, mesh, f, now - x.fall, full); return }
            var k = (now - x.fall) / (scene.reduced ? 300 : FLY)
            if (k >= 1) return
            if (scene.reduced) { gl.draw(mesh, { pos: [f.x, 0.03, f.y], scale: full * (1 - k), lean: 0.35 }); return }
            // Away from the winners, over the glass and out.
            var out = -scene.dir * (C.battle.radius + 2.6) - f.x
            gl.draw(mesh, { pos: [f.x + out * k, 0.3 + Math.sin(k * Math.PI) * 3.4, f.y + x.drift * k], scale: full * (1 - k * 0.25), lean: 0.35, roll: scene.dir * k * 13, stretch: [0.9, 1.15, 0.9] })
            return
        }
        gl.draw(kit.disc, { pos: [px + 0.06, 0.02, pz + 0.08], scale: size * 0.85 * (1 - p.h * 0.25), mode: 2, mul: [0.08, 0.1, 0.12], alpha: 0.45 })
        gl.draw(mesh, { pos: [px, 0.03 + p.h, pz], scale: size, lean: 0.35, yaw: army.core ? 0 : p.yaw, roll: p.roll, stretch: [p.sx, p.sy, p.sx] })

        var top = 0.03 + p.h + size * p.sy * 1.25
        // Spit stays on the face and slides down.
        var goo = since(now, x.goo, 1100)
        if (goo < 1) gl.draw(kit.ball, { pos: [px + scene.dir * 0.1, p.h + size * (0.62 - goo * 0.3), pz + size * 0.55], scale: size * 0.36 * (1 - goo * goo), stretch: [1, 0.75 + goo * 0.7, 0.4], mul: x.gooColour })
        // A white plaster with a green cross: this one has just been healed.
        var patch = since(now, x.patch, 1500)
        if (patch < 1) {
            gl.draw(kit.ball, { pos: [px, top - size * 0.28, pz + size * 0.5], scale: size * 0.36 * Math.min(1, (1 - patch) * 5), stretch: [1.15, 0.75, 0.35], mul: [1, 1, 1] })
            gl.draw(kit.plus, { pos: [px, top - size * 0.28, pz + size * 0.68], scale: size * 0.22 * Math.min(1, (1 - patch) * 5), mode: 4, mul: [0.07, 0.66, 0.32], lean: 0.35 })
        }
        // Dizzy stars after a good blow.
        var dizzy = since(now, x.dizzy, 900)
        if (dizzy < 1 && !scene.reduced) for (var s = 0; s < 3; s++) {
            var a = now / 110 + s * 2.1
            gl.draw(kit.ball, { pos: [px + Math.cos(a) * size * 0.5, top + 0.12, pz + Math.sin(a) * size * 0.3], scale: 0.075, mul: [1, 0.83, 0.12] })
        }
    }

    // The last loser hits the glass in front of the player, sticks and slides down with a squeak.
    function screenSplat(env, mesh, f, age, full) {
        var k = age / SCREEN
        if (k >= 1) return
        var fly = ease(age / 420), slide = Math.max(0, age - 760) / (SCREEN - 760), flat = age < 420 ? 0 : Math.exp(-(age - 420) / 260) * Math.cos((age - 420) / 60) * 0.35
        var s = env.gl.camera.pitch, up = 1.4 - slide * slide * 7, near = fly * 22
        // Towards the eye the projection does not change, so only `up` and the scale move it on screen.
        env.gl.draw(mesh, {
            pos: [f.x * (1 - fly), up * fly * Math.cos(s) + near * Math.sin(s) - fly * 1.4, f.y * (1 - fly) - up * fly * Math.sin(s) + near * Math.cos(s)],
            scale: full + fly * 2.5, lean: 0.35 + fly * 0.45, roll: (1 - fly) * 12 + Math.sin(slide * 9) * 0.12 + 0.25 * fly,
            stretch: [1 + (age > 420 ? 0.22 : 0) + flat, 1 - flat + slide * 0.35, age > 420 ? 0.5 : 1]
        })
    }

    window.petriMascot = { draw: draw, style: style, WIND: WIND, SCREEN: SCREEN }
})()
