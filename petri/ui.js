// Controls and words around the scene. Only dispatches actions and reads state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish
    var select = null, toastTimer = null, opened = false, touch = null, idle = false, idleTimer = null, goalShown = 0, learned = {}
    try { learned = JSON.parse(localStorage.getItem('petri-lessons-2') || '{}') } catch (e) {}

    function $(id) { return document.getElementById(id) }
    function game() { return store.state.petri }
    function me() { return petriRoom.viewer(game()) }
    function mine() { return !petriView.busy() && petriRoom.canAct(game()) }
    function send(type, payload) { petriRoom.dispatch(type, payload) }
    function learn(key) {
        if (learned[key]) return
        learned[key] = true
        try { localStorage.setItem('petri-lessons-2', JSON.stringify(learned)) } catch (e) {}
    }
    // The only words on the table: they appear when the player asks about something, then leave.
    function note(text) {
        $('toast').textContent = text
        $('toast').hidden = false
        clearTimeout(toastTimer)
        toastTimer = setTimeout(function() { $('toast').hidden = true }, 2600)
    }

    function describe(u) {
        if (u.core) return 'Материнская грибница ' + u.mass + '. Съешь чужую, и партия выиграна'
        if (u.owner === 2) return 'Чёрная плесень ' + u.mass + '. Растёт каждый раунд и ест всех'
        var skills = D.bits(u.mask).map(function(b) { return C.abilities[b] }).join(', ')
        if (u.mask & C.HEAL) return D.name(u.mask) + ' ' + u.mass + ': в начале каждого твоего хода лечит раненых рядом на ' + R.healPower(u) + '. Рядом с раненым видно зелёное число'
        return D.name(u.mask) + ' ' + u.mass + (skills ? ': ' + skills : ': без способностей')
    }

    function targets() {
        var g = game()
        if (!select || !mine()) return []
        function note(a, from) {
            var m = { tile: a.to, kind: a.kind }, t = g.tiles[a.to]
            if (a.kind === 'attack') {
                // The honest totals: the bigger one wins.
                m.force = petriBattle.power(g, petriBattle.muster(g, from, t))
                var x = m.force[0].total, y = m.force[1].total
                m.text = x + (x > y ? ' > ' : x < y ? ' < ' : ' = ') + y
                m.good = x > y
            } else if (a.kind === 'join') m.text = '= ' + (t.unit.mass + from.unit.mass)
            else if (t.owner !== g.active && C.yields[t.kind]) m.text = R.gainText(t.kind, C.yields[t.kind])
            return m
        }
        if (select.zone === 'dish') {
            var c = g.players[g.active].cells[select.cell], hand = c && { id: -1, unit: { id: -1, owner: g.active, mask: c.c, mass: c.v } }
            return R.drops(g, g.active, c).map(function(a) { return note(a, hand) })
        }
        if (select.zone !== 'field') return []
        return R.actions(g, g.tiles[select.tile]).map(function(a) { return note(a, g.tiles[select.tile]) })
    }

    function canDoMore() {
        var g = game(), p = g.players[g.active]
        if (p.moves > 0) return true
        if (g.tiles.some(function(t) { return t.unit && t.unit.owner === g.active && R.actions(g, t).length })) return true
        return p.cells.some(function(t) { return R.drops(g, g.active, t).length })
    }

    // One short line and one gesture at a time. After the lessons the hand returns only if the player is stuck.
    function swipeCue() {
        var pair = petriView.pairs()[0]
        return pair ? { from: { zone: 'dish', id: pair[1] }, to: { zone: 'dish', id: pair[0] } } : { from: { zone: 'dish', id: 4 }, to: { zone: 'dish', id: 7 } }
    }
    function lesson() {
        var g = game(), who = me(), p = g.players[who]
        if (g.phase !== 'play' || !mine()) return { text: '' }
        function cell(test) { var i = p.cells.findIndex(function(c) { return c && test(c) }); return i < 0 ? null : { zone: 'dish', id: i } }
        if (!learned.goal) return { text: 'Съешь ' + (who ? 'оранжевую' : 'синюю') + ' грибницу', cue: { from: { zone: 'field', id: g.bases[who] }, to: { zone: 'field', id: g.bases[1 - who] } } }
        var thirsty = p.paint && cell(function(c) { return c.v >= C.minPaint && !c.c })
        if (!learned.paint && thirsty) return { text: 'Перетащи колбу на гриб: он получит умение', cue: { from: { zone: 'flask', id: 1 }, to: thirsty } }
        // One line always says what is worth doing; the hand shows it until the gesture is known or if the player is stuck.
        var step = petriAdvice.next(g, who), fresh = { fight: !learned.plant, plant: !learned.plant, act: !learned.act, slide: (learned.slides || 0) < 6 }[step.kind]
        if (step.kind === 'slide') step.cue = swipeCue()
        return { text: step.text, cue: fresh || idle ? step.cue : null, end: step.kind === 'end' }
    }

    // Why one side is stronger, in one line.
    function reason(m) {
        var a = m.force[0], b = m.force[1]
        var parts = ['гриб ' + a.own].concat(a.help ? 'Плевун ' + a.help : [], a.skill ? 'умение ' + a.skill : [], a.land ? 'гантели ' + a.land : [])
        return (m.good ? 'Победишь: ' : 'Проиграешь: ') + a.total + ' против ' + b.total + (parts.length > 1 ? '\n' + parts.join(' + ') : '')
    }
    // With a mushroom in hand the line is about the enemy under it, otherwise about the best fight around.
    function fightLine(list) {
        var fights = list.filter(function(m) { return m.force }), under = carrying() && touch.over
        var m = fights.find(function(x) { return x.tile === under }) || fights.sort(function(a, b) { return b.force[0].total - b.force[1].total - a.force[0].total + a.force[1].total })[0]
        return m ? reason(m) : ''
    }

    // After a capture or a new turn one line says what the land gave.
    var news = { text: '', until: 0, seen: 0 }
    function readNews(g, who) {
        if (g.eventId < news.seen) news = { text: '', until: 0, seen: 0 }
        g.events.forEach(function(e) {
            if (e.id <= news.seen) return
            news.seen = e.id
            var text = ''
            if (e.kind === 'income' && e.owner === who && (learned.income || 0) < 4) {
                var got = ['sugar', 'water', 'yeast'].filter(function(k) { return e[k] }).map(function(k) { return R.gainText(k, e[k]) }).join(', ')
                learned.income = (learned.income || 0) + 1
                if (got) text = 'Твоя земля дала ' + got
            }
            if (e.kind === 'grab' && e.owner === who && (learned['grab-' + e.what] || 0) < 2) {
                learned['grab-' + e.what] = (learned['grab-' + e.what] || 0) + 1
                text = R.gainText(e.what, e.amount) + (e.what === 'yeast' ? ' каждому твоему грибу, пока клетка твоя' : ' сейчас и каждый ход, пока клетка твоя')
            }
            if (!text) return
            news.text = text
            news.until = performance.now() + 3800
            setTimeout(render, 3900)
        })
        return performance.now() < news.until ? news.text : ''
    }
    function awake() {
        idle = false
        clearTimeout(idleTimer)
        idleTimer = setTimeout(function() { if (game().players && mine()) { idle = true; render() } }, 7000)
    }

    // The scene says everything with pictures; screen readers get the same facts in words.
    function spoken(g, p, can) {
        var counts = [0, 1, 2].map(function(i) { return R.count(g, i) })
        return 'Раунд ' + g.round + '. ' + (can ? 'Твой ход, сдвигов: ' + p.moves + ', краски: ' + p.paint : 'Ход соперника') +
            '. Клетки: тёплых ' + counts[0] + ', холодных ' + counts[1] + ', плесени ' + counts[2] + '. Заражение ' + Math.min(100, g.contamination) + '%.'
    }

    function carrying() { return !!(touch && touch.carry) }

    function render() {
        var g = game()
        if (!g.players) return
        var who = me(), p = g.players[who], can = mine()
        if (select && (!can || select.zone === 'dish' && !p.cells[select.cell] || select.zone === 'field' && !g.tiles[select.tile].unit || select.zone === 'flask' && !p.paint)) select = null
        $('setup').hidden = true
        $('game').hidden = false
        petriView.sync(g, who)
        var step = lesson()
        var marks = targets()
        petriView.signs(can && !select ? petriAdvice.signs(g, who) : [])
        petriView.mark(select, marks, carrying() ? null : step.cue)
        var words = (petriView.busy() ? '' : fightLine(marks) || readNews(g, who) || step.text).split('\n')
        $('say').firstElementChild.textContent = words[0]
        $('say').lastElementChild.textContent = words[1] || ''
        $('game').classList.toggle('fight', petriView.busy())
        if (!learned.goal && can && !goalShown) goalShown = setTimeout(function() { learn('goal'); render() }, 3600)

        C.classes.forEach(function(c) { $('flask-' + c).disabled = !can || !p.paint })
        var jammed = p.moves > 0 && p.cells.every(Boolean) && !['left', 'right', 'up', 'down'].some(function(d) { return D.slide(p.cells, d).changed })
        $('bin').hidden = !(can && jammed && select && select.zone === 'dish')
        $('end').disabled = !can
        $('end').classList.toggle('ready', can && (!canDoMore() || !!step.end))
        $('status').textContent = spoken(g, p, can)
        if (g.mode === 'room' && !petriRoom.connected()) note('Связь с другом прервалась, ход подождёт')
        if (!petriView.busy()) over(g, who)
    }

    function over(g, who) {
        var box = $('over')
        if (g.phase !== 'over') { if (box.open) box.close(); opened = false; return }
        if (opened) return
        opened = true
        var local = g.mode === 'hotseat', win = g.winner === who
        $('over-title').textContent = g.winner < 0 ? 'Ничья' : local ? (g.winner ? 'Победила холодная колония' : 'Победила тёплая колония') : win ? 'Чашка твоя' : 'Тебя съели'
        $('over-text').textContent = g.cause === 'time' ? 'Раунды вышли, посчитали захваченные клетки.'
            : (g.cause === 'mold' ? 'Чёрная плесень доела ' : 'Съедена ') + (g.cause === 'mold'
                ? (local ? (g.winner ? 'тёплую' : 'холодную') + ' грибницу.' : win ? 'грибницу соперника.' : 'твою грибницу.')
                : (local ? (g.winner ? 'тёплая' : 'холодная') + ' грибница.' : win ? 'грибница соперника.' : 'твоя грибница.'))
        setTimeout(function() { if (game().phase === 'over' && !box.open) box.showModal() }, 1100)
    }

    // ---------- input ----------
    function slide(dir) {
        var g = game()
        if (!g.players || !mine()) return
        if (!g.players[g.active].moves) { note('Сдвиги кончились. Захвати клетку с бусиной, будет больше'); return }
        select = null
        learn('goal')
        if ((learned.slides || 0) < 6) { learned.slides = (learned.slides || 0); learned.slides++ }
        send('P_SLIDE', { dir: dir })
    }

    function tapFlask(color) {
        var g = game()
        if (!g.players[g.active].paint) { note('Краска кончилась. Захвати клетку с колбой'); return }
        note(C.names[color] + ' ' + C.abilities[color])
        // A chosen mushroom drinks at once; otherwise the flask waits for a tap on a mushroom.
        if (select && select.zone === 'dish' && !R.paintReason(g, g.active, select.cell)) {
            learn('paint')
            if (g.players[g.active].cells[select.cell].c !== color) send('P_PAINT', { cell: select.cell, color: color })
            return
        }
        select = select && select.zone === 'flask' && select.color === color ? null : { zone: 'flask', color: color }
        render()
    }

    function tapDish(cell) {
        var g = game(), t = cell >= 0 && g.players[g.active].cells[cell]
        if (!t) { select = null; render(); return }
        if (select && select.zone === 'flask') {
            var why = R.paintReason(g, g.active, cell), color = select.color
            if (why) { note(why); return }
            learn('paint')
            select = { zone: 'dish', cell: cell }
            if (t.c === color) render()
            else send('P_PAINT', { cell: cell, color: color })
            return
        }
        select = select && select.zone === 'dish' && select.cell === cell ? null : { zone: 'dish', cell: cell }
        if (select && t.v < C.minPlant) note('Подрастёт до ' + C.minPlant + ', тогда его можно красить и тащить на поле')
        else if (select && t.c) note(describe({ mask: t.c, mass: t.v }))
        render()
    }

    function tapField(id) {
        var g = game(), tile = g.tiles[id], goal = targets().find(function(m) { return m.tile === id })
        if (goal) {
            var from = select
            select = null
            if (from.zone === 'dish') { learn('plant'); send('P_PLANT', { cell: from.cell, tile: id }) }
            else { learn('act'); send('P_ACT', { from: from.tile, to: id }) }
            return
        }
        if (tile.unit && tile.unit.owner === g.active) {
            select = select && select.tile === id ? null : { zone: 'field', tile: id }
            if (select) note(describe(tile.unit) + (tile.unit.acted && !tile.unit.core ? '. Пойдёт в следующем раунде' : ''))
        }
        else {
            select = null
            var kind = C.kinds[tile.kind]
            note(tile.unit ? describe(tile.unit) : kind.name + ': ' + (tile.owner === 2 ? 'заплесневело' : (C.yields[tile.kind] ? R.gainText(tile.kind, C.yields[tile.kind]) + (tile.kind === 'yeast' ? ' каждому грибу хозяина' : ' хозяину каждый ход') : kind.gain)))
        }
        render()
    }

    function tap(x, y) {
        var g = game()
        if (!g.players || g.phase !== 'play') return
        var hit = petriView.pick(x, y)
        if (!hit) { select = null; render() }
        else if (!mine()) { if (hit.zone === 'field' && g.tiles[hit.tile].unit) note(describe(g.tiles[hit.tile].unit)) }
        else if (hit.zone === 'flask') tapFlask(hit.color)
        else if (hit.zone === 'dish') tapDish(hit.cell)
        else tapField(hit.tile)
    }

    function sceneBox() { return $('scene').getBoundingClientRect() }
    function direction(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up') }

    // Letting go: on soil it is a move, back in the dish it was just a push of the whole dish.
    function drop(t, x, y) {
        var hit = petriView.pick(x, y), from = t.carry.zone
        if (from === 'dish' && hit && hit.zone === 'dish') { slide(direction(x - t.x, y - t.y)); return }
        if (from === 'flask' && hit && hit.zone === 'dish' && hit.cell >= 0) { tapDish(hit.cell); select = null; render(); return }
        if (hit && hit.zone === 'field' && targets().some(function(m) { return m.tile === hit.tile })) { tapField(hit.tile); return }
        select = null
        render()
    }

    function bindScene() {
        var scene = $('scene')
        scene.addEventListener('pointerdown', function(e) {
            if (e.button) return
            awake()
            if (petriView.busy()) { petriView.hurry(); return }
            var hit = petriView.pick(e.clientX, e.clientY), g = game(), item = null
            if (hit && g.players && mine()) {
                var t = hit.zone === 'dish' && hit.cell >= 0 && g.players[g.active].cells[hit.cell], u = hit.zone === 'field' && g.tiles[hit.tile].unit
                if (t && t.v >= C.minPlant) item = { zone: 'dish', cell: hit.cell, mask: t.c, value: t.v }
                if (u && u.owner === g.active && R.actions(g, g.tiles[hit.tile]).length) item = { zone: 'field', tile: hit.tile, mask: u.mask, value: u.mass }
                if (hit.zone === 'flask' && g.players[g.active].paint) item = { zone: 'flask', color: hit.color }
            }
            touch = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false, hit: hit, item: item }
            scene.setPointerCapture(e.pointerId)
        })
        scene.addEventListener('pointermove', function(e) {
            if (!touch || touch.id !== e.pointerId || touch.used || !touch.hit) return
            var dx = e.clientX - touch.x, dy = e.clientY - touch.y, far = Math.max(Math.abs(dx), Math.abs(dy))
            if (touch.carry) { touch.carry.x = e.clientX - sceneBox().left; touch.carry.y = e.clientY - sceneBox().top
                var over = petriView.pick(e.clientX, e.clientY), tile = over && over.zone === 'field' ? over.tile : -1
                if (tile !== touch.over) { touch.over = tile; render() }
                return
            }
            if (far < (touch.item && touch.item.zone !== 'dish' ? 10 : 26)) return
            if (touch.item) {
                touch.carry = Object.assign({ x: e.clientX - sceneBox().left, y: e.clientY - sceneBox().top }, touch.item)
                select = touch.item.zone === 'dish' ? { zone: 'dish', cell: touch.item.cell } : touch.item.zone === 'field' ? { zone: 'field', tile: touch.item.tile } : { zone: 'flask', color: touch.item.color }
                petriView.carry(touch.carry)
                render()
            } else if (touch.hit.zone === 'dish') { touch.used = true; slide(direction(dx, dy)) }
        })
        scene.addEventListener('pointerup', function(e) {
            if (!touch || touch.id !== e.pointerId) return
            var t = touch
            touch = null
            petriView.carry(null)
            if (t.used) return
            if (t.carry) drop(t, e.clientX, e.clientY)
            else tap(e.clientX, e.clientY)
        })
        scene.addEventListener('pointercancel', function() { touch = null; petriView.carry(null); if (game().players) render() })
        addEventListener('keydown', function(e) {
            if (document.querySelector('dialog[open]') || $('game').hidden || e.ctrlKey || e.metaKey || e.altKey) return
            var dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }[e.code]
            awake()
            if (petriView.busy()) { petriView.hurry(); return }
            if (dir) { e.preventDefault(); slide(dir) }
            else if (/^Digit[1-4]$/.test(e.code)) { var b = $('flask-' + C.classes[e.code.slice(5) - 1]); if (!b.disabled) b.click() }
            else if (e.code === 'Escape') { select = null; render() }
        })
    }

    function start(mode) {
        petriRoom.leave()
        store.dispatch('P_START', { mode: mode })
    }

    function roomStatus() {
        var info = petriRoom.info()
        $('room-text').textContent = info.message || ''
        $('room-link').hidden = info.status !== 'waiting'
        if (info.status === 'playing' && $('friend').open) $('friend').close()
    }

    function mountFlasks() {
        $('flasks').innerHTML = C.classes.map(function(c) { return '<button type="button" id="flask-' + c + '">Колба ' + C.names[c] + ': ' + C.abilities[c] + '</button>' }).join('')
        C.classes.forEach(function(c) { $('flask-' + c).addEventListener('click', function() { if (mine()) tapFlask(c) }) })
    }

    function mountDialogs() {
        ;['rules', 'friend'].forEach(function(id) {
            var box = $(id)
            box.querySelector('.close').addEventListener('click', function() { box.close() })
            // Light dismiss for browsers without the closedby attribute.
            if (!('closedBy' in HTMLDialogElement.prototype)) box.addEventListener('click', function(e) {
                if (e.target !== box) return
                var r = box.getBoundingClientRect()
                if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close()
            })
        })
        $('help').addEventListener('click', function() { $('rules').showModal() })
        $('with-friend').addEventListener('click', function() { $('friend').showModal() })
        $('one-screen').addEventListener('click', function() { $('friend').close(); start('hotseat') })
        $('by-link').addEventListener('click', function() { petriRoom.create() })
        $('copy-link').addEventListener('click', function() {
            var url = petriRoom.link()
            navigator.clipboard.writeText(url).then(function() { $('room-text').textContent = 'Ссылка скопирована. Отправь её другу и не закрывай игру.' }, function() { $('room-text').textContent = url })
        })
        $('again').addEventListener('click', function() {
            var mode = game().mode
            $('over').close()
            if (mode !== 'room') store.dispatch('P_START', { mode: mode })
            else if (petriRoom.role() === 0) petriRoom.start()
            else note('Новую партию начинает хозяин комнаты')
        })
    }

    function mount() {
        mountFlasks()
        mountDialogs()
        $('play').addEventListener('click', function() { start('solo') })
        $('end').addEventListener('click', function() { if (mine()) { select = null; learn('end'); send('P_END') } })
        $('bin').addEventListener('click', function() {
            if (!select || select.zone !== 'dish') return
            var cell = select.cell
            select = null
            send('P_BIN', { cell: cell })
        })
        $('music-toggle').addEventListener('click', nurseryMusic.toggle)
        nurseryMusic.notify()
        ;['left', 'up', 'down', 'right'].forEach(function(dir) { $('go-' + dir).addEventListener('click', function() { slide(dir) }) })
        bindScene()
        petriView.setCanAct(mine)
        petriView.onDone(function() { render() })
        store.subscribeTo('petri', function() { awake(); render() })
        store.subscribeTo('room', roomStatus)
        var code = new URLSearchParams(location.search).get('room')
        if (code) { $('friend').showModal(); petriRoom.join(code) }
    }

    window.petriUI = { mount: mount }
})()
