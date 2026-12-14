// Controls and words around the scene. Only dispatches actions and reads state.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish
    var chosen = [], toastTimer = null, opened = false, touch = null, idle = false, idleTimer = null, goalShown = 0, learned = {}
    try { learned = JSON.parse(localStorage.getItem('petri-lessons-5') || '{}') } catch (e) {}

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
    function keep() { try { localStorage.setItem('petri-lessons-5', JSON.stringify(learned)) } catch (e) {} }
    // The only words on the table: they appear when the player asks about something, then leave.
    function note(text) {
        $('toast').textContent = text
        $('toast').hidden = false
        clearTimeout(toastTimer)
        toastTimer = setTimeout(function() { $('toast').hidden = true }, 2600)
    }

    // What a cell is, in one line.
    function describe(t, who) {
        var g = game(), n = R.number(t)
        if (t.kind === 'mother') return t.owner === who ? 'Твоя грибница. Вырасти её до ' + C.goal : 'Чужая грибница. Её не тронешь, только обгонишь'
        if (t.unit) return t.unit.owner === who ? 'Твоя колония. Устоит до твоего хода и всё впитает' : 'Чтобы выгнать, собери больше ' + n + '. Останется разница'
        if (t.mold) return 'Плесень ' + n + '. Собери ' + n + ' или больше и раствори её: грибнице +' + C.cleanGrow
        if (t.food) return (t.food.kind === 'rolls' ? 'Споры дают роллы. ' : 'Питательные вещества. ') + 'Собери ' + n + ', ровная сумма даёт ×' + C.exact
        if (t.owner === who) return 'Твоя земля. Каждые ' + C.landPerRoll + ' клетки дают ещё ролл за ход'
        return t.owner >= 0 ? 'Чужая земля' : 'Пусто. Сюда может капнуть питание'
    }

    function hand() { var g = game(); return chosen.map(function(c) { return g.players[g.active].cells[c] }) }
    function spent() { var g = game(); return g.players[g.active].sent >= C.throws }
    // What the chosen mushrooms can do on every cell in reach.
    function targets() { return chosen.length && mine() && !spent() ? petriAdvice.verdicts(game(), game().active, hand()) : [] }

    // One short line and one gesture at a time. After the lessons the hand returns only if the player is stuck.
    function swipeCue(dir) {
        var s = { left: [7, 4], right: [4, 7], up: [13, 1], down: [1, 13] }[dir]
        return { drag: true, path: [{ zone: 'dish', id: s[0] }, { zone: 'dish', id: s[1] }] }
    }
    var LESSONS = { roll: 3, slide: 3, plant: 3, end: 2, heat: 2 }
    var BUSY = ['что-то сеет', 'протирает очки', 'хихикает над чашкой', 'пишет в журнал', 'подозрительно молчит', 'считает в уме']
    function lesson() {
        var g = game(), who = me()
        if (g.phase !== 'play') return { text: '' }
        if (!mine()) return { text: g.mode === 'room' ? 'Ход соперника' : 'Доктор ' + C.doctors[1 - who] + ' ' + BUSY[(g.round - 1) % BUSY.length] + '…' }
        if (!learned.goal) return { text: 'Вырасти свою грибницу до ' + C.goal + ' раньше соседа', cue: { path: [{ zone: 'field', id: g.bases[who] }] } }
        var step = petriAdvice.next(g, who)
        // The words always stay; the hand leaves after a few turns and returns when the player is stuck.
        if ((learned[step.kind] || 0) >= LESSONS[step.kind] && !idle) { step.cue = null; step.calm = true; step.text = step.quiz || step.text; return step }
        if (chosen.length && step.kind === 'plant') step.cue.path = step.cue.path.filter(function(s) { return s.zone !== 'dish' || chosen.indexOf(s.id) < 0 })
        if (step.kind === 'slide') step.cue = swipeCue(step.dir)
        // Buttons lie over the scene, so they pulse themselves instead of the drawn hand.
        if (step.kind === 'roll') step.cue = null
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
            if (e.kind === 'pay' && e.owner === who) {
                if (e.exact) once('exact', 1, 'Ровно! Порция ×' + C.exact)
                else if (e.spare) once('spare', 2, 'Впитали, но ' + e.spare + ' лишних. Ровно дало бы ×' + C.exact)
                if (e.salad) once('salad', 1, 'Три разных цвета вместе: ещё ролл')
            }
            if (e.kind === 'plant' && e.owner === who && (e.what === 'put' || e.what === 'add')) once('wait', 2, 'Колония сидит. Устоит до твоего хода и всё впитает')
            if (e.kind === 'death' && e.owner === who) once('lost', 2, 'Колонию выгнали: чужая сумма больше')
            if (e.kind === 'mold') once('rot', 2, 'Питание протухло. Плесень на ' + C.moldLimit + ' клетках победит обоих')
            if (!text) return
            news.text = text
            news.until = performance.now() + 3800
            setTimeout(render, 3900)
        })
        if (performance.now() < news.until) return news.text
        var m = R.moldy(g)
        return mine() && m >= C.moldLimit - 2 && !spent() ? 'Плесени ' + m + ' из ' + C.moldLimit + '! Ещё чуть-чуть, и она победит' : ''
    }
    function awake() {
        idle = false
        clearTimeout(idleTimer)
        idleTimer = setTimeout(function() { if (game().players && mine()) { idle = true; render() } }, 7000)
    }

    // The scene says everything with pictures; screen readers get the same facts in words.
    function spoken(g, p, can) {
        return 'Раунд ' + g.round + '. ' + (can ? 'Твой ход' : 'Ход соперника') + '. Роллов: ' + p.rolls + ', действий: ' + (C.throws - p.sent) + '. Температура ' + C.degrees[g.heat] + '. Плесени ' + R.moldy(g) + ' из ' + C.moldLimit + '. Грибницы: оранжевая ' + g.tiles[g.bases[0]].unit.mass + ', синяя ' + g.tiles[g.bases[1]].unit.mass + '.'
    }

    function carrying() { return !!(touch && touch.carry) }

    function render() {
        var g = game()
        if (!g.players) return
        var who = me(), p = g.players[who], can = mine(), left = C.throws - p.sent
        if (!can || chosen.some(function(c) { return !p.cells[c] })) chosen = []
        $('setup').hidden = true
        $('game').hidden = false
        petriView.sync(g, who)
        var step = lesson(), marks = targets(), fight = petriView.busy()
        petriView.open(can ? petriAdvice.open(g, who) : [])
        petriView.mark(chosen, marks, carrying() ? null : step.cue)
        $('say').textContent = fight ? '' : readNews(g, who) || step.text
        $('game').classList.toggle('fight', fight)
        $('degrees').textContent = C.degrees[g.heat] + '°'
        $('climate').dataset.mark = g.heat
        $('cooler').disabled = !can || !left || g.heat < 1
        $('warmer').disabled = !can || !left || g.heat > 1
        C.strains.forEach(function(c, i) {
            var b = $('own-heat').children[i]
            b.disabled = !can
            b.setAttribute('aria-pressed', p.heat === i)
            b.firstChild.style.background = C.palette[who][c]
        })
        if (!learned.goal && can && !goalShown) goalShown = setTimeout(function() { learn('goal'); render() }, 3600)

        $('roll').disabled = !can || !p.rolls
        $('roll-price').textContent = p.rolls
        $('roll').setAttribute('aria-label', 'Ролл, осталось ' + p.rolls)
        $('roll').classList.toggle('ready', can && step.kind === 'roll' && !step.calm)
        $('climate').classList.toggle('ready', can && step.kind === 'heat' && !step.calm)
        $('end').disabled = !can
        $('end').classList.toggle('ready', can && step.kind === 'end')
        $('end-text').textContent = can ? 'Готово' : 'Ждём'
        $('end-more').textContent = !can ? '' : left ? 'ещё ' + left + ' ' + R.plural(left, 'действие', 'действия', 'действий') : 'ход сделан'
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
        at = petriView.point('heat')
        $('climate').style.left = at.x - box.left + 'px'
        $('climate').style.top = at.y - box.top + 'px'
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
        $('over-text').textContent = (mold ? 'Она заняла ' + C.moldLimit + ' клеток. Наука не пострадала, пострадали учёные.' : g.winner < 0 ? 'Обе грибницы одинаковые.' : g.cause === 'time' ? 'Раунды вышли, победила грибница побольше.' : 'Грибница доросла до ' + C.goal + '.') + (local ? '' : ' Ровных сумм: ' + p.exact + ' из ' + p.eaten + '.')
        $('journal').innerHTML = petriJournal.chart(g, names)
        setTimeout(function() { if (game().phase === 'over' && !box.open) box.showModal() }, 1100)
    }

    // ---------- input ----------
    function slide(dir) {
        var g = game()
        if (!g.players || !mine()) return
        chosen = []
        learn('goal')
        practise('slide')
        send('P_SLIDE', { dir: dir })
    }
    function roll() {
        var g = game()
        if (!g.players || !mine()) return
        var p = g.players[g.active]
        if (!p.rolls) { note('Роллы кончились. Новые придут в начале хода'); return }
        if (R.leaving(p.cells).length) note('Места мало: самые мелкие уступили новым')
        chosen = []
        learn('goal')
        practise('roll')
        send('P_ROLL')
    }

    function heat(by) {
        if (!game().players || !mine() || spent()) return
        chosen = []
        practise('heat')
        note(by + game().heat === 0 ? 'Холод: плесень спит, капель меньше. На один круг' : by + game().heat === 2 ? 'Жара: капель больше, плесень вдвое быстрее. На один круг' : 'Комнатная температура')
        send('P_HEAT', { by: by })
    }
    function end() { if (game().players && mine()) { chosen = []; practise('end'); send('P_END') } }

    function tapDish(cell) {
        var g = game(), t = cell >= 0 && g.players[g.active].cells[cell], at = chosen.indexOf(cell)
        if (!t) chosen = []
        else if (at >= 0) chosen.splice(at, 1)
        else if (spent()) note('За ход два действия. Жми «Готово»')
        else if (chosen.length >= C.squad) note('На клетку влезают только трое')
        else chosen.push(cell)
        render()
    }
    function tapField(id) {
        var g = game(), tile = g.tiles[id], mark = targets().find(function(m) { return m.tile === id })
        if (mark && mark.what) {
            var cells = chosen
            chosen = []
            learn('goal')
            practise('plant')
            send('P_PLANT', { cells: cells, tile: id })
            return
        }
        if (mark) note(mark.text === 'тут уже трое' ? 'На клетку влезают только трое' : 'Не хватает: ' + R.total(hand()) + ' из ' + (tile.unit && tile.unit.owner !== g.active ? 'больше чем ' : '') + R.number(tile))
        else if (chosen.length && R.number(tile) && tile.kind !== 'mother') note(spent() ? 'За ход два действия. Жми «Готово»' : 'Далеко. Колонию сажают рядом со своей землёй')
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
            if (t) item = { cell: hit.cell }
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
                // Whatever was chosen before travels together with the mushroom under the finger.
                if (chosen.indexOf(touch.item.cell) < 0) chosen = chosen.length < C.squad && !spent() ? chosen.concat(touch.item.cell) : [touch.item.cell]
                touch.carry = { x: e.clientX - sceneBox().left, y: e.clientY - sceneBox().top, cells: chosen.slice(), items: hand() }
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
            else if (e.code === 'KeyE') { e.preventDefault(); end() }
            else if (e.code === 'Escape') { chosen = []; render() }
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
        $('end').addEventListener('click', end)
        $('roll').addEventListener('click', roll)
        $('music-toggle').addEventListener('click', nurseryMusic.toggle)
        nurseryMusic.notify()
        $('cooler').addEventListener('click', function() { heat(-1) })
        $('warmer').addEventListener('click', function() { heat(1) })
        C.strains.forEach(function(c, i) {
            var b = document.createElement('button')
            b.type = 'button'
            b.append(document.createElement('i'), C.degrees[i] + '°')
            b.setAttribute('aria-label', C.degrees[i] + ' градусов: чаще растёт ' + C.names[c])
            b.addEventListener('click', function() { if (!mine()) return; send('P_WARM', { mark: i }); note(C.degrees[i] + '°: чаще растёт ' + C.names[c] + ', ' + C.latin[c]) })
            $('own-heat').append(b)
        })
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
