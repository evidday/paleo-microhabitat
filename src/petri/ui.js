// Gestures and the few words around the scene. Only dispatches actions and reads state.
// Swipe: push my dish. Tap: choose one of three; in a fight throw the ice. Slider: temperature.
;(function() {
    'use strict'
    var C = petriConfig, R = petriRules, D = petriDish, STEP = 24
    var drawn = null, touch = null, noteUntil = 0, noteText = '', opened = false, last = '', shown = '', heard = 0, memory = { wins: 0, found: [], push: 0, pick: 0, ice: 0, warmth: 0, gift: 0, mold: 0, step: 0, kin: [] }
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
        var turn = R.turn(game(), me())
        if (turn === 'pick' || turn === 'gift') { petriView.refuse(); note(turn === 'pick' ? 'Сначала выбери гриб' : 'Сначала выбери подарок', 1400); return }
        if (turn !== 'slide') return
        var fuses = D.slide(mine().cells, dir).merges
        petriRoom.dispatch('P_SLIDE', { o: me(), dir: dir })
        memory.push++
        fuses.forEach(function(m) { discover(m.c) })
        keep()
    }
    function choose(i) {
        var turn = playing() ? R.turn(game(), me()) : 'wait', p = mine()
        if (turn === 'pick') {
            var one = p.offer.list[i]
            if (!one) return
            petriRoom.dispatch('P_PICK', { o: me(), i: i })
            memory.pick++
            discover(one.c)
        }
        if (turn === 'gift') {
            var gift = p.gifts[i]
            // Nobody chooses blindly: the tray has to be on the table.
            if (!gift || !petriView.served()) return
            if (!gift.strain && !petriBreed.pay(p.cells, gift.price)) { petriView.refuse(); note('Для обмена ' + lack(p, gift), 2600); return }
            petriRoom.dispatch('P_PICK', { o: me(), i: i })
            memory.gift++
            noteUntil = 0
        }
        keep()
    }
    var CALL = { 1: 'синий', 2: 'красный', 4: 'жёлтый' }
    // Which colours an exchange still wants.
    function lack(p, gift) { var ok = petriBreed.covered(p.cells, gift.price), no = gift.price.filter(function(c, i) { return !ok[i] }); return (no.length > 1 ? 'нужны ' : 'нужен ') + no.map(function(c) { return CALL[c] }).join(' и ') + ' от ' + C.grown }
    function fight() { if (playing() && R.turn(game(), me()) === 'ready') petriRoom.dispatch('P_READY', { o: me() }) }
    function toss(x, y) {
        var at = playing() && game().stage === 'fight' && !game().over && mine().ice > 0 && petriView.spot(x, y)
        if (!at) return
        petriRoom.dispatch('P_THROW', { o: me(), x: at.x, z: at.z })
        memory.ice++
        keep()
    }
    // A new mix is an event: its name and habit are told once, right when it appears.
    function discover(mask) {
        if (memory.found.indexOf(mask) >= 0) return
        memory.found.push(mask)
        if (C.primaries.indexOf(mask) < 0) note('Новый вид! ' + C.kinds[mask].name + ': ' + C.kinds[mask].does, 3200)
        recipes()
    }

    // ---------- words ----------
    // One short line at a time. After the first match only news and warnings are left.
    function lesson() {
        var g = game(), p = mine(), turn = R.turn(g, me()), pair = null
        if (g.stage === 'fight') return { text: memory.ice < 2 && p.ice > 0 && !g.over ? 'Нажми на поле: бросишь лёд' : '' }
        if (g.stage === 'mold') return { text: memory.mold > 2 ? '' : g.left > C.after.harvest ? 'Плесень лезет на ничьи соты' : g.round < C.rounds - 1 ? 'Каждая твоя сота этого цвета даёт каплю' : '' }
        if (turn === 'gift') return { text: petriView.served() ? 'Подарок: выбери одно' : '' }
        if (turn === 'pick') return { text: memory.pick < 3 ? p.offer.cells.length > 1 ? 'Кто сядет на светлые клетки?' : 'Кто сядет на светлую клетку?' : '' }
        if (turn === 'ready') return { text: p.food < 1 ? memory.gift < 3 ? 'Капли кончились' : '' : 'Двигать больше некуда' }
        if (turn === 'wait') return { text: g.mode === 'room' ? 'Ждём друга' : 'Ждём доктора' }
        if (memory.push < 3) {
            D.DIRS.some(function(dir) { var s = D.slide(p.cells, dir); if (s.merges.length) pair = dir; return pair })
            return { text: 'Смахни: одинаковые срастутся', cue: { path: { left: [6, 5], right: [5, 6], up: [9, 5], down: [5, 9] }[pair || 'left'] } }
        }
        if (p.offer && p.offer.wait) return { text: 'Мороз! Сдвинь ещё раз, оттают' }
        if (memory.warmth < 1 && memory.pick > 3) return { text: 'Жара: по двое. Холод: реже, но крупнее', heat: true }
        return { text: '' }
    }
    function roman(n) { return 'I'.repeat(n) }
    function frame() {
        var g = game()
        if (!g.players || !petriView.ready()) return
        var now = performance.now(), desk = petriView.desk() && g.stage === 'grow' && g.phase === 'play', turn = R.turn(g, me()), l = playing() ? lesson() : { text: g.phase === 'play' ? 'Друг отошёл, партия на паузе' : '' }, text = now < noteUntil ? noteText : l.text
        petriView.cue(now < noteUntil || touch || !desk ? null : l.cue || null)
        if (text !== last) { last = text; $('say').textContent = text; $('say').hidden = !text }
        if (g.eventId < heard) heard = 0
        g.events.forEach(function(e) {
            if (e.id <= heard) return
            heard = e.id
            if (e.kind === 'stage' && e.key === 'mold') { memory.mold++; keep() }
            if (e.kind !== 'kin' || e.o !== me()) return
            var set = C.sets[e.key], k = set || C.classes[e.key[0]]
            // What a class or a secret set does is told once in words, then it stays in the rules.
            if (set ? memory.kin.indexOf(e.key) >= 0 : memory.step > 5) return
            if (set) memory.kin.push(e.key); else memory.step++
            keep()
            note((set ? 'Секретный набор! ' : '') + k.name + (set ? '' : ' ' + roman(Number(e.key[2]))) + ': ' + k.does, 2800)
        })
        // The clock counts the fight, the dots under it count the rounds.
        var counting = g.stage === 'fight' || g.stage === 'grow' && g.mode === 'room' && g.players[0].ready !== g.players[1].ready, left = counting ? String(Math.max(0, Math.ceil(g.left - 1e-6))) : ''
        if ($('left').textContent !== left) $('left').textContent = left
        var scene = g.round + g.stage + (desk && turn === 'gift' && petriView.served() ? 'gift' : '')
        if (shown !== scene) {
            shown = scene
            $('phase').textContent = C.stages[g.stage]
            $('clock').className = g.stage
            $('rounds').innerHTML = Array.from({ length: C.rounds }, function(x, i) { return '<s class="' + (i < g.round ? 'past' : i === g.round ? 'now' : '') + '"></s>' }).join('')
            place()
        }
        $('heat').classList.toggle('ready', !!l.heat && now >= noteUntil)
        $('heat').hidden = !desk || turn === 'gift' || turn === 'ready' || turn === 'wait'
        $('fight').hidden = !desk || turn !== 'ready'
        choices(desk, turn)
        classes(desk)
        if (g.phase === 'over') over(g)
        else if (opened) { opened = false; if ($('over').open) $('over').close() }
    }
    // Three real buttons lie over the three samples: names, what they do and which class climbs.
    function choices(desk, turn) {
        var p = mine(), icy = p.offer && p.offer.wait > 0 && !p.gifts, list = !desk || p.gifts && !petriView.served() ? null : p.gifts || p.offer && p.offer.list, key = !list ? '' : (p.gifts ? 'g' + list[0].id : 'o' + p.offer.id + p.offer.wait) + turn
        if (key === drawn) return
        drawn = key
        $('choice').hidden = !list
        if (!list) return
        $('choice').className = (p.gifts ? 'gifts' : '') + (petriView.side() ? ' side' : '')
        $('choice').setAttribute('aria-label', p.gifts ? 'Подарок: две мутации и обмен, выбери одно' : 'Выбери одного из трёх')
        Array.from($('choice').children).forEach(function(b, i) {
            var m = list[i], name = '', more = ''
            if (m.strain) { name = C.strains[m.strain].name; more = C.strains[m.strain].does }
            else if (m.give) { name = 'Обмен'; more = petriBreed.pay(p.cells, m.price) ? 'отдай ' + (m.price.length > 2 ? 'троих' : 'двоих') + ', получи ' + m.give.v : lack(p, m) }
            else {
                name = C.kinds[m.c].name
                // Which class this one would lift a step higher.
                var next = p.cells.slice(), free = p.offer.cells.length ? p.offer.cells : next.map(function(x, n) { return x ? -1 : n }).filter(function(n) { return n >= 0 }).slice(0, p.offer.count)
                free.forEach(function(cell) { next[cell] = { v: m.v, c: m.c } })
                petriBreed.kin(next).forEach(function(k) { if (C.sets[k] ? p.kin.indexOf(k) < 0 : petriBreed.level(p.kin, k[0]) < Number(k[2])) more = C.sets[k] ? 'набор!' : C.classes[k[0]].name + ' ' + roman(Number(k[2])) })
            }
            b.disabled = !!icy
            b.classList.toggle('up', !p.gifts && !!more)
            b.classList.toggle('poor', !!m.give && !petriBreed.pay(p.cells, m.price))
            b.children[0].textContent = name
            b.children[1].textContent = more
            b.setAttribute('aria-label', m.give || m.strain ? name + ': ' + more : name + ' ' + m.v + (p.offer.count > 1 ? ', двое' : '') + (more ? ', ' + more : ''))
        })
    }
    // Three rings by my dish: the number inside is the step of the class, the ring fills up to the next one.
    function classes(desk) {
        $('classes').hidden = !desk
        if (!desk) return
        var sum = petriBreed.census(mine().cells), row = $('classes').children
        ;[2, 1, 4].forEach(function(c, i) {
            var n = petriBreed.level(mine().kin, c), from = n ? C.steps[n - 1] : 0, to = C.steps[n], part = to ? Math.round((sum[c] - from) / (to - from) * 100) : 100, key = n + ':' + part
            if (row[i].dataset.key === key) return
            row[i].dataset.key = key
            row[i].style.setProperty('--part', part + '%')
            row[i].firstElementChild.textContent = roman(n)
            row[i].setAttribute('aria-label', C.classes[c].name + ', ступень ' + n + (to ? ', до следующей ' + Math.ceil(to - sum[c]) : ''))
        })
    }
    // Words, the clock and the thermostat stand where the scene puts their dishes.
    function place() {
        var box = $('game').getBoundingClientRect(), field = game().stage && game().stage !== 'grow', gift = playing() && petriView.desk() && petriView.served() && R.turn(game(), me()) === 'gift'
        function put(el, name) { var at = petriView.point(name); el.style.left = at.x - box.left + 'px'; el.style.top = at.y - box.top + 'px' }
        put($('heat'), 'heat'); put($('fight'), 'fight'); put($('clock'), 'clock'); put($('classes'), 'classes'); put($('say'), field ? 'field' : gift ? 'tray' : 'hint')
        $('say').classList.toggle('field', !!field)
        $('say').classList.toggle('tray', gift)
        Array.from($('choice').children).forEach(function(b, i) {
            if (gift) { var r = petriView.card(i); b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; b.style.setProperty('--wide', r.w + 'px'); b.style.setProperty('--high', r.h + 'px'); b.style.setProperty('--cover', r.cover + 'px'); return }
            put(b, i); b.style.setProperty('--wide', petriView.unit() * (petriView.side() ? 2.3 : 2.5) + 'px'); b.style.setProperty('--cover', petriView.unit() * 2.0 + 'px')
        })
        $('heat').style.width = Math.max(150, petriView.unit() * 4.4) + 'px'
        drawn = null
    }

    // The paint sheet: who is who, who beats whom and what mixes into what. Unknown mixes stay a riddle.
    function recipes() {
        var list = $('recipes')
        list.textContent = ''
        ;[2, 4, 1].forEach(function(c) { line([c], C.classes[c].name + ' ' + C.classes[c].does, C.kinds[c].beats) })
        ;[[2, 4], [1, 4], [1, 2], [1, 2, 4]].forEach(function(from) {
            var made = from.reduce(function(m, c) { return m | c }, 0), known = memory.found.indexOf(made) >= 0
            line(from.concat(known ? made : 0), known ? C.kinds[made].name + ': ' + C.kinds[made].does : 'ещё не открыт')
        })
        // Secret sets.
        var kin = $('kin')
        kin.textContent = ''
        Object.keys(C.sets).forEach(function(k) { group(C.sets[k].of, C.sets[k], memory.kin.indexOf(k) >= 0) })
        function group(of, k, known) {
            var li = document.createElement('li'), row = document.createElement('span')
            row.className = 'mix'
            of.forEach(function(c) { row.append(blot(known ? c : 0)) })
            li.append(row, document.createTextNode(known ? k.name + ': ' + k.does : 'секретный набор'))
            kin.append(li)
        }
        var own = mine() ? mine().strains : {}, names = Object.keys(own)
        $('strains').textContent = names.length ? 'Мутации: ' + names.map(function(k) { return C.strains[k].name + (own[k] > 1 ? ' ×' + own[k] : '') + ' (' + C.strains[k].does + ')' }).join(', ') + '.' : 'Мутаций пока нет: подарок дают перед каждым новым кругом.'
        // The last blot of a mix is its result.
        function line(blots, text, beats) {
            var li = document.createElement('li'), row = document.createElement('span'), words = document.createElement('span')
            row.className = 'mix'
            blots.forEach(function(c, n) {
                if (n) { var sign = document.createElement('b'); sign.textContent = n === blots.length - 1 ? '=' : '+'; row.append(sign) }
                row.append(blot(c))
            })
            words.append(text)
            if (beats) words.append(', опасны для ', blot(beats))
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
        $('over-title').textContent = g.cause === 'mold' ? 'Победила плесень' : g.winner < 0 ? 'Ничья' : win ? 'Опыт удался!' : g.mode === 'room' ? 'Победил друг' : 'Победил доктор ' + C.doctors[1]
        $('over-text').textContent = (g.cause === 'mother' ? 'Грибница не устояла.' : g.cause === 'mold' ? 'Она заняла сот: ' + R.rotten(g) + '. Её отскребают грибы, которые на неё наступят.' : 'Четыре круга позади, решили соты: ' + R.land(g, who) + ' против ' + R.land(g, 1 - who) + '.') + ' Твой самый большой гриб: ' + p.best + ', смесей: ' + p.mixes + ', побеждено: ' + p.wins + '.' + up
        $('journal').innerHTML = petriJournal.chart(who ? g.log.map(function(r) { return [r[1], r[0]] }) : g.log, names)
        setTimeout(function() { if (game().phase === 'over' && !$('over').open) $('over').showModal() }, g.cause === 'mother' ? 3200 : 1500)
    }

    // ---------- input ----------
    function direction(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up' }
    // While mushrooms grow a swipe anywhere pushes the dish. In a fight a tap throws the ice, a drag moves the camera,
    // two fingers or the wheel bring it closer.
    function bindScene() {
        var scene = $('scene'), hands = {}, pinch = 0
        function two() { return Object.keys(hands).map(function(id) { return hands[id] }) }
        scene.addEventListener('pointerdown', function(e) {
            if (e.button || !game().players) return
            scene.setPointerCapture(e.pointerId)
            if (game().stage !== 'grow') { hands[e.pointerId] = { x: e.clientX, y: e.clientY, far: 0 }; pinch = 0; return }
            touch = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }
        })
        scene.addEventListener('pointermove', function(e) {
            var hand = hands[e.pointerId], b = scene.getBoundingClientRect()
            if (hand) {
                var list = two(), dx = e.clientX - hand.x, dy = e.clientY - hand.y
                hand.far += Math.abs(dx) + Math.abs(dy)
                if (hand.far > 12 && list.length < 2) petriView.pan(hand.x - b.left, hand.y - b.top, dx, dy)
                hand.x = e.clientX; hand.y = e.clientY
                if (list.length > 1) {
                    var wide = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y)
                    if (pinch) petriView.zoom((list[0].x + list[1].x) / 2 - b.left, (list[0].y + list[1].y) / 2 - b.top, wide / pinch)
                    pinch = wide
                    list.forEach(function(h) { h.far = 99 })
                }
                return
            }
            if (!touch || touch.id !== e.pointerId || touch.done) return
            var mx = e.clientX - touch.x, my = e.clientY - touch.y
            if (Math.max(Math.abs(mx), Math.abs(my)) < STEP) return
            touch.done = true
            slide(direction(mx, my))
        })
        scene.addEventListener('pointerup', function(e) {
            var hand = hands[e.pointerId]
            delete hands[e.pointerId]
            pinch = 0
            if (hand && hand.far <= 12) toss(e.clientX, e.clientY)
            if (touch && touch.id === e.pointerId) touch = null
        })
        scene.addEventListener('pointercancel', function(e) { delete hands[e.pointerId]; pinch = 0; touch = null })
        scene.addEventListener('wheel', function(e) {
            e.preventDefault()
            var b = scene.getBoundingClientRect()
            if (game().players) petriView.zoom(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0012)))
        }, { passive: false })
        addEventListener('keydown', function(e) {
            if (document.querySelector('dialog[open]') || $('game').classList.contains('idle') || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target === $('degrees')) return
            var dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }[e.code], i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
            if (dir) { e.preventDefault(); slide(dir) } else if (i >= 0) choose(i)
            else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') fight()
        })
        Array.from($('choice').children).forEach(function(b, i) { b.addEventListener('click', function() { choose(i) }) })
        $('fight').addEventListener('click', fight)
        $('degrees').addEventListener('input', function() {
            if (!playing()) return
            var k = C.climate[Number(this.value)]
            petriRoom.dispatch('P_HEAT', { o: me(), heat: Number(this.value) / 2 })
            this.setAttribute('aria-valuetext', k.name + ': ' + k.does)
            note(k.name + ': ' + k.does, 2200)
            if (memory.warmth < 1) { memory.warmth = 1; keep() }
        })
    }

    function begin() {
        $('setup').hidden = true
        $('game').classList.remove('idle')
        $('degrees').value = Math.round((mine() ? mine().heat : 0.5) * 2)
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
