// The fight on stage: replays a petriBattle result in its own big dish. Visual only.
;(function() {
    'use strict'
    var C = petriConfig, M = petriModels, R = C.battle.radius, OPEN = 900, CLOSE = 1500, FADE = 240, FREEZE = 90
    var WORDS = { ram: ['БОНК!', 'БДЫЩЬ!', 'ТЫДЫЩ!'], belly: ['БОИНЬК!', 'ПУЗОМ!', 'БУМС!'], spit: ['ТЬФУ!', 'ПЛЮХ!', 'ХАРК!'], slap: ['ШЛЁП!', 'ЛЯСЬ!'], flail: ['ТЫК!', 'ПЛЮМ!'], core: ['БА-БАХ!'], mold: ['ЧАВК!', 'ХРУМ!'] }
    var gl, kit, reduced, env, pool = null, show = null, last = 0, ended = -9999

    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
    function mix(a, b, k) { return a + (b - a) * k }
    function uv(x, y) { return [x / R * 0.5 + 0.5, y / R * 0.5 + 0.5] }
    function tint(owner, mask) { return owner === 2 ? [0.09, 0.09, 0.11] : M.tileTint(owner, mask)[0] }

    function init(e) {
        env = e; gl = e.gl; kit = e.kit; reduced = e.reduced
        pool = { sim: null, tex: gl.texture() }
    }

    function begin(list, force, now) {
        var fight = petriBattle.fight(list, force, true), main = [0, 1].map(function(s) { return list.find(function(x) { return x.side === s && x.main }) })
        pool.sim = petriFluid.create(80)
        show = {
            force: force, list: list, fight: fight, t: now, clock: 0, speed: now - ended < 1500 ? 1.8 : 1,   // fights in a row go faster
            step: -1, fx: [], words: [], wordAt: 0, said: 0, freeze: 0, jolt: -9999, tick: 0,
            cast: fight.army.map(function(a, i) { return { blows: 0, drift: (i * 37 % 10 - 5) * 0.5 } }),
            tints: main.map(function(x) { return tint(x.owner, x.mask) }), owners: main.map(function(x) { return x.owner })
        }
        show.length = (fight.frames.length - 1) * C.battle.step * 1000
        // Sides stay where the board has them: warm on the left, cool on the right.
        show.flip = main[0].owner === 1 || main[1].owner === 0
        if (show.flip) fight.frames.forEach(function(f) { f.army.forEach(function(p) { p.x = -p.x }) })
        // The very last loser gets the best exit.
        for (var i = fight.frames.length - 1; i >= 0 && !show.finale; i--) fight.frames[i].events.forEach(function(e) {
            if (e.kind === 'fall' && fight.army[e.to].side !== fight.winner && fight.army[e.to].owner !== 2) show.finale = { who: e.to }
        })
        if (show.finale) show.cast[show.finale.who].last = true
        last = now
        paint(0.07)
    }

    // Before the clash each colony floods its half; after it the winner takes the whole dish.
    function paint(pull, winner) {
        pool.sim.target(function(x) {
            if (winner === undefined && Math.abs(x - 0.5) < 0.07) return [0.97, 0.97, 0.97, 0, pull]
            var c = show.tints[winner === undefined ? ((x < 0.5) !== show.flip ? 0 : 1) : winner]
            return [c[0], c[1], c[2], 0.92, pull]
        })
    }

    function splash(x, y, colour, count, power, now) {
        for (var i = 0; i < (reduced ? 2 : count); i++) {
            var a = i * 2.4 + x * 3, v = power * (0.4 + (i * 37 % 10) / 14)
            show.fx.push({ t: now, life: 420 + i * 23 % 260, x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, up: 0.8 + (i * 53 % 10) / 8, colour: colour, size: 0.06 + (i * 29 % 10) / 130 })
        }
    }

    // Comic words: one at a time, so they stay funny and readable.
    function shout(kind, x, y, colour, now, force) {
        if (!force && now < show.wordAt) return
        show.wordAt = now + 520
        var list = WORDS[kind] || [kind]
        show.words.push({ text: list[show.said++ % list.length], x: x, y: y, colour: colour, t: now, tilt: show.said % 2 ? -0.16 : 0.13 })
    }
    function css(c) { return 'rgb(' + c.map(function(v) { return Math.round(Math.min(1, v * 0.85) * 255) }).join(',') + ')' }

    // Turn the events of one simulation step into blows, shots and puddles.
    function strike(index, now) {
        var f = show.fight.frames[index], army = show.fight.army, soon = show.fight.frames[index + 2]
        // The replay knows the future, so fighters can wind up before a blow.
        if (soon) soon.events.forEach(function(e) { if (e.from !== undefined && e.kind !== 'heal') show.cast[e.from].wind = now })
        f.events.forEach(function(e) {
            var b = f.army[e.to], victim = army[e.to], colour = tint(victim.owner, victim.mask), x = show.cast[e.to]
            if (e.kind === 'fall') {
                x.fall = now
                show.freeze = now + FREEZE
                show.jolt = now
                splash(b.x, b.y, colour, 12, 1.5, now)
                petriSound.play(x.last ? 'screen' : 'fly', e.to)
                if (x.last) setTimeout(function() { if (show) { show.jolt = last; shout('ШМЯК!', 0, -1.6, colour, last, true) } }, 420 / show.speed)
                var q = uv(b.x, b.y)
                pool.sim.splat(q[0], q[1], show.tints[1 - victim.side], 1, 0.1, reduced ? 0 : 2.4)
                return
            }
            var a = f.army[e.from], who = army[e.from], me = show.cast[e.from], kind = petriMascot.style(who), own = tint(who.owner, who.mask)
            if (e.kind === 'heal') {
                show.fx.push({ t: now, life: 420, plus: true, x: a.x, y: a.y, tx: b.x, ty: b.y, size: 0.3 })
                x.patch = now + 400
                show.words.push({ text: '+' + Math.max(1, Math.round(e.amount)), x: b.x, y: b.y, colour: [0.05, 0.62, 0.3], t: now + 400, tilt: 0, calm: true })
                petriSound.play('heal', e.to)
                return
            }
            me.blows++
            me.lunge = { t: now, x: b.x - a.x, y: b.y - a.y }
            var late = e.kind === 'spit' ? 280 : 110
            x.hit = now + late
            if (kind === 'ram' || kind === 'core' || kind === 'belly') x.dizzy = now + late + 150
            shout(kind, (a.x + b.x) / 2, (a.y + b.y) / 2, own, now + late)
            petriSound.play(kind === 'core' ? 'belly' : kind === 'mold' ? 'slap' : kind, e.from + me.blows)
            if (e.kind === 'spit') {
                show.fx.push({ t: now, life: 280, shot: true, x: a.x, y: a.y, tx: b.x, ty: b.y, colour: own, size: 0.24 })
                x.goo = now + late; x.gooColour = own
                splash(b.x, b.y, own, 4, 1, now + late)
            } else {
                splash(b.x, b.y, colour, 3, 0.9, now + late)
                var p = uv((a.x + b.x) / 2, (a.y + b.y) / 2)
                if (!reduced) pool.sim.push(p[0], p[1], (b.x - a.x) * 0.5, (b.y - a.y) * 0.5, 0.07)
            }
        })
        f.army.forEach(function(p, i) {
            if (p.hp <= 0 || (index + i) % 3) return
            var w = army[i], s = uv(p.x, p.y)
            pool.sim.splat(s[0], s[1], tint(w.owner, w.mask), 0.35, 0.06, 0)
        })
    }

    function drawWords(ctx, unit) {
        show.words = show.words.filter(function(w) { return last < w.t + 900 })
        show.words.forEach(function(w) {
            var k = (last - w.t) / 900
            if (k < 0) return
            var q = gl.project([w.x, 1.5, w.y]), pop = w.calm || reduced ? 1 : 1 + Math.max(0, 1 - k * 6) * 0.8, px = Math.max(w.calm ? 17 : 22, unit * (w.calm ? 0.42 : 0.62))
            ctx.save()
            ctx.translate(q.x, q.y - k * unit * 0.9)
            ctx.rotate(w.tilt)
            ctx.scale(pop, pop)
            ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
            ctx.font = '400 ' + px + 'px Russo, sans-serif'
            ctx.lineJoin = 'round'
            ctx.lineWidth = px * 0.26
            ctx.strokeStyle = '#fff'
            ctx.strokeText(w.text, 0, 0)
            ctx.fillStyle = css(w.colour)
            ctx.fillText(w.text, 0, 0)
            ctx.restore()
        })
    }

    // Strength of both sides; below the winner stands the reason.
    function drawForces(ctx, canvas, rect, total, start, finished) {
        var ratio = canvas.width / (rect.width || 1), top = gl.project([0, 0, -R]), side = gl.project([R, 0, 0]), wide = rect.width > rect.height * 1.1
        var big = Math.max(34, Math.min(72, rect.height * 0.09)), small = Math.max(18, big * 0.46)
        if (ctx.canvas.width !== canvas.width || ctx.canvas.height !== canvas.height) { ctx.canvas.width = canvas.width; ctx.canvas.height = canvas.height }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        ctx.clearRect(0, 0, rect.width, rect.height)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ;[0, 1].forEach(function(s) {
            var f = show.force[s], right = s !== +show.flip, mold = show.owners[s] === 2, half = (rect.width - (side.x - rect.width / 2) * 2) / 4
            var won = finished && s === show.fight.winner, gone = Math.max(0, show.force[1 - s].own - Math.ceil(show.force[1 - s].own * total[1 - s] / Math.max(0.01, start[1 - s])))
            var lines = won ? [f.own + ' − ' + show.force[1 - s].own + ' = ' + f.left] : mold ? ['плесень'] : []
            var x = wide ? (right ? rect.width - Math.max(70, half) : Math.max(70, half)) : rect.width * (right ? 0.75 : 0.25)
            var y = wide ? rect.height * 0.4 : Math.max(big, top.y - big - lines.length * small * 1.35 - 12)
            ctx.globalAlpha = finished && !won ? 0.3 : 1
            ctx.fillStyle = mold ? '#111416' : show.owners[s] ? '#3a44ee' : '#d9200f'
            ctx.font = '400 ' + big * (won && !reduced ? 1.15 : 1) + 'px Russo, sans-serif'
            // A fight is a subtraction: the loser melts to nothing, the winner loses exactly as much.
            ctx.fillText(String(s === show.fight.winner ? (finished ? f.left : Math.max(f.left, f.own - gone)) : Math.ceil(f.own * total[s] / Math.max(0.01, start[s]))), x, y)
            ctx.font = '400 ' + small + 'px Russo, sans-serif'
            ctx.fillStyle = '#4a5559'
            lines.forEach(function(l, i) { var wing = ctx.measureText(l).width / 2 + 8; ctx.fillText(l, Math.max(wing, Math.min(rect.width - wing, x)), y + big * 0.85 + i * small * 1.35) })
        })
    }

    function draw(now, canvas, ctx) {
        var dt = Math.min(60, Math.max(0, now - last)), rect = canvas.getBoundingClientRect(), age = now - show.t, frames = show.fight.frames
        last = now
        if (age > OPEN && (now > show.freeze || reduced)) show.clock += dt * show.speed
        var at = Math.min(frames.length - 1, show.clock / 1000 / C.battle.step), step = Math.floor(at), part = at - step
        while (show.step < step) strike(++show.step, now)
        var finished = show.clock >= show.length, after = finished ? (show.end = show.end || now, (now - show.end) * Math.min(2, show.speed)) : 0
        if (finished && !show.flooded) { show.flooded = true; paint(0.07, show.fight.winner); petriSound.play('cheer') }
        else if (!finished && age > OPEN && !show.open) { show.open = true; paint(0) }

        var sin = Math.sin(gl.camera.pitch), px = Math.min(rect.width / (R * 2 + 1.2), rect.height / ((R * 2 + 0.6) * sin + 1.5))
        gl.camera.zoom = rect.width / px / 2
        var jolt = reduced ? 0 : Math.max(0, 1 - (now - show.jolt) / 240) * 0.16
        gl.camera.target = [Math.sin(now / 15) * jolt, 0, -0.75 + Math.cos(now / 19) * jolt]
        if (show.tick++ % 2 === 0) { pool.sim.step(reduced); gl.upload(pool.tex, pool.sim.n, pool.sim.pixels) }
        gl.begin()
        gl.draw(kit.disc, { pos: [0.3, -0.5, 0.5], scale: R + 1, mode: 2, mul: [0.3, 0.36, 0.38], alpha: 0.42 })
        gl.draw(kit.disc, { pos: [0, 0, 0], stretch: [R, 1, R], mode: 5, tex: pool.tex, radius: 1 })

        var a = frames[step].army, b = frames[Math.min(frames.length - 1, step + 1)].army, enter = 1 - ease(age / (OPEN - 400)), total = [0, 0], start = [0, 0]
        a.forEach(function(p, i) { var s = show.fight.army[i].side; total[s] += mix(p.hp, b[i].hp, part); start[s] += show.fight.army[i].max })
        // Panic starts once and never flips back and forth.
        if (show.panic === undefined) [0, 1].forEach(function(s) { if (total[s] < start[s] * 0.35 && total[s] < total[1 - s]) show.panic = s })
        var close = null
        a.forEach(function(p, i) {
            var q = b[i], army = show.fight.army[i], x = show.cast[i], dir = army.side !== +show.flip ? -1 : 1, won = finished && p.hp > 0
            if (p.hp <= 0 && x.fall === undefined) return
            function act() {
                petriMascot.draw(env, army, { x: mix(p.x, q.x, part) - dir * enter * 3.2, y: mix(p.y, q.y, part), hp: mix(p.hp, q.hp, part) }, x, now, {
                    i: i, dir: dir, reduced: reduced, cheer: won, losing: !won && show.panic === army.side,
                    moving: enter > 0.02 || Math.hypot(q.x - p.x, q.y - p.y) > 0.02 && !finished
                })
            }
            if (x.last && x.fall !== undefined) close = act
            else act()
        })
        show.fx = show.fx.filter(function(f) { return now < f.t + f.life })
        show.fx.forEach(function(f) {
            var k = (now - f.t) / f.life
            if (k < 0) return
            if (f.plus) gl.draw(kit.plus, { pos: [mix(f.x, f.tx, k), 0.9 + Math.sin(k * Math.PI) * 1.3, mix(f.y, f.ty, k)], scale: f.size, roll: k * 6.28, mode: 4, mul: [0.07, 0.66, 0.32], lean: 0.35 })
            else if (f.shot) gl.draw(kit.ball, { pos: [mix(f.x, f.tx, k), 0.5 + Math.sin(k * Math.PI) * 0.7, mix(f.y, f.ty, k)], scale: f.size, mul: f.colour })
            else gl.draw(kit.ball, { pos: [f.x + f.vx * k, 0.3 + f.up * k * (1 - k) * 2, f.y + f.vy * k], scale: f.size * (1 - k), mul: f.colour })
        })
        gl.draw(kit.fieldGlass, { pos: [0, 0, 0], scale: R / 7.35, mode: 3, mul: [0.72, 0.82, 0.86], alpha: 0.8 })
        if (close) close()

        drawForces(ctx, canvas, rect, total, start, finished)
        ctx.globalAlpha = 1
        drawWords(ctx, gl.unit())
        show.leave = after
        if (after < CLOSE) return true
        show = null
        ended = now
        return false
    }

    window.petriArena = {
        init: init, begin: begin, draw: draw,
        busy: function() { return !!show },
        // The board holds its last frame and fades out until the fight starts.
        waiting: function(now) { return !!show && now < show.t },
        fade: function(now) { return !show ? 1 : now < show.t ? (show.t - now) / FADE : Math.min(1, (now - show.t) / FADE, (CLOSE - (show.leave || 0)) / FADE) },
        FADE: FADE,
        hurry: function() { if (show) show.speed = 4 }
    }
})()
