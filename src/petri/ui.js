// Gestures and the few words around the scene. Only dispatches actions and reads state.
// Every step has one screen, one line on top that says what to do now, and at most one main button.
;(function() {
    'use strict'
    var C = petriConfig, D = petriDish, R = petriRules, SLOP = 9, HOLD = 420, REACH = 3.4
    var drawn = null, hand = null, chosen = { cell: -1, until: 0 }, noteUntil = 0, noteText = '', opened = false, last = '', head = '', shown = '', count = ''
    // What the player has already done; lessons disappear one by one.
    var memory = { wins: 0, buy: 0, fuse: 0, aim: 0, fight: 0, mold: 0 }
    try { Object.assign(memory, JSON.parse(localStorage.getItem('petri-lab-37') || '{}')) } catch (e) {}

    function $(id) { return document.getElementById(id) }
    function game() { return store.state.petri }
    function me() { return petriRoom.viewer(game()) }
    function mine() { return game().players && game().players[me()] }
    function playing() { return game().phase === 'play' && petriRoom.ready() }
    // The step the player is at: gift, pick, dish, ready, aim, wait, fight or mold.
    function step() { var g = game(); return g.stage === 'grow' ? mine().step : g.stage === 'aim' ? R.aims(g, me()) ? 'aim' : 'wait' : g.stage }
    // Whether this step waits for my hands and its screen stands still.
    function on(name) { return playing() && petriView.still() && step() === name }
    function keep() { try { localStorage.setItem('petri-lab-37', JSON.stringify(memory)) } catch (e) {} }
    function did(what) { memory[what]++; keep() }
    function note(text, ms) { noteText = text; noteUntil = performance.now() + (ms || 2600) }
    function act(type, more) { petriRoom.dispatch(type, Object.assign({ o: me() }, more)) }
    // 1 капля, 2 капли, 5 капель.
    function many(n, one, few, lots) { var d = n % 10, h = n % 100; return n + ' ' + (d === 1 && h !== 11 ? one : d > 1 && d < 5 && (h < 12 || h > 14) ? few : lots) }
    function drops(n) { return many(n, 'капля', 'капли', 'капель') }
    function pair() { return mine().cells.findIndex(function(m, i, all) { return m && D.twin(all, i) >= 0 }) }

    // ---------- the shop ----------
    function take(i) {
        var p = mine(), one, no
        if (on('gift') && p.gifts[i]) { var k = C.strains[p.gifts[i]]; act('P_GIFT', { i: i }); note(k.name + ': ' + k.does, 2400); return }
        if (!on('pick') || !(one = p.shelf[i])) return
        no = R.no(p, one)
        if (no) { petriView.refuse(i, no === 'drops'); note(no === 'drops' ? 'Не хватает: ' + drops(one.v - p.drops) : 'Чашка полна', 2000); return }
        noteUntil = 0
        act('P_BUY', { i: i })
        did('buy')
    }
    function shake() {
        if (!on('pick')) return
        if (mine().drops < C.shake) { petriView.refuse(-1, true); note('Капли кончились', 2000); return }
        noteUntil = 0
        act('P_SHAKE')
    }
    // The main button leads to the next step.
    function next() {
        if (on('pick')) act('P_DISH')
        else if (on('dish')) { petriView.drop(); hand = null; choose(-1); act('P_READY') }
        noteUntil = 0
    }

    // ---------- my dish ----------
    function fuse(cell) { choose(-1); noteUntil = 0; act('P_FUSE', { b: cell }); did('fuse') }
    function sell(cell) { var m = mine().cells[cell]; choose(-1); if (m && on('dish')) { note('Вернулось: ' + drops(m.v), 1500); act('P_SELL', { a: cell }) } }
    // A mushroom without a twin tells who it is, and a button beside it takes it back.
    function choose(cell) {
        var m = cell >= 0 && mine().cells[cell], k = m && C.kinds[m.c]
        if (!m) { if (chosen.cell >= 0) noteUntil = 0; chosen.cell = -1; petriView.choose(-1); $('sell').hidden = true; return }
        chosen = { cell: cell, until: performance.now() + 7000 }
        petriView.choose(cell)
        note(k.name + (R.star(m) ? ' ' + k.does : ' с числа ' + k.star + ' ' + k.does), 7000)
        $('sell').firstChild.textContent = 'вернуть ' + m.v + ' '
        $('sell').hidden = false
        place()
    }
    function tap(cell) {
        var p = mine()
        if (p.rot[cell]) { choose(-1); note('Плесень уйдёт сама, пока грибов не больше ' + C.cozy, 2600) }
        else if (p.cells[cell] && D.twin(p.cells, cell) >= 0) fuse(cell)
        else choose(cell === chosen.cell ? -1 : cell)
    }
    // The hand opens over a twin or outside the dish.
    function letGo() {
        var d = petriView.drop(), p = mine()
        if (!d || !on('dish')) return
        if (d.out) sell(d.from)
        else if (d.to >= 0 && d.to !== d.from && D.alike(p.cells[d.from], p.cells[d.to])) { noteUntil = 0; act('P_FUSE', { a: d.from, b: d.to }); did('fuse') }
    }

    // ---------- the shared dish ----------
    function aim(i) { if (on('aim')) { act('P_AIM', { i: i }); did('aim') } }
    function point(x, y) {
        var at = petriView.spot(x, y), best = -1, top = REACH
        if (at) game().pools.forEach(function(q, i) { var d = Math.hypot(q.x - at.x, q.z - at.z); if (d < top) { top = d; best = i } })
        if (best >= 0) aim(best)
    }

    // ---------- words ----------
    function friend() { return game().mode === 'room' ? 'Ждём друга' : 'Ждём доктора' }
    function result(g) { return g.victor < 0 ? 'Поровну' : g.victor === me() ? 'Твои победили!' : 'Чужие победили' }
    // What to do now, in two or three words.
    function title(g, now) {
        if (now === 'gift') return 'Выбери подарок'
        if (now === 'pick') return 'Выбирай грибы'
        if (now === 'dish') return pair() >= 0 ? 'Складывай пары' : mine().cells.some(Boolean) ? 'Отряд готов' : 'Чашка пуста'
        if (now === 'aim') return 'Куда бежим?'
        if (now === 'fight') return !g.over ? 'Драка' : g.units.some(function(u) { return u.o === me() }) ? 'Твои победили!' : 'Чужие победили'
        if (now === 'mold') return !g.rotted ? result(g) : R.filth(g) ? 'Протухло!' : 'Всё выпито!'
        return friend()
    }
    // One short line under it for a beginner, and a ghost finger. Later only the heat is announced.
    function lesson(g, now) {
        var p = mine(), hot = D.heat(p.cells), i, at
        if (now === 'pick' && memory.buy < 3) { i = p.shelf.findIndex(function(one) { return !R.no(p, one) }); return i < 0 ? { text: '' } : { text: 'Число на грибе: его цена и его сила', cue: { on: 'shop', path: [petriBar.place(i)] } } }
        if (now === 'pick' && memory.buy < 8) return { text: '★ с этого числа гриб показывает фокус' }
        if (now === 'dish' && hot) return { text: 'Жарко! После боя плесень займёт ' + many(hot, 'место', 'места', 'мест') }
        if (now === 'dish' && memory.fuse < 2 && (i = pair()) >= 0) { at = petriBowl.at(i); return { text: 'Ткни в обведённый: два станут одним', cue: { on: 'dish', path: [[at.x, at.z]] } } }
        if (now === 'aim' && memory.aim < 3) return { text: 'В лужах капли на новые грибы' }
        if (now === 'fight' && memory.fight < 4 && !g.over) return { text: 'Пьёт тот, у кого в луже нет чужих' }
        if (now === 'mold' && memory.mold < 4 && g.rotted && R.filth(g)) return { text: 'Плесень кусает обе грибницы' }
        return { text: '' }
    }
    // Whether nothing more can be done at this step, so the main button calls.
    function done(p, now) { return now === 'dish' ? pair() < 0 : p.drops < C.shake || p.drops < 4 && !p.shelf.some(function(one) { return !R.no(p, one) }) }
    function frame() {
        var g = game()
        if (!g.players || !petriView.ready()) return
        var t = performance.now(), p = mine(), now = step(), still = playing() && petriView.still(), l = playing() ? lesson(g, now) : { text: g.phase === 'play' ? 'Друг отошёл, партия на паузе' : '' }, text = t < noteUntil ? noteText : l.text, have = String(Math.max(0, p.drops - petriView.flying())), top = title(g, now)
        petriView.cue(t < noteUntil || hand || !still ? null : l.cue || null)
        if (text !== last) { last = text; $('say').textContent = text; $('say').hidden = !text }
        if (have !== count) { count = have; $('drops').firstChild.textContent = have }
        if (top !== head) { head = top; $('phase').textContent = top }
        // The clock counts the fight; the dots under it count the rounds.
        var alone = g.mode === 'room' && (g.stage === 'grow' ? (g.players[0].step === 'ready') !== (g.players[1].step === 'ready') : g.stage === 'aim' && (g.players[0].aim < 0) !== (g.players[1].aim < 0)), left = g.stage === 'fight' && !g.over || alone ? String(Math.max(0, Math.ceil(g.left - 1e-6))) : ''
        if ($('left').textContent !== left) $('left').textContent = left
        if (shown !== g.round + now) {
            if (now === 'fight' || now === 'mold') did(now)
            if (g.stage !== 'grow') noteUntil = 0
            shown = g.round + now
            hand = null
            choose(-1)
            $('clock').className = g.stage
            $('rounds').innerHTML = Array.from({ length: C.rounds }, function(x, i) { return '<s class="' + (i < g.round ? 'past' : i === g.round ? 'now' : '') + '"></s>' }).join('')
            $('next').textContent = now === 'pick' ? 'К чашке' : 'В бой!'
            place()
        }
        if (chosen.cell >= 0 && (t > chosen.until || !still)) choose(-1)
        if (hand && hand.cell >= 0 && !hand.far && !hand.held && t - hand.t > HOLD && on('dish') && p.cells[hand.cell]) { hand.held = true; choose(hand.cell) }
        $('next').hidden = !(still && (now === 'pick' || now === 'dish'))
        $('back').hidden = !(still && now === 'dish')
        $('shake').hidden = !(still && now === 'pick')
        $('next').classList.toggle('call', done(p, now)); $('shake').classList.toggle('poor', p.drops < C.shake)
        shelf(still && (now === 'pick' || now === 'gift'), now === 'gift')
        if (g.phase === 'over') over(g)
        else if (opened) { opened = false; if ($('over').open) $('over').close() }
    }
    // Real buttons lie over the samples: a name and the number from which it shows its trick.
    function shelf(open, gift) {
        var p = mine(), key = open ? p.gifts.join() + p.drops + ':' + p.shelf.map(function(m) { return m ? m.id : 0 }).join() + ':' + p.cells.map(function(m) { return m ? m.id + 'x' + m.v : 0 }).join() : ''
        if (key === drawn) return
        drawn = key
        $('choice').hidden = !open
        $('choice').className = gift ? 'gift' : ''
        if (open) Array.from($('choice').children).forEach(function(b, i) {
            var one = !gift && p.shelf[i], k = gift ? C.strains[p.gifts[i]] : one && C.kinds[one.c], no = one && R.no(p, one), twin = one && p.cells.some(function(m) { return D.alike(m, one) })
            b.hidden = !k
            if (!k) return
            b.className = no ? 'poor' : ''
            b.children[0].textContent = k.name
            b.children[1].textContent = gift ? k.brief : '★' + k.star + ' ' + k.trick
            b.children[1].className = one && R.star(one) ? 'on' : ''
            b.children[2].hidden = !twin
            b.setAttribute('aria-disabled', String(!!no))
            b.setAttribute('aria-label', gift ? k.name + ', ' + k.does : k.name + ' ' + one.v + ', с числа ' + k.star + ' ' + k.does + (twin ? ', есть пара' : '') + '. Цена: ' + drops(one.v))
        })
    }
    // Words and buttons stand where the scene puts their things.
    function place() {
        var box = $('game').getBoundingClientRect(), unit = petriView.sample()
        function put(el, at) { el.style.left = at.x - box.left + 'px'; el.style.top = at.y - box.top + 'px' }
        put($('clock'), petriView.point('clock')); put($('drops'), petriView.point('glass')); put($('say'), petriView.point('say')); put($('shake'), petriView.point(5))
        $('game').style.setProperty('--wide', unit * petriBar.GAP + 'px')
        $('game').style.setProperty('--cover', unit * 2.12 + 'px')
        Array.from($('choice').children).forEach(function(b, i) { put(b, petriView.point(i)) })
        if (chosen.cell >= 0) { var at = petriView.cell(chosen.cell), low = chosen.cell >= D.ALL - C.dishSize; at.y += petriView.unit() * petriBowl.CELL * (low ? -1.35 : 0.95); at.x = Math.max(box.left + 62, Math.min(box.right - 62, at.x)); put($('sell'), at) }
        $('say').classList.toggle('right', petriView.side() && game().stage !== 'grow')
        drawn = null
    }

    // Who is who and from which number on.
    function kinds() {
        var list = $('kinds'), own = mine() ? mine().strains : {}, names = Object.keys(own)
        list.textContent = ''
        C.shown.forEach(function(c) {
            var li = document.createElement('li'), star = document.createElement('span'), words = document.createElement('span'), name = document.createElement('b')
            star.className = 'star'
            star.textContent = '★' + C.kinds[c].star
            star.setAttribute('aria-label', 'С числа ' + C.kinds[c].star)
            name.textContent = C.kinds[c].name
            name.style.setProperty('--tint', c === 7 ? '#ff73bf' : C.kinds[c].tint)
            words.append(name, ' ' + C.kinds[c].does)
            li.append(star, words)
            list.append(li)
        })
        $('strains').hidden = !names.length
        $('strains').textContent = 'Твои подарки: ' + names.map(function(k) { return C.strains[k].name + (own[k] > 1 ? ' ×' + own[k] : '') + ' (' + C.strains[k].does + ')' }).join(', ') + '.'
    }

    function over(g) {
        if (opened) return
        opened = true
        var who = me(), win = g.winner === who, p = g.players[who], names = ['ты', g.mode === 'room' ? 'друг' : C.doctors[1]], up = ''
        if (g.mode === 'solo' && win) { memory.wins++; up = memory.wins < C.levels.length ? ' Доктор ' + C.doctors[1] + ' обиделся и станет играть лучше.' : ' Доктор ' + C.doctors[1] + ' уже играет на полную.' }
        keep()
        $('over-title').textContent = g.winner < 0 ? g.cause === 'mold' ? 'Победила плесень' : 'Ничья' : win ? 'Опыт удался!' : g.mode === 'room' ? 'Победил друг' : 'Победил доктор ' + C.doctors[1]
        $('over-text').textContent = (g.cause === 'mother' ? win ? 'Чужая грибница не устояла.' : 'Твоя грибница не устояла.' : g.cause === 'mold' ? win ? 'Чужую грибницу доела плесень.' : g.winner < 0 ? 'Плесень доела обе грибницы. Пей лужи, пока не протухли.' : 'Твою грибницу доела плесень. Пей лужи, пока не протухли.' : 'Семь кругов позади, решило здоровье грибниц: ' + p.hp + ' против ' + g.players[1 - who].hp + '.') + ' Твой самый большой гриб: ' + p.best + ', выпито капель: ' + p.eaten + ', побеждено: ' + p.wins + '.' + up
        $('journal').innerHTML = petriJournal.chart(who ? g.log.map(function(r) { return [r[1], r[0]] }) : g.log, names)
        setTimeout(function() { if (game().phase === 'over' && !$('over').open) $('over').showModal() }, g.cause === 'mother' ? 3200 : 1500)
    }

    // ---------- input ----------
    // The shop: a tap on my little dish leads to it. My dish: tap, drag or hold a mushroom. The shared dish: tap a pool; two fingers or
    // the wheel move the camera.
    function bindScene() {
        var scene = $('scene'), hands = {}, pinch = null
        function two() { return Object.keys(hands).map(function(id) { return hands[id] }) }
        scene.addEventListener('pointerdown', function(e) {
            if (e.button || !game().players) return
            scene.setPointerCapture(e.pointerId)
            hands[e.pointerId] = { x: e.clientX, y: e.clientY }
            pinch = null
            if (two().length > 1) { if (hand && hand.far) petriView.drop(); hand = null; return }
            hand = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), step: step(), far: false, held: false, cell: -1 }
            if (on('dish') || on('pick')) { var at = petriView.dish(e.clientX, e.clientY); hand.cell = petriBowl.outside(at.x, at.z) ? -2 : at.cell }
            if (on('dish') && hand.cell < 0) choose(-1)
        })
        scene.addEventListener('pointermove', function(e) {
            var h = hands[e.pointerId], list = two(), b = scene.getBoundingClientRect(), far
            if (!h) return
            if (list.length < 2 && hand && hand.far && hand.step !== 'dish') petriView.pan(h.x - b.left, h.y - b.top, e.clientX - h.x, e.clientY - h.y)
            h.x = e.clientX; h.y = e.clientY
            if (list.length > 1) {
                var now = { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2, wide: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) }
                if (pinch) { petriView.pan(pinch.x - b.left, pinch.y - b.top, now.x - pinch.x, now.y - pinch.y); petriView.zoom(now.x - b.left, now.y - b.top, now.wide / Math.max(1, pinch.wide)) }
                pinch = now
                return
            }
            if (!hand || hand.id !== e.pointerId) return
            far = Math.hypot(e.clientX - hand.x, e.clientY - hand.y) > SLOP
            if (!hand.far && far) {
                if (game().stage !== 'grow') hand.far = true
                else if (on('dish') && hand.cell >= 0 && mine().cells[hand.cell]) { choose(-1); hand.far = petriView.lift(hand.cell) }
            }
            if (hand.far && on('dish')) petriView.carry(e.clientX, e.clientY)
        })
        function up(e) {
            delete hands[e.pointerId]
            pinch = null
            if (!hand || hand.id !== e.pointerId) return
            var h = hand
            hand = null
            // A finger that came down at another step does nothing here.
            if (h.step !== step()) { petriView.drop(); return }
            if (h.far) { if (h.step === 'dish') { if (e.type === 'pointercancel') petriView.drop(); else letGo() } return }
            if (e.type !== 'pointerup' || h.held) return
            if (on('pick') && h.cell > -2) next()
            else if (on('dish') && h.cell >= 0) tap(h.cell)
            else if (on('aim')) point(e.clientX, e.clientY)
        }
        scene.addEventListener('pointerup', up)
        scene.addEventListener('pointercancel', up)
        scene.addEventListener('wheel', function(e) {
            e.preventDefault()
            var b = scene.getBoundingClientRect()
            if (game().players) petriView.zoom(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0012)))
        }, { passive: false })
        // 1 to 5: samples, R: new ones, F: fuse a pair, Enter: the main button, Backspace: back to the shop, arrows: a pool.
        addEventListener('keydown', function(e) {
            if (document.querySelector('dialog[open]') || $('game').classList.contains('idle') || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !playing()) return
            var go = ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].indexOf(e.code), i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code)
            if (go >= 0) { e.preventDefault(); aim(me() ? 3 - go : go) }
            else if (i >= 0) take(i)
            else if (e.code === 'KeyR') shake()
            else if (e.code === 'KeyF') { if (on('dish') && (i = pair()) >= 0) fuse(i) }
            else if (e.code === 'Backspace') { if (on('dish')) act('P_SHOP') }
            else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') next()
        })
        Array.from($('choice').children).forEach(function(b, i) { b.addEventListener('click', function() { take(i) }) })
        $('next').addEventListener('click', next)
        $('back').addEventListener('click', function() { if (on('dish')) { choose(-1); act('P_SHOP') } })
        $('shake').addEventListener('click', shake)
        $('sell').addEventListener('click', function() { sell(chosen.cell) })
    }

    function begin() {
        $('setup').hidden = true
        $('game').classList.remove('idle')
        noteUntil = 0
        shown = ''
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
        $('help').addEventListener('click', function() { kinds(); $('rules').showModal() })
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
        bindScene()
        kinds()
        petriView.onShape(place)
        var shown = null
        store.subscribeTo('petri', function(s) { if (s.petri.players && (shown === null || s.petri.time < shown)) begin(); if (s.petri.players) shown = s.petri.time })
        store.subscribeTo('room', roomStatus)
        var code = new URLSearchParams(location.search).get('room')
        if (code) { $('friend').showModal(); petriRoom.join(code) }
    }

    window.petriUI = { mount: mount, frame: frame, paused: function() { return $('rules').open } }
})()
