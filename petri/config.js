// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. Fusing joins the bits, exactly like paints: 2 | 4 is orange.
    var BLUE = 1, RED = 2, YELLOW = 4

    window.petriConfig = {
        BLUE: BLUE, RED: RED, YELLOW: YELLOW,
        primaries: [BLUE, RED, YELLOW],

        tick: 0.05,              // seconds in one simulation step
        // A match is four rounds of three phases. Gestures work in every phase; the phase decides what mushrooms do.
        rounds: 4,
        phases: [
            { key: 'grow', time: 14, name: 'Рост', pace: 1.7 },      // truce: hexes pay out drops, free ones are settled
            { key: 'fight', time: 22, name: 'Драка', pace: 0.9 },
            { key: 'mold', time: 9, name: 'Плесень', pace: 0.7 }     // truce again: everybody scrubs
        ],
        siege: 1,                // before this round both mothers sit under a glass bell and nobody can touch them
        length: 180,             // seconds in a match: rounds times the phases
        rush: 45,                // the last round, when everything grows faster

        // Species. hp and hit multiply the number, speed is cells per second, reach is in table units.
        // `beats` is the colour this pure one is strong against; `power` is what a mix can do.
        kinds: {
            1: { name: 'Толстяк', tint: '#2468ff', hp: 1.8, hit: 0.78, speed: 1.2, reach: 0.8, beats: 2, does: 'медленный, очень живучий' },
            2: { name: 'Таран', tint: '#f2301f', hp: 1.1, hit: 1.1, speed: 2.3, reach: 0.8, beats: 4, does: 'самый быстрый, лезет в драку первым' },
            4: { name: 'Плевака', tint: '#ffc917', hp: 1.25, hit: 1.25, speed: 1.7, reach: 2.4, beats: 1, does: 'стреляет издалека' },
            6: { name: 'Бомба', tint: '#ff7a12', hp: 0.9, hit: 0, speed: 2.15, reach: 0.56, power: 'boom', does: 'добегает и взрывается' },
            5: { name: 'Лекарь', tint: '#17b35c', hp: 1, hit: 0.45, speed: 1.45, reach: 2.4, power: 'heal', does: 'лечит своих' },
            3: { name: 'Гипнотизёр', tint: '#a03cf0', hp: 0.9, hit: 0.9, speed: 1.65, reach: 0.8, power: 'charm', does: 'побеждённый встаёт за него' },
            7: { name: 'Радуга', tint: '#ffffff', hp: 0.82, hit: 0.95, speed: 1.75, reach: 0.8, power: 'split', does: 'погибая, рассыпается на троих' }
        },
        counter: 1.9,            // damage of a pure colour against the one it beats

        // --- fighting ---
        // Size and pace: 8 is ordinary, every doubling from there is slower by this power of two and fours are quicker.
        // Newborn twos are clumsy babies, so a good swarm is grown and not just let out.
        nimble: { walk: 0.25, blow: 0.36, from: 4, baby: 0.85 },
        taste: 0.9,              // how much closer a convenient enemy seems
        blow: 0.7,               // seconds between two blows
        bite: 0.22,              // a blow takes this part of the attacker's number
        greed: 1.2,              // how much closer a free hex seems than the rival's mother
        sight: 2.7,              // how far a mushroom notices an enemy
        boom: { radius: 2.5, hit: 1.2 },
        heal: 0.15,              // a healer gives back this part of its own number per blow
        charm: 0.35,             // how much of the beaten one gets up on the other side
        mother: { hp: 200, hit: 2, reach: 2.5 },

        // --- my dish: 2048 ---
        dishSize: 4,
        maxValue: 1024,
        startWith: 5,
        flock: 4,                // up to this number a tap releases everybody of the same number at once
        // The thermostat is the throttle of the dish. Hot: a crowd of small ones very fast, but drops dry up.
        // Cold: slow, but big at once, and the drops are safe. Everything between is mixed in proportion.
        grow: {
            every: [2.25, 0.88],                  // seconds between newborns, cold and hot
            four: [0.62, 0.20],                   // chance that a newborn is a 4 instead of a 2
            eight: [0.30, 0.01],                  // and that it is an 8
            mercy: 0.4,                           // how much faster the side without a single hex grows
            stray: 0.1                            // chance of a colour that does not belong here
        },

        // --- the shared dish: 37 hexes in a big hexagon and a mother behind each flat side ---
        rows: [1, 4, 5, 6, 7, 6, 5, 4, 1],
        bases: [38, 0],
        middle: 19,
        round: 10.3,             // how far from the centre a mushroom may walk
        hex: 1.56,
        bloom: 1.4,              // seconds between blooms of a random hex
        bloomValue: { side: 2, middle: 4 },

        // --- drops: one push of my dish costs one, and they come from hexes ---
        // Every round pays base + share of my hexes; every second hex taken or cleaned pays one at once. A hex is eaten up in `portions` rounds.
        food: { max: 24, start: 12, base: 6, share: 0.4, take: 0.5, portions: 2,
            dry: 0.20 },         // drops lost per second in the greatest heat, none from the middle down
        // On foreign ground a mushroom loses this part of its number every second, on its own hexes it recovers.
        tire: { walk: 0.016, rest: 0.012 },
        // Mold settles where nobody eats or everything is eaten, and creeps to the neighbours. A mushroom scrubs it off
        // and gets a fresh hex. every, grow and clean are seconds, bite is what the scrubbing costs per second.
        mold: { every: 0.45, creep: 0.7, grow: 3, clean: 2.2, bite: 1.2, slow: 0.6, dread: 0.9 },

        // --- barter: two samples, common for both sides: a mutation and a mushroom. The price is paid with mushrooms from the dish ---
        grown: 4,                // smaller ones are babies: they neither pay nor count in a family
        market: { again: 8,   // seconds until a taken sample is replaced; every round brings new ones too
            price: 3, swap: [[16, 0.55], [32, 0.2], [8, 0.25]] },   // number of a bartered mushroom and its chance
        // Mutations stay till the end of the match and stack. `gives` is added to the numbers of the whole side.
        strains: {
            fist: { name: 'Перчатки', does: 'бьют сильнее', gives: { hit: 0.22 } },
            coat: { name: 'Толстая шкура', does: 'терпят больше', gives: { hp: 0.25 } },
            spring: { name: 'Пружинки', does: 'бегают быстрее', gives: { speed: 0.25, blow: 0.08 } },
            spike: { name: 'Шипы', does: 'кто бьёт, тот и колется', gives: { spike: 0.28 } },
            leech: { name: 'Присоски', does: 'лечатся от своих ударов', gives: { leech: 0.35 } },
            bang: { name: 'Вспыльчивость', does: 'побитые взрываются', gives: { bang: 0.35 } },
            twin: { name: 'Близнецы', does: 'каждый третий выходит с двойником', gives: {} },
            heir: { name: 'Наследники', does: 'на месте павшего вырастает малыш', gives: {} },
            broom: { name: 'Метла', does: 'плесень чистят втрое быстрее', gives: { broom: 2 } },
            dew: { name: 'Роса', does: 'на 4 капли больше каждый круг', gives: { dew: 4 } }
        },
        // Several of one species on the table are a family; a few different ones may be a secret set.
        families: {
            1: { need: 3, name: 'Стенка', does: 'терпят больше', gives: { hp: 0.35 } },
            2: { need: 3, name: 'Банда', does: 'лупят чаще', gives: { blow: 0.35 } },
            4: { need: 3, name: 'Залп', does: 'плюют дальше', gives: { reach: 0.9 } },
            6: { need: 2, name: 'Цепная реакция', does: 'взрывы сильнее', gives: { boom: 0.35 } },
            5: { need: 2, name: 'Санчасть', does: 'лечат вдвое лучше', gives: { heal: 1 } },
            3: { need: 2, name: 'Сеанс гипноза', does: 'переманенные встают бодрее', gives: { charm: 0.35 } },
            7: { need: 2, name: 'Парад', does: 'бьют сильнее', gives: { hit: 0.35 } }
        },
        sets: {
            lights: { of: [2, 4, 5], name: 'Светофор', does: 'враги замирают', gives: {}, frost: 2.2 },
            fire: { of: [2, 6, 4], name: 'Костёр', does: 'все бьют сильнее', gives: { hit: 0.25 } },
            sea: { of: [1, 5, 3], name: 'Океан', does: 'все понемногу лечатся', gives: { rest: 0.03 } },
            all: { of: [1, 2, 4, 3, 5, 6], name: 'Вся палитра', does: 'грибной дождь в чашку', gives: {}, rain: 6 }
        },

        // --- vials with mutagen ---
        vial: { first: 14, every: [15, 21], frost: 4, rain: 5 },
        surprises: ['rain', 'double', 'giant', 'clone', 'frost', 'rainbow'],

        // --- the rival: seconds between actions, how full a dish it tolerates, how often it reads the player,
        // and how much slower its dish grows ---
        appetite: [4, 8, 16, 32],                 // from what number it attacks; changes in the course of a match
        levels: [
            { pace: 1.25, full: 12, wits: 0, lag: 1.9 },
            { pace: 0.95, full: 11, wits: 0.3, lag: 1.55 },
            { pace: 0.75, full: 11, wits: 0.6, lag: 1.3 },
            { pace: 0.6, full: 10, wits: 0.8, lag: 1.12 },
            { pace: 0.48, full: 10, wits: 1, lag: 1.06 },
            { pace: 0.38, full: 9, wits: 1, lag: 1 }
        ],

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
