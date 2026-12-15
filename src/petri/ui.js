// Controls and words around the scene. Only dispatches actions and reads state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, A = petriAdvice
    var shownTo = 0, chosen = [], draft = [], tool = -1, toastTimer = null, opened = false, touch = null, idle = false, idleTimer = null, goalShown = 0, learned = {}
    try { learned = JSON.parse(localStorage.getItem('petri-lessons-11') || '{}') } catch (e) {}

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
    function keep() { try { localStorage.setItem('petri-lessons-11', JSON.stringify(learned)) } catch (e) {} }
    // The only words on the table: they appear when the player asks about something, then leave.
    function note(text) {
        $('toast').textContent = text
        $('toast').hidden = false
        clearTimeout(toastTimer)
        toastTimer = setTimeout(function() { $('toast').hidden = true }, 2600)
    }

    // What a cell is, in one line.
    var GIVES = { broth: 'каждый раунд даёт гриб', store: 'раз в два раунда даёт реактив', star: 'каждый раунд даёт звезду' }
    function describe(t, who) {
        var g = game(), n = R.number(g, t), mine = t.owner === who
        if (t.kind === 'mother') return mine ? 'Твоя грибница. Отряды ходят рядом с твоей землёй' : 'Грибница соседа'
        var gives = GIVES[t.type] ? ' Клетка ' + GIVES[t.type] + '.' : ''
        if (t.unit) return (mine ? 'Твоя клетка, защита ' + n + '.' : 'Клетка соседа, защита ' + n + '.') + gives
        return (t.mold ? 'Плесень ' + n + '.' : 'Дикие грибы ' + n + '.') + ' Отряду нужно столько же или больше.' + gives
    }

    function hand() { var g = game(); return chosen.map(function(c) { return g.players[g.active].cells[c] }) }
    // What the chosen mushrooms can do on every cell in reach.
    function targets() { return chosen.length && mine() ? A.verdicts(game(), game().active, hand()) : [] }

    // One short line and one gesture at a time. After the lessons the hand returns only if the player is stuck.
    function swipeCue(dir) {
        var s = { left: [7, 4], right: [4, 7], up: [13, 1], down: [1, 13] }[dir]
        return { drag: true, path: [{ zone: 'dish', id: s[0] }, { zone: 'dish', id: s[1] }] }
    }
    var LESSONS = { slide: 3, order: 3, use: 2 }
    var BUSY = ['что-то сеет', 'протирает очки', 'хихикает над чашкой', 'пишет в журнал', 'подозрительно молчит', 'считает в уме']
    function lesson() {
        var g = game(), who = me()
        if (g.phase !== 'play') return { text: '' }
        if (!mine()) return { text: g.mode === 'room' || g.mode === 'hotseat' ? 'Ход соперника' : 'Доктор ' + C.doctors[g.active] + ' ' + BUSY[(g.round - 1) % BUSY.length] + '…' }
        if (draft.length && !chosen.length) { var last = draft[draft.length - 1]; return { text: last.mark !== undefined ? C.degrees[last.mark] + '° с этого шага: ' + A.HEAT[last.mark] : 'План: ' + draft.length + ' из ' + C.steps + '. Добавь шаг или отправь план' } }
        if (tool >= 0) return { text: 'Нажми на гриб: ' + A.HELP[g.players[who].items[tool]] }
        if (!learned.goal) return { text: 'Собери ' + C.goal + ' звёзд раньше соседа. Звёзды дают клетки в середине', cue: { path: [{ zone: 'field', id: 6 }] } }
        var step = A.next(g, who)
        // The words always stay; the hand leaves after a few turns and returns when the player is stuck.
        if ((learned[step.kind] || 0) >= LESSONS[step.kind] && !idle) { step.cue = null; step.calm = true; step.text = step.quiz || step.text; return step }
        if (chosen.length && step.cue && step.kind === 'order') step.cue.path = step.cue.path.filter(function(s) { return s.zone !== 'dish' || chosen.indexOf(s.id) < 0 })
        if (step.kind === 'slide') step.cue = swipeCue(step.dir)
        if (step.kind === 'use') step.cue = null
        return step
    }
    function practise(kind) { if ((learned[kind] || 0) < LESSONS[kind]) { learned[kind] = (learned[kind] || 0) + 1; keep() } }

    // News that cannot be drawn is told once or twice in words.
    var news = { text: '', until: 0, seen: 0 }
    function readNews(g, who) {
        if (g.eventId < news.seen) news = { text: '', until: 0, seen: 0 }
        g.events.forEach(function(e, i) {
            if (e.id <= news.seen) return
            news.seen = e.id
            var text = '', after = g.events[i + 1]
            function once(key, times, words) { if ((learned[key] || 0) < times) { learned[key] = (learned[key] || 0) + 1; keep(); text = words } }
            if (e.kind === 'reveal') once('reveal', 3, 'Планы открыты, шаги идут по очереди: ' + e.plans.map(function(list, p) { return (p === who ? 'ты ' : 'сосед ') + (list.map(stepName).join(', ') || 'дома') }).join('; '))
            if (e.kind === 'heat' && e.step >= 0) once('heat', 3, C.degrees[e.mark] + '°: ' + A.HEAT[e.mark])
            if (e.kind === 'harvest' && e.owner === who && (e.stars || e.items.length)) once('harvest', 3, 'Урожай: ' + [e.stars ? '+' + e.stars + ' ★' : '', e.born.length ? '+' + e.born.length + ' ' + R.plural(e.born.length, 'гриб', 'гриба', 'грибов') : '', e.items.map(function(n) { return A.NAMES[n] }).join(', ')].filter(Boolean).join(', '))
            if (e.kind === 'death' && e.owner === who) once('lost', 2, 'Отряд проиграл: у соседа сила больше')
            if (e.kind === 'mold') once('rot', 2, 'Плесень растёт к тому, у кого больше клеток')
            if (!text) return
            news.text = text
            news.until = performance.now() + 3800
            setTimeout(render, 3900)
        })
        if (performance.now() < news.until) return news.text
        return ''
    }
    function awake() {
        idle = false
        clearTimeout(idleTimer)
        idleTimer = setTimeout(function() { if (game().players && mine()) { idle = true; render() } }, 7000)
    }

    // The scene says everything with pictures; screen readers get the same facts in words.
    function spoken(g, who) {
        var p = g.players[who], my = g.active === who
        return 'Раунд ' + g.round + ' из ' + C.maxRounds + '. ' + (my ? 'Твой ход, сдвигов ' + p.moves : 'Ход соперника') + '. Звёзд: у тебя ' + p.stars + ', у соседа ' + g.players[1 - who].stars + ' из ' + C.goal + '.'
    }
    // The shelf of reagents and the formation buttons stand by my dish.
    function tools(g, who, can) {
        var p = g.players[who], shelf = $('shelf')
        shelf.textContent = ''
        p.items.forEach(function(n, i) {
            var b = document.createElement('button')
            b.type = 'button'
            b.textContent = A.NAMES[n]
            b.title = A.HELP[n]
            b.disabled = !can
            b.setAttribute('aria-pressed', tool === i)
            b.addEventListener('click', function() { use(i) })
            shelf.append(b)
        })
        if (p.tonic) { var t = document.createElement('span'); t.textContent = 'Стимулятор выпит'; shelf.append(t) }
        // The plan being written: tap a step to take it back.
        var list = $('steps')
        list.textContent = ''
        draft.forEach(function(s, k) {
            var b = document.createElement('button')
            b.type = 'button'
            b.textContent = (k + 1) + '. ' + stepName(s)
            b.title = 'Убрать шаг'
            b.disabled = !can
            b.addEventListener('click', function() { draft.splice(k, 1); render() })
            list.append(b)
        })
        Array.from($('marks').children).forEach(function(b, i) { b.disabled = !can || draft.length >= C.steps; b.setAttribute('aria-pressed', g.heat === i) })
        $('marks').hidden = !can
        $('skip').hidden = !can
        $('skip').textContent = draft.length ? 'Отправить план' : 'Отправить пустой план'
    }

    function carrying() { return !!(touch && touch.carry) }

    function render() {
        var g = game()
        if (!g.players) return
        var who = me(), p = g.players[who], can = mine()
        if (!can || chosen.some(function(c) { return !p.cells[c] })) chosen = []
        if (!can || draft.some(function(s) { return s.cells && s.cells.some(function(c) { return !p.cells[c] }) })) draft = []
        $('setup').hidden = true
        $('game').hidden = false
        petriView.sync(g, who)
        var step = lesson(), marks = targets(), fight = petriView.busy()
        petriView.open(can ? A.open(g, who) : [])
        petriView.mark(chosen, marks, carrying() ? null : step.cue)
        petriView.reserve(reserved())
        $('say').textContent = fight ? '' : readNews(g, who) || step.text
        $('game').classList.toggle('fight', fight)
        tools(g, who, can)
        if (!learned.goal && can && !goalShown) goalShown = setTimeout(function() { learn('goal'); render() }, 3600)
        $('status').textContent = spoken(g, who)
        if (g.mode === 'room' && !petriRoom.connected()) note('Связь с другом прервалась, ход подождёт')
        if (!fight) over(g, who)
        if (g.mode === 'hotseat' && g.phase === 'play' && g.active !== shownTo && !fight) { shownTo = g.active; $('pass-text').textContent = 'Передай телефон: ходит доктор ' + C.doctors[g.active] + '. Свой приказ не показывай'; if (g.round > 1 || g.active) $('pass').showModal() }
    }
    // The tools stand by my own dish, wherever the scene puts it.
    function place() {
        if (!game().players || !petriView.ready()) return
        var box = $('game').getBoundingClientRect(), at = petriView.point('own')
        $('lab').style.left = at.x - box.left + 'px'
        $('lab').style.top = at.y - box.top + 'px'
    }

    function over(g, who) {
        var box = $('over')
        if (g.phase !== 'over') { if (box.open) box.close(); opened = false; return }
        if (opened) return
        opened = true
        if (g.mode === 'solo' && g.winner === who) { learned.won = true; keep() }
        var local = g.mode === 'hotseat', win = g.winner === who
        var mold = g.winner === 2, p = g.players[who], names = local || g.mode === 'room' && who ? C.doctors : ['ты', C.doctors[1]]
        if (g.mode === 'room') names = who ? ['друг', 'ты'] : ['ты', 'друг']
        $('over-title').textContent = mold ? 'Победила плесень' : g.winner < 0 ? 'Ничья' : local ? 'Победил доктор ' + C.doctors[g.winner] : win ? 'Опыт удался!' : g.mode === 'room' ? 'Победил друг' : 'Победил доктор ' + C.doctors[1]
        $('over-text').textContent = (g.winner < 0 ? 'Звёзд и клеток поровну.' : g.cause === 'time' ? 'Раунды вышли. У победителя больше звёзд.' : C.goal + ' звёзд собраны.') + (local ? '' : ' Твой самый большой гриб: ' + p.best + '. Клеток взято: ' + p.taken + '.')
        $('journal').innerHTML = petriJournal.chart(g, names)
        setTimeout(function() { if (game().phase === 'over' && !box.open) box.showModal() }, 1100)
    }

    // ---------- input ----------
    function slide(dir) {
        var g = game()
        if (!g.players || !mine() || !g.players[g.active].moves) return
        chosen = []; tool = -1
        learn('goal')
        practise('slide')
        send('P_SLIDE', { dir: dir })
    }
    // Reagents: some work at once, some need a mushroom.
    function use(i) {
        var g = game(), p = g.players[g.active], n = p.items[i]
        if (!g.players || !mine()) return
        practise('use')
        if (n === 'pipette' || n === 'tonic') { tool = -1; send('P_USE', { item: i }); note(A.NAMES[n] + ': ' + A.HELP[n]); return }
        tool = tool === i ? -1 : i
        chosen = []
        render()
    }
    // What a step says in the plan list.
    var KINDS = { broth: 'бульон', store: 'склад', star: 'звезда' }
    function stepName(s) {
        if (s.mark !== undefined) return C.degrees[s.mark] + '°'
        var t = game().tiles[s.tile], where = t.mold ? 'плесень' : t.owner >= 0 && t.owner !== game().active ? 'сосед' : t.owner === game().active ? 'своя' : KINDS[t.type] || 'клетка'
        return (s.sum || R.total(s.items || [])) + ' → ' + where
    }
    function reserved() { return draft.reduce(function(all, s) { return all.concat(s.cells || []) }, []) }
    function order() {
        if (!mine()) return
        var steps = draft.map(function(s) { return s.mark !== undefined ? { mark: s.mark } : { cells: s.cells, tile: s.tile } })
        chosen = []; draft = []
        learn('goal'); practise('order')
        send('P_ORDER', { steps: steps })
    }
    function addMark(mark) {
        if (!mine() || draft.length >= C.steps) return
        draft.push({ mark: mark })
        render()
    }
    function tapDish(cell) {
        var g = game(), t = cell >= 0 && g.players[g.active].cells[cell], at = chosen.indexOf(cell)
        if (tool >= 0) { if (t) { send('P_USE', { item: tool, cell: cell }); tool = -1 } return }
        if (reserved().indexOf(cell) >= 0) { note('Этот гриб уже в плане. Нажми на шаг, чтобы убрать его'); return }
        if (!t) chosen = []
        else if (at >= 0) chosen.splice(at, 1)
        else if (chosen.length >= C.squad) note('В отряде не больше трёх')
        else chosen.push(cell)
        render()
    }
    function tapField(id) {
        var g = game(), tile = g.tiles[id], mark = targets().find(function(m) { return m.tile === id })
        if (mark && (mark.what || tile.unit || mark.hot)) {
            if (draft.length >= C.steps) { note('В плане уже ' + C.steps + ' шага'); return }
            draft.push({ cells: chosen.slice(), tile: id, sum: R.total(hand()) })
            chosen = []
            if (mark.hot) note('Хватит только в жару: поставь 40° раньше этого шага')
            render(); return
        }
        if (mark) note('Не хватает: ' + R.total(hand()) + ', нужно ' + R.number(g, tile))
        else if (chosen.length && tile.kind !== 'mother') note('Далеко. Отряд идёт только рядом с твоей землёй')
        else note(describe(tile, g.active))
        render()
    }

    function tap(x, y) {
        var g = game()
        if (!g.players || g.phase !== 'play') return
        var hit = petriView.pick(x, y)
        if (!hit) { chosen = []; render() }
        else if (!mine()) { if (hit.zone === 'field') note(describe(g.tiles[hit.tile], me())) }
        else if (hit.zone === 'dish') tapDish(hit.cell)
        else tapField(hit.tile)
    }

    function sceneBox() { return $('scene').getBoundingClientRect() }
    function direction(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up') }

    // Letting go: on a cell it is a throw, back in the dish it was just a push of the whole dish.
    function drop(t, x, y) {
        var hit = petriView.pick(x, y)
        if (hit && hit.zone === 'dish') { slide(direction(x - t.x, y - t.y)); return }
        if (hit && hit.zone === 'field') { tapField(hit.tile); return }
        chosen = []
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
            // Like in 2048, a push may start anywhere, even on a mushroom. Only a mushroom that is already picked can be carried.
            if (t && chosen.indexOf(hit.cell) >= 0) item = { cell: hit.cell }
            touch = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false, hit: hit, item: item }
            scene.setPointerCapture(e.pointerId)
        })
        scene.addEventListener('pointermove', function(e) {
            if (!touch || touch.id !== e.pointerId || touch.used) return
            var dx = e.clientX - touch.x, dy = e.clientY - touch.y, far = Math.max(Math.abs(dx), Math.abs(dy))
            if (touch.carry) {
                touch.carry.x = e.clientX - sceneBox().left; touch.carry.y = e.clientY - sceneBox().top
                var over = petriView.pick(e.clientX, e.clientY), tile = over && over.zone === 'field' ? over.tile : -1
                if (tile !== touch.over) { touch.over = tile; render() }
                return
            }
            if (far < (touch.item ? 12 : 22)) return
            if (touch.item) {
                // All the picked ones travel together.
                touch.carry = { x: e.clientX - sceneBox().left, y: e.clientY - sceneBox().top, cells: chosen.slice(), items: hand() }
                petriView.carry(touch.carry)
                render()
            } else { touch.used = true; slide(direction(dx, dy)) }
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
            else if (e.code === 'Escape') { chosen = []; tool = -1; render() }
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
        $('music-toggle').addEventListener('click', nurseryMusic.toggle)
        nurseryMusic.notify()
        C.degrees.forEach(function(d, i) {
            var b = document.createElement('button')
            b.type = 'button'
            b.textContent = d + '°'
            b.setAttribute('aria-label', 'Шаг плана: поставить общую чашку на ' + d + '°, ' + A.HEAT[i])
            b.addEventListener('click', function() { addMark(i) })
            $('marks').append(b)
        })
        $('skip').addEventListener('click', order)
        $('pass-ok').addEventListener('click', function() { $('pass').close(); render() })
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
