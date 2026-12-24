// Gestures and the few words around the scene. Only dispatches actions and reads state.
// Tap a sample: it hops into my dish. Tap the field: it gets warm there. Drag the ice onto rivals.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, SLOP = 9
    var drawn = null, hand = null, armed = false, picked = null, sample = null, skip = 0, noteUntil = 0, noteText = '', opened = false, last = '', shown = '', lit = { t: 0, x: 0, z: 0 }
    // What the player has already done; lessons and habits disappear one by one.
    var memory = { wins: 0, pick: 0, fuse: 0, lamp: 0, ice: 0, mold: 0, fed: 0, known: {} }
    try { Object.assign(memory, JSON.parse(localStorage.getItem('petri-lab-36') || '{}')) } catch (e) {}

    function $(id) { return document.getElementById(id) }
    function game() { return store.state.petri }
    function me() { return petriRoom.viewer(game()) }
    function mine() { return game().players && game().players[me()] }
    function playing() { return game().phase === 'play' && petriRoom.ready() }
    function keep() { try { localStorage.setItem('petri-lab-36', JSON.stringify(memory)) } catch (e) {} }
    function note(text, ms) { noteText = text; noteUntil = performance.now() + (ms || 2600) }

    // ---------- actions ----------
    var DROP = { 1: 'синяя', 2: 'красная', 4: 'жёлтая' }, FOOD = { 1: 'синее', 2: 'красное', 4: 'жёлтое' }
    function choose(i) {
        if (!playing() || !petriView.desk() || R.turn(game(), me()) === 'wait') return
        var p = mine(), one = p.offer.list[i], no = one && R.lack(p, one), r = one && !no.length && R.outcome(p, one)
        if (!one) return
        if (!r) {
            petriView.refuse(i, no.reduce(function(m, c) { return m | c }, 0))
            note(no.length ? (no.length > 1 ? 'Нужны ' + (no.length > 2 ? 'все три капли' : no.map(function(c) { return DROP[c] }).join(' и ')) : 'Нужна ' + DROP[no[0]] + ' капля: съешь ' + FOOD[no[0]] + ' на поле') : 'Чашка полна, а этот слишком мелкий', 2400)
            return
        }
        petriRoom.dispatch('P_PICK', { o: me(), i: i })
        memory.pick++
        if (r.path.length) memory.fuse++
        if (one.strain) note(C.strains[one.strain].name + ': ' + C.strains[one.strain].does + ' до конца партии', 2600)
        else { memory.known[one.c] = (memory.known[one.c] || 0) + 1; noteUntil = 0 }
        keep()
    }
    function fight() { if (playing() && petriView.desk() && R.turn(game(), me()) !== 'wait') { letGo(); petriRoom.dispatch('P_READY', { o: me() }) } }
    // Warmth under the finger. A moving finger leads the lamp.
    function warm(x, y, first) {
        var at = playing() && !game().over && game().stage !== 'mold' && petriView.spot(x, y), now = performance.now()
        if (!at || !first && (now - lit.t < 140 || Math.hypot(at.x - lit.x, at.z - lit.z) < 0.9)) return
        shine(at)
        lit = { t: now, x: at.x, z: at.z }
        if (first) { memory.lamp++; keep() }
    }
    function shine(at) { petriRoom.dispatch('P_LAMP', { o: me(), x: at.x, z: at.z }) }
    function freeze(at) {
        arm(false)
        if (!at || !playing() || game().stage !== 'fight' || mine().ice < 1) return
        petriRoom.dispatch('P_THROW', { o: me(), x: at.x, z: at.z })
        memory.ice++
        keep()
    }
    function arm(on) { armed = on; petriView.hold(null, null, on); $('ice').setAttribute('aria-pressed', String(on)) }
    // The mushroom in the hand goes to its new place.
    function letGo() {
        var go = petriView.drop()
        picked = null
        if (go && playing()) petriRoom.dispatch('P_MOVE', { o: me(), a: go.from, b: go.to })
    }

    // ---------- words ----------
    // One short line at a time and a ghost finger that shows it. After the first match only news are left.
    function lesson() {
        var g = game(), p = mine(), turn = R.turn(g, me()), list = p.offer.list, i
        if (g.stage === 'fight') {
            if (g.over) return { text: '' }
            if (memory.lamp < 3) return { text: 'Ткни в поле: грибы бегут на тепло', cue: feast(g) }
            return { text: memory.ice < 2 && p.ice > 0 && g.left < C.fight.time - 4 ? armed ? 'Теперь ткни в чужих' : 'Лёд перетащи на чужих' : '' }
        }
        if (g.stage === 'mold') return { text: memory.mold > 2 ? '' : 'Что не съели, протухло. В драке оно встанет' }
        if (turn === 'wait') return { text: g.mode === 'room' ? 'Ждём друга' : 'Ждём доктора' }
        if (turn === 'ready') return { text: memory.fed < 3 ? 'Капель больше нет. В бой!' : '' }
        if (memory.pick < 2) return { text: 'Ткни гриб: он прыгнет к тебе', cue: poke(list.findIndex(function(one) { return R.can(p, one) })) }
        if (memory.fuse < 2) {
            i = list.findIndex(function(one) { return !one.strain && R.can(p, one) && R.outcome(p, one).path.length })
            if (i >= 0) return { text: 'Ткни такого же: двое станут одним', cue: poke(i) }
        }
        if (g.round && memory.fed < 2) return { text: 'Съеденное стало каплями' }
        return { text: '' }
    }
    function poke(i) { return { path: [petriBar.place(Math.max(0, i), petriView.side())] } }
    // Where food lies closest to my side.
    function feast(g) {
        var s = me() ? -1 : 1, food = R.soil(g).filter(function(t) { return t.food > 0 }).sort(function(a, b) { return (b.z - a.z) * s || a.id - b.id })[2]
        return food && !mine().lamp ? { field: true, path: [[food.x * s, food.z * s]] } : null
    }
    function frame() {
        var g = game()
        if (!g.players || !petriView.ready()) return
        var now = performance.now(), desk = petriView.desk() && g.stage === 'grow' && g.phase === 'play', turn = R.turn(g, me()), l = playing() ? lesson() : { text: g.phase === 'play' ? 'Друг отошёл, партия на паузе' : '' }, text = now < noteUntil ? noteText : l.text
        petriView.cue(now < noteUntil || hand || !playing() || g.stage === 'grow' && !desk ? null : l.cue || null)
        if (text !== last) { last = text; $('say').textContent = text; $('say').hidden = !text }
        // The clock counts the fight, the dots under it count the rounds.
        var counting = g.stage === 'fight' || g.stage === 'grow' && g.mode === 'room' && g.players[0].ready !== g.players[1].ready, left = counting ? String(Math.max(0, Math.ceil(g.left - 1e-6))) : ''
        if ($('left').textContent !== left) $('left').textContent = left
        if (shown !== g.round + g.stage) {
            shown = g.round + g.stage
            if (g.stage === 'mold') memory.mold++
            if (g.stage === 'grow' && g.round) memory.fed++
            keep()
            noteUntil = 0; hand = null; picked = null
            arm(false)
            $('phase').textContent = C.stages[g.stage]
            $('clock').className = g.stage
            $('rounds').innerHTML = Array.from({ length: C.rounds }, function(x, i) { return '<s class="' + (i < g.round ? 'past' : i === g.round ? 'now' : '') + '"></s>' }).join('')
            place()
        }
        if (picked && now > picked.until) letGo()
        $('fight').hidden = !desk || turn === 'wait'
        $('fight').classList.toggle('call', turn === 'ready')
        $('ice').hidden = g.stage !== 'fight' || g.phase !== 'play' || g.over || mine().ice < 1
        choices(desk && turn !== 'wait')
        if (g.phase === 'over') over(g)
        else if (opened) { opened = false; if ($('over').open) $('over').close() }
    }
    // Three real buttons lie over the three samples: a name and what will happen.
    function choices(desk) {
        var p = mine(), list = desk && p.offer ? p.offer.list : null, key = list ? p.offer.id + ':' + p.cells.map(function(m) { return m ? m.id : 0 }).join() : ''
        if (key === drawn) return
        drawn = key
        $('choice').hidden = !list
        if (!list) return
        $('choice').className = petriView.side() ? 'side' : ''
        Array.from($('choice').children).forEach(function(b, i) {
            var one = list[i], k = one.strain ? C.strains[one.strain] : C.kinds[one.c], no = R.lack(p, one), r = R.outcome(p, one), more = '', tone = ''
            if (r && r.path.length) { more = 'станет ' + r.v; tone = 'up' }
            else if (r && r.kicked) { more = 'выгонит ' + C.kinds[r.kicked.c].whom + ' ' + r.kicked.v; tone = 'out' }
            else if (!r) more = 'слишком мелкий'
            // A habit is told until the player has met this kind a few times.
            else if (one.strain || !(memory.known[one.c] > 2)) more = k.does
            b.className = (no.length || !r ? 'poor ' : '') + tone
            b.children[0].textContent = k.name
            b.children[1].textContent = more
            b.setAttribute('aria-disabled', String(!!no.length || !r))
            b.setAttribute('aria-label', k.name + (one.strain ? '' : ' ' + one.v) + (more ? ', ' + more : '') + '. Цена: ' + R.price(one).map(function(c) { return DROP[c] }).join(', ') + (no.length ? '. Не хватает: ' + no.map(function(c) { return DROP[c] }).join(', ') : ''))
        })
    }
    // Words and buttons stand where the scene puts their things.
    function place() {
        var box = $('game').getBoundingClientRect(), field = game().stage && game().stage !== 'grow'
        function put(el, name) { var at = petriView.point(name); el.style.left = at.x - box.left + 'px'; el.style.top = at.y - box.top + 'px' }
        put($('fight'), 'fight'); put($('ice'), 'ice'); put($('clock'), 'clock'); put($('say'), field ? 'field' : 'hint')
        $('say').classList.toggle('field', !!field)
        Array.from($('choice').children).forEach(function(b, i) { put(b, i); b.style.setProperty('--wide', petriView.unit() * (petriView.side() ? 2.3 : 2.5) + 'px'); b.style.setProperty('--cover', petriView.unit() * 2.0 + 'px') })
        drawn = null
    }

    // Who is who and what everybody costs.
    function kinds() {
        var list = $('kinds'), own = mine() ? mine().strains : {}, names = Object.keys(own)
        list.textContent = ''
        ;[1, 2, 4, 6, 5, 3].forEach(function(c) {
            var li = document.createElement('li'), row = document.createElement('span'), words = document.createElement('span'), name = document.createElement('b')
            row.className = 'mix'
            R.bits(c).forEach(function(x) { var i = document.createElement('i'); i.style.background = C.kinds[x].tint; row.append(i) })
            row.setAttribute('role', 'img')
            row.setAttribute('aria-label', 'Цена: ' + R.bits(c).map(function(x) { return DROP[x] }).join(' и '))
            name.textContent = C.kinds[c].name
            name.style.setProperty('--tint', C.kinds[c].tint)
            words.append(name, ' ' + C.kinds[c].does)
            li.append(row, words)
            list.append(li)
        })
        $('strains').hidden = !names.length
        $('strains').textContent = 'Твои мутации: ' + names.map(function(k) { return C.strains[k].name + (own[k] > 1 ? ' ×' + own[k] : '') + ' (' + C.strains[k].does + ')' }).join(', ') + '.'
    }

    function over(g) {
        if (opened) return
        opened = true
        var who = me(), win = g.winner === who, p = g.players[who], names = ['ты', g.mode === 'room' ? 'друг' : C.doctors[1]], up = ''
        if (g.mode === 'solo' && win) { memory.wins++; up = memory.wins < C.levels.length ? ' Доктор ' + C.doctors[1] + ' обиделся и станет играть лучше.' : ' Доктор ' + C.doctors[1] + ' уже играет на полную.' }
        keep()
        $('over-title').textContent = g.cause === 'mold' ? 'Победила плесень' : g.winner < 0 ? 'Ничья' : win ? 'Опыт удался!' : g.mode === 'room' ? 'Победил друг' : 'Победил доктор ' + C.doctors[1]
        $('over-text').textContent = (g.cause === 'mother' ? win ? 'Чужая грибница не устояла.' : 'Твоя грибница не устояла.' : g.cause === 'mold' ? 'Она заняла сот: ' + R.rotten(g) + '. Ешьте быстрее и бейте комки.' : 'Семь кругов позади, решило здоровье грибниц: ' + p.hp + ' против ' + g.players[1 - who].hp + '.') + ' Твой самый большой гриб: ' + p.best + ', съедено: ' + p.eaten + ', побеждено: ' + p.wins + '.' + up
        $('journal').innerHTML = petriJournal.chart(who ? g.log.map(function(r) { return [r[1], r[0]] }) : g.log, names)
        setTimeout(function() { if (game().phase === 'over' && !$('over').open) $('over').showModal() }, g.cause === 'mother' ? 3200 : 1500)
    }

    // ---------- input ----------
    // My dish: a tap on a mushroom tells who it is and lifts it, the next tap or a drag puts it elsewhere.
    // The field: a finger brings warmth, two fingers or the wheel move the camera.
    function bindScene() {
        var scene = $('scene'), hands = {}, pinch = null
        function two() { return Object.keys(hands).map(function(id) { return hands[id] }) }
        function growing() { return game().stage === 'grow' && playing() && petriView.desk() && !mine().ready }
        scene.addEventListener('pointerdown', function(e) {
            if (e.button || !game().players) return
            scene.setPointerCapture(e.pointerId)
            hands[e.pointerId] = { x: e.clientX, y: e.clientY }
            pinch = null
            if (two().length > 1) { hand = null; return }
            hand = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, cell: -1 }
            if (growing()) {
                var at = petriView.dish(e.clientX, e.clientY)
                if (picked) { petriView.carry(e.clientX, e.clientY); letGo(); hand = null; return }
                if (Math.hypot(at.x, at.z) < petriBowl.MINE) { hand.cell = at.cell >= 0 && mine().cells[at.cell] ? at.cell : -2; return }
            }
            if (armed) { freeze(petriView.spot(e.clientX, e.clientY)); hand = null; return }
            warm(e.clientX, e.clientY, true)
        })
        scene.addEventListener('pointermove', function(e) {
            var h = hands[e.pointerId], list = two(), b = scene.getBoundingClientRect()
            if (!h) return
            h.x = e.clientX; h.y = e.clientY
            if (list.length > 1) {
                var now = { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2, wide: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) }
                if (pinch) { petriView.pan(pinch.x - b.left, pinch.y - b.top, now.x - pinch.x, now.y - pinch.y); petriView.zoom(now.x - b.left, now.y - b.top, now.wide / Math.max(1, pinch.wide)) }
                pinch = now
                return
            }
            if (!hand || hand.id !== e.pointerId) return
            if (hand.cell === -1) { warm(e.clientX, e.clientY, false); return }
            if (hand.cell < 0) return
            if (!hand.far && Math.hypot(e.clientX - hand.x, e.clientY - hand.y) > SLOP) { hand.far = true; petriView.lift(hand.cell, 0, 0) }
            if (hand.far) petriView.carry(e.clientX, e.clientY)
        })
        function up(e) {
            delete hands[e.pointerId]
            pinch = null
            if (!hand || hand.id !== e.pointerId) return
            var h = hand, m = h.cell >= 0 && growing() && mine().cells[h.cell]
            hand = null
            if (h.far) { letGo(); return }
            if (!m || e.type === 'pointercancel') return
            petriView.lift(h.cell, 0, 0)
            petriView.carry(e.clientX, e.clientY)
            picked = { until: performance.now() + 2600 }
            note(C.kinds[m.c].name + ' ' + m.v + ': ' + C.kinds[m.c].does, 2600)
        }
        scene.addEventListener('pointerup', up)
        scene.addEventListener('pointercancel', up)
        scene.addEventListener('wheel', function(e) {
            e.preventDefault()
            var b = scene.getBoundingClientRect()
            if (game().players) petriView.zoom(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0012)))
        }, { passive: false })
        addEventListener('keydown', function(e) {
            if (document.querySelector('dialog[open]') || $('game').classList.contains('idle') || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !playing()) return
            var go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code), s = me() ? -1 : 1, at = mine().lamp || { x: 0, z: 4 * s }
            if (go) { e.preventDefault(); shine({ x: at.x + go[0] * 2 * s, z: at.z + go[1] * 2 * s }) }
            else if (i >= 0) choose(i)
            else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') fight()
        })
        // A sample may be poked or pulled into the dish.
        Array.from($('choice').children).forEach(function(b, i) {
            b.addEventListener('pointerdown', function(e) { sample = { i: i, x: e.clientX, y: e.clientY } })
            b.addEventListener('click', function() { if (performance.now() > skip) choose(i) })
        })
        addEventListener('pointerup', function(e) {
            if (sample && Math.hypot(e.clientX - sample.x, e.clientY - sample.y) > 24) { skip = performance.now() + 80; choose(sample.i) }
            sample = null
        })
        $('fight').addEventListener('click', fight)
        bindIce($('ice'))
    }
    // The flask of ice: drag it onto the rivals, or tap it and then the place.
    function bindIce(flask) {
        var from = null
        flask.addEventListener('pointerdown', function(e) { if (!e.button) { from = { x: e.clientX, y: e.clientY, far: false }; flask.setPointerCapture(e.pointerId) } })
        flask.addEventListener('pointermove', function(e) {
            if (!from) return
            if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) from.far = true
            if (from.far) petriView.hold(e.clientX, e.clientY, true)
        })
        flask.addEventListener('pointerup', function(e) { if (from && from.far) { skip = performance.now() + 80; freeze(petriView.spot(e.clientX, e.clientY)) } from = null })
        flask.addEventListener('lostpointercapture', function() { if (from) { from = null; arm(armed) } })
        // Without a pointer the flask finds the thickest crowd itself.
        flask.addEventListener('click', function(e) { if (performance.now() < skip) return; if (e.detail) arm(!armed); else freeze(petriBot.crowd(game(), me())) })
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
