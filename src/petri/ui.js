// Gestures and the few words around the scene. Only dispatches actions and reads state.
// Swipe: push my dish. Tap a mushroom: it goes to battle. Slider: temperature.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish, STEP = 24, TURN = 32
    var touch = null, noteUntil = 0, noteText = '', opened = false, last = '', memory = { wins: 0, found: [], push: 0, send: 0, heat: 0, flock: 0 }
    try { Object.assign(memory, JSON.parse(localStorage.getItem('petri-lab') || '{}')) } catch (e) {}

    function $(id) { return document.getElementById(id) }
    function game() { return store.state.petri }
    function me() { return petriRoom.viewer(game()) }
    function mine() { return game().players && game().players[me()] }
    function playing() { return game().phase === 'play' && petriRoom.ready() }
    function keep() { try { localStorage.setItem('petri-lab', JSON.stringify(memory)) } catch (e) {} }
    function note(text, ms) { noteText = text; noteUntil = performance.now() + (ms || 2600) }

    // ---------- actions ----------
    function slide(dir) {
        if (!playing()) return
        var fuses = D.slide(mine().cells, dir).merges
        petriRoom.dispatch('P_SLIDE', { o: me(), dir: dir })
        if (!fuses.length) return
        memory.push++
        fuses.forEach(function(m) { discover(m.c) })
        keep()
    }
    function send(cell) {
        var m = playing() && mine().cells[cell]
        if (!m) return
        if (!memory.flock && m.v === C.flock && R.flock(mine().cells, cell).length > 1) { memory.flock = 1; note('Четвёрки бегут роем и бьют чаще!') }
        petriRoom.dispatch('P_SEND', { o: me(), cell: cell })
        memory.send++
        keep()
    }
    function sendBest(column) {
        var best = -1, cells = mine() ? mine().cells : []
        cells.forEach(function(m, i) { if (m && (column < 0 || i % C.dishSize === column) && (best < 0 || m.v > cells[best].v)) best = i })
        if (best >= 0) send(best)
    }
    // A new mix is an event: its name and habit are told once, right when it appears.
    function discover(mask) {
        if (memory.found.indexOf(mask) >= 0) return
        memory.found.push(mask)
        if (C.primaries.indexOf(mask) < 0) note('Новый вид! ' + C.kinds[mask].name + ': ' + C.kinds[mask].does, 3600)
        recipes()
    }

    // ---------- words ----------
    // One short line at a time. After the first match only news and warnings are left.
    function lesson() {
        var p = mine(), pair = null, big = -1
        if (memory.push < 3) {
            D.DIRS.some(function(dir) { var s = D.slide(p.cells, dir); if (s.merges.length) pair = dir; return pair })
            return { text: 'Смахни: одинаковые срастутся', cue: { path: { left: [6, 5], right: [5, 6], up: [9, 5], down: [5, 9] }[pair || 'left'] } }
        }
        p.cells.forEach(function(m, i) { if (m && (big < 0 || m.v > p.cells[big].v)) big = i })
        if (memory.send < 3) return { text: 'Нажми на гриб: он пойдёт в бой', cue: big >= 0 ? { path: [big] } : null }
        if (memory.heat < 1) return { text: 'Холод: синие, жара: красные', heat: true }
        if (p.cells.every(Boolean) && !D.DIRS.some(function(dir) { return D.slide(p.cells, dir).merges.length })) return { text: 'Чашка полна: выпускай грибы!' }
        return { text: '' }
    }
    function frame() {
        var g = game()
        if (!g.players) return
        var now = performance.now(), l = playing() ? lesson() : { text: g.phase === 'play' ? 'Друг отошёл, партия на паузе' : '' }, text = now < noteUntil ? noteText : l.text, left = Math.max(0, Math.ceil(C.length - g.time))
        petriView.cue(now < noteUntil || touch ? null : l.cue || null)
        if (text !== last) { last = text; $('say').textContent = text; $('say').hidden = !text }
        var clock = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
        if ($('clock').textContent !== clock) $('clock').textContent = clock
        $('clock').classList.toggle('rush', R.rushing(g))
        $('heat').classList.toggle('ready', !!l.heat && now >= noteUntil)
        if (g.phase === 'over') over(g)
        else if (opened) { opened = false; if ($('over').open) $('over').close() }
    }
    // Words, the clock and the thermostat stand where the scene puts their dishes.
    function place() {
        var box = $('game').getBoundingClientRect()
        ;[['heat', 'heat'], ['say', 'hint'], ['clock', 'clock']].forEach(function(x) {
            var at = petriView.point(x[1])
            $(x[0]).style.left = at.x - box.left + 'px'
            $(x[0]).style.top = at.y - box.top + 'px'
        })
        $('heat').style.width = Math.min(box.width - 24, Math.max(330, petriView.unit() * 7.2)) + 'px'
    }

    // The paint sheet: who is who, who beats whom and what mixes into what. Unknown mixes stay a riddle.
    function recipes() {
        var list = $('recipes')
        list.textContent = ''
        ;[2, 4, 1].forEach(function(c) { line([c], C.kinds[c].name + ': ' + C.kinds[c].does, C.kinds[c].beats) })
        ;[[2, 4], [1, 4], [1, 2], [1, 2, 4]].forEach(function(from) {
            var made = from.reduce(function(m, c) { return m | c }, 0), known = memory.found.indexOf(made) >= 0
            line(from.concat(known ? made : 0), known ? C.kinds[made].name + ': ' + C.kinds[made].does : 'ещё не открыт')
        })
        // The last blot of a mix is its result.
        function line(blots, text, beats) {
            var li = document.createElement('li'), row = document.createElement('span'), words = document.createElement('span')
            row.className = 'mix'
            blots.forEach(function(c, n) {
                if (n) { var sign = document.createElement('b'); sign.textContent = n === blots.length - 1 ? '=' : '+'; row.append(sign) }
                row.append(blot(c))
            })
            words.append(text)
            if (beats) words.append(', бьёт ', blot(beats))
            li.append(row, words)
            list.append(li)
        }
        function blot(c) {
            var i = document.createElement('i')
            i.className = c === 7 ? 'all' : c ? '' : 'riddle'
            if (c && c !== 7) i.style.background = C.kinds[c].tint
            if (!c) i.textContent = '?'
            return i
        }
    }

    function over(g) {
        if (opened) return
        opened = true
        var who = me(), win = g.winner === who, p = g.players[who], names = ['ты', g.mode === 'room' ? 'друг' : C.doctors[1]], up = ''
        if (g.mode === 'solo' && win) { memory.wins++; up = memory.wins < C.levels.length ? ' Доктор ' + C.doctors[1] + ' обиделся и станет играть быстрее.' : ' Доктор ' + C.doctors[1] + ' уже играет на полную.' }
        keep()
        $('over-title').textContent = g.winner < 0 ? 'Ничья' : win ? 'Опыт удался!' : g.mode === 'room' ? 'Победил друг' : 'Победил доктор ' + C.doctors[1]
        $('over-text').textContent = (g.cause === 'mother' ? 'Грибница не устояла.' : 'Время вышло, решили соты: ' + R.land(g, who) + ' против ' + R.land(g, 1 - who) + '.') + ' Твой самый большой гриб: ' + p.best + ', смесей: ' + p.mixes + ', побеждено: ' + p.wins + '.' + up
        $('journal').innerHTML = petriJournal.chart(who ? g.log.map(function(r) { return [r[1], r[0]] }) : g.log, names)
        setTimeout(function() { if (game().phase === 'over' && !$('over').open) $('over').showModal() }, 1500)
    }

    // ---------- input ----------
    function direction(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up' }
    function bindScene() {
        var scene = $('scene')
        scene.addEventListener('pointerdown', function(e) {
            if (e.button || !game().players) return
            touch = { x: e.clientX, y: e.clientY, id: e.pointerId, dir: '', cell: petriView.pick(e.clientX, e.clientY) }
            scene.setPointerCapture(e.pointerId)
        })
        // One finger may draw a whole chain of pushes: every turn of the line is a new one.
        scene.addEventListener('pointermove', function(e) {
            if (!touch || touch.id !== e.pointerId) return
            var dx = e.clientX - touch.x, dy = e.clientY - touch.y, far = Math.max(Math.abs(dx), Math.abs(dy))
            if (far < (touch.dir ? TURN : STEP)) return
            var dir = direction(dx, dy)
            touch.x = e.clientX; touch.y = e.clientY
            if (dir === touch.dir) return
            touch.dir = dir
            slide(dir)
        })
        scene.addEventListener('pointerup', function(e) {
            if (!touch || touch.id !== e.pointerId) return
            var t = touch
            touch = null
            if (!t.dir && t.cell !== null && t.cell >= 0) send(t.cell)
        })
        scene.addEventListener('pointercancel', function() { touch = null })
        addEventListener('keydown', function(e) {
            if (document.querySelector('dialog[open]') || $('game').hidden || e.ctrlKey || e.metaKey || e.altKey || e.target === $('degrees')) return
            var dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }[e.code], column = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code)
            if (dir) { e.preventDefault(); slide(dir) } else if (column >= 0) sendBest(column)
        })
        $('degrees').addEventListener('input', function() {
            if (!playing()) return
            petriRoom.dispatch('P_HEAT', { o: me(), heat: Number(this.value) / 100 })
            if (memory.heat < 1) { memory.heat = 1; keep() }
        })
    }

    function begin() {
        $('setup').hidden = true
        $('game').hidden = false
        $('degrees').value = Math.round((mine() ? mine().heat : 0.5) * 100)
        noteUntil = 0
    }
    function start() {
        petriRoom.leave()
        store.dispatch('P_START', { mode: 'solo', level: Math.min(C.levels.length - 1, memory.wins) })
    }
    function roomStatus() {
        var info = petriRoom.info()
        $('room-text').textContent = info.message || ''
        $('room-link').hidden = info.status !== 'waiting'
        if (info.status === 'playing' && $('friend').open) $('friend').close()
        if (info.status === 'disconnected' && game().mode === 'room') note('Связь с другом прервалась, партия на паузе', 6000)
    }

    function mount() {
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
        $('help').addEventListener('click', function() { recipes(); $('rules').showModal() })
        $('play').addEventListener('click', start)
        $('with-friend').addEventListener('click', function() { $('friend').showModal(); petriRoom.create() })
        $('friend').addEventListener('close', function() { if (petriRoom.info().status === 'waiting') petriRoom.leave() })
        $('copy-link').addEventListener('click', function() {
            var url = petriRoom.link()
            navigator.clipboard.writeText(url).then(function() { $('room-text').textContent = 'Ссылка скопирована. Отправь её другу и не закрывай игру.' }, function() { $('room-text').textContent = url })
        })
        $('again').addEventListener('click', function() {
            $('over').close()
            if (game().mode !== 'room') start()
            else if (petriRoom.role() === 0) petriRoom.start()
            else note('Новую партию начинает хозяин комнаты')
        })
        $('music-toggle').addEventListener('click', nurseryMusic.toggle)
        nurseryMusic.notify()
        D.DIRS.forEach(function(dir) { $('go-' + dir).addEventListener('click', function() { slide(dir) }) })
        $('go-send').addEventListener('click', function() { sendBest(-1) })
        bindScene()
        recipes()
        petriView.onShape(place)
        var shown = null
        store.subscribeTo('petri', function(s) { if (s.petri.players && (shown === null || s.petri.time < shown)) begin(); if (s.petri.players) shown = s.petri.time })
        store.subscribeTo('room', roomStatus)
        var code = new URLSearchParams(location.search).get('room')
        if (code) { $('friend').showModal(); petriRoom.join(code) }
    }

    window.petriUI = { mount: mount, frame: frame, paused: function() { return $('rules').open } }
})()
