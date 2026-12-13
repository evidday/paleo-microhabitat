// Controls and words around the scene. Only dispatches actions and reads state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish
    var select = null, toastTimer = null, opened = false, touch = null, idle = false, idleTimer = null, goalShown = 0, learned = {}
    try { learned = JSON.parse(localStorage.getItem('petri-lessons-4') || '{}') } catch (e) {}

    function $(id) { return document.getElementById(id) }
    function game() { return store.state.petri }
    function me() { return petriRoom.viewer(game()) }
    function mine() { return !petriView.busy() && petriRoom.canAct(game()) }
    function send(type, payload) { petriRoom.dispatch(type, payload) }
    function learn(key) {
        if (learned[key]) return
        learned[key] = true
        keep()
    }
    function keep() { try { localStorage.setItem('petri-lessons-4', JSON.stringify(learned)) } catch (e) {} }
    // The only words on the table: they appear when the player asks about something, then leave.
    function note(text) {
        $('toast').textContent = text
        $('toast').hidden = false
        clearTimeout(toastTimer)
        toastTimer = setTimeout(function() { $('toast').hidden = true }, 2600)
    }

    function describe(u) {
        if (u.core) return 'Грибница ' + u.mass + '. Чья кончится, тот проиграл'
        return D.name(u.mask) + ' ' + u.mass + ': ' + D.bits(u.mask).map(function(b) { return C.abilities[b] }).join(', ')
    }

    // What the chosen mushroom can do on every place.
    function targets() {
        var g = game(), c = select && mine() && g.players[g.active].cells[select.cell]
        return c && g.players[g.active].sent < C.plants ? petriAdvice.verdicts(g, g.active, c) : []
    }

    // One short line and one gesture at a time. After the lessons the hand returns only if the player is stuck.
    function swipeCue(dir) {
        var s = { left: [7, 4], right: [4, 7], up: [13, 1], down: [1, 13] }[dir]
        return { from: { zone: 'dish', id: s[0] }, to: { zone: 'dish', id: s[1] } }
    }
    var LESSONS = { roll: 3, slide: 3, plant: 4, end: 2 }
    function lesson() {
        var g = game(), who = me()
        if (g.phase !== 'play') return { text: '' }
        if (!mine()) return { text: 'Ход соперника' }
        if (!learned.goal) return { text: 'Съешь ' + (who ? 'оранжевую' : 'синюю') + ' грибницу раньше, чем съедят твою', cue: { tap: true, from: { zone: 'field', id: g.bases[1 - who] }, to: { zone: 'field', id: g.bases[1 - who] } } }
        var step = petriAdvice.next(g, who)
        // The words always stay; the hand leaves after a few turns and returns when the player is stuck.
        if ((learned[step.kind] || 0) >= LESSONS[step.kind] && !idle) { step.cue = null; return step }
        if (step.kind === 'slide') step.cue = swipeCue(step.dir)
        if (step.kind === 'roll') step.cue = { tap: true, from: { zone: 'roll' }, to: { zone: 'roll' } }
        return step
    }
    function practise(kind) { if ((learned[kind] || 0) < LESSONS[kind]) { learned[kind] = (learned[kind] || 0); learned[kind]++; keep() } }

    // News that cannot be drawn is told once or twice in words.
    var news = { text: '', until: 0, seen: 0 }
    function readNews(g, who) {
        if (g.eventId < news.seen) news = { text: '', until: 0, seen: 0 }
        g.events.forEach(function(e) {
            if (e.id <= news.seen) return
            news.seen = e.id
            var text = ''
            function once(key, times, words) { if ((learned[key] || 0) < times) { learned[key] = (learned[key] || 0) + 1; keep(); text = words } }
            if (e.kind === 'pay' && e.owner === who) once('pay-' + e.what, 2, e.what === 'bite' ? 'Место удержано: твой гриб кусает грибницу' : 'Место удержано: ' + petriAdvice.prize(g.tiles[e.tile]))
            if (e.kind === 'death' && e.owner === who) once('lost', 2, 'Тебя выбили. Чем, видно под местом')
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
        return 'Раунд ' + g.round + '. ' + (can ? 'Твой ход' : 'Ход соперника') + '. Бусин: ' + p.beads + '. Грибницы: оранжевая ' + g.tiles[g.bases[0]].unit.mass + ', синяя ' + g.tiles[g.bases[1]].unit.mass + '.'
    }

    function carrying() { return !!(touch && touch.carry) }

    function render() {
        var g = game()
        if (!g.players) return
        var who = me(), p = g.players[who], can = mine(), price = R.price(g, who)
        if (select && (!can || !p.cells[select.cell])) select = null
        $('setup').hidden = true
        $('game').hidden = false
        petriView.sync(g, who)
        var step = lesson(), marks = targets(), fight = petriView.busy()
        petriView.open(can ? petriAdvice.open(g, who) : [])
        petriView.mark(select, marks, carrying() ? null : step.cue)
        $('say').textContent = fight ? '' : readNews(g, who) || step.text
        $('game').classList.toggle('fight', fight)
        if (!learned.goal && can && !goalShown) goalShown = setTimeout(function() { learn('goal'); render() }, 3600)

        $('roll').disabled = !can || p.beads < price
        $('roll-price').textContent = price
        $('roll').setAttribute('aria-label', 'Ролл, цена ' + price + ', бусин ' + p.beads)
        $('left').textContent = 'Бусин: ' + p.beads
        $('end').disabled = !can
        $('end').classList.toggle('ready', can && step.kind === 'end')
        $('end-text').textContent = !can ? 'Ход соперника' : p.sent ? 'Готово' : petriAdvice.open(g, who).length ? 'Пропустить' : 'Дальше'
        $('status').textContent = spoken(g, p, can)
        if (g.mode === 'room' && !petriRoom.connected()) note('Связь с другом прервалась, ход подождёт')
        if (!fight) over(g, who)
    }
    // The roll button stands under the dish, wherever the scene puts it.
    function place() {
        if (!game().players || !petriView.ready()) return
        var at = petriView.point('roll'), box = $('game').getBoundingClientRect()
        $('rolls').style.left = at.x - box.left + 'px'
        $('rolls').style.top = at.y - box.top + 'px'
    }

    function over(g, who) {
        var box = $('over')
        if (g.phase !== 'over') { if (box.open) box.close(); opened = false; return }
        if (opened) return
        opened = true
        if (g.mode === 'solo' && g.winner === who) { learned.won = true; keep() }
        var local = g.mode === 'hotseat', win = g.winner === who
        $('over-title').textContent = g.winner < 0 ? 'Ничья' : local ? (g.winner ? 'Победила холодная колония' : 'Победила тёплая колония') : win ? 'Чашка твоя' : 'Тебя съели'
        var lost = g.winner ? 'Оранжевая' : 'Синяя'
        $('over-text').textContent = g.winner < 0 ? 'Обе грибницы кончились одновременно.' : g.cause === 'time' ? 'Раунды вышли. ' + lost + ' грибница слабее.' : lost + ' грибница съедена.'
        setTimeout(function() { if (game().phase === 'over' && !box.open) box.showModal() }, 1100)
    }

    // ---------- input ----------
    function slide(dir) {
        var g = game()
        if (!g.players || !mine()) return
        select = null
        learn('goal')
        practise('slide')
        send('P_SLIDE', { dir: dir })
    }
    function roll() {
        var g = game()
        if (!g.players || !mine()) return
        var p = g.players[g.active]
        if (p.beads < R.price(g, g.active)) { note('Бусин не хватает. В начале хода придёт ещё'); return }
        if (R.leaving(p.cells).length) note('Места мало: самые мелкие уступили новым')
        select = null
        learn('goal')
        practise('roll')
        send('P_ROLL')
    }

    function tapDish(cell) {
        var g = game(), t = cell >= 0 && g.players[g.active].cells[cell]
        select = !t || select && select.cell === cell ? null : { zone: 'dish', cell: cell }
        if (select) note(g.players[g.active].sent >= C.plants ? 'За ход ставят один гриб. Теперь стрелка' : describe({ mask: t.c, mass: t.v }))
        render()
    }
    function tapField(id) {
        var g = game(), tile = g.tiles[id]
        if (targets().some(function(m) { return m.tile === id })) {
            var cell = select.cell
            select = null
            practise('plant')
            send('P_PLANT', { cell: cell, tile: id })
            return
        }
        var c = select && g.players[g.active].cells[select.cell], foe = tile.unit && tile.unit.owner !== g.active, sent = g.players[g.active].sent >= C.plants
        select = null
        if (tile.kind === 'mother') note(describe(tile.unit))
        else if (c && sent) note('За ход ставят один гриб. Теперь стрелка')
        else if (c && foe) note('Не пробьёт: такому цвету нужен ' + R.need(c.c, tile.unit))
        else if (foe) note('Выгонит ' + D.name(petriView.hunter(tile.unit.mask)) + ' ' + tile.unit.mass + ' или любой ' + tile.unit.mass * 2)
        else note({ beads: 'Удержи до своего хода: ' + R.beadText(tile.amount), bite: 'Удержи до своего хода: укус на ' + tile.amount, gift: 'Удержи до своего хода: гриб ' + tile.amount + ' в чашку' }[tile.kind])
        render()
    }

    function tap(x, y) {
        var g = game()
        if (!g.players || g.phase !== 'play') return
        var hit = petriView.pick(x, y)
        if (!hit) { select = null; render() }
        else if (!mine()) { if (hit.zone === 'field' && g.tiles[hit.tile].unit) note(describe(g.tiles[hit.tile].unit)) }
        else if (hit.zone === 'dish') tapDish(hit.cell)
        else tapField(hit.tile)
    }

    function sceneBox() { return $('scene').getBoundingClientRect() }
    function direction(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up') }

    // Letting go: on a lane it is a move, back in the dish it was just a push of the whole dish.
    function drop(t, x, y) {
        var hit = petriView.pick(x, y)
        if (hit && hit.zone === 'dish') { slide(direction(x - t.x, y - t.y)); return }
        if (hit && hit.zone === 'field') { tapField(hit.tile); return }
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
            var t = hit && g.players && mine() && hit.zone === 'dish' && hit.cell >= 0 && g.players[g.active].cells[hit.cell]
            if (t) item = { zone: 'dish', cell: hit.cell, mask: t.c, value: t.v }
            touch = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false, hit: hit, item: item }
            scene.setPointerCapture(e.pointerId)
        })
        scene.addEventListener('pointermove', function(e) {
            if (!touch || touch.id !== e.pointerId || touch.used || !touch.hit) return
            var dx = e.clientX - touch.x, dy = e.clientY - touch.y, far = Math.max(Math.abs(dx), Math.abs(dy))
            if (touch.carry) {
                touch.carry.x = e.clientX - sceneBox().left; touch.carry.y = e.clientY - sceneBox().top
                var over = petriView.pick(e.clientX, e.clientY), tile = over && over.zone === 'field' ? over.tile : -1
                if (tile !== touch.over) { touch.over = tile; render() }
                return
            }
            if (far < 26) return
            if (touch.item) {
                touch.carry = Object.assign({ x: e.clientX - sceneBox().left, y: e.clientY - sceneBox().top }, touch.item)
                select = { zone: 'dish', cell: touch.item.cell }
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
            else if (e.code === 'KeyR') { e.preventDefault(); roll() }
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
        mountDialogs()
        $('play').addEventListener('click', function() { start('solo') })
        $('end').addEventListener('click', function() { if (mine()) { select = null; practise('end'); send('P_END') } })
        $('roll').addEventListener('click', roll)
        $('music-toggle').addEventListener('click', nurseryMusic.toggle)
        nurseryMusic.notify()
        ;['left', 'up', 'down', 'right'].forEach(function(dir) { $('go-' + dir).addEventListener('click', function() { slide(dir) }) })
        bindScene()
        petriView.setCanAct(mine)
        petriView.onDone(function() { render() })
        petriView.onShape(place)
        store.subscribeTo('petri', function() { awake(); render() })
        store.subscribeTo('room', roomStatus)
        var code = new URLSearchParams(location.search).get('room')
        if (code) { $('friend').showModal(); petriRoom.join(code) }
    }

    window.petriUI = { mount: mount, beginner: function() { return !learned.won } }
})()
