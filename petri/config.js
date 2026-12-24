// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. Fusing joins the bits, exactly like paints: 2 | 4 is orange.
    var BLUE = 1, RED = 2, YELLOW = 4

    window.petriConfig = {
        BLUE: BLUE, RED: RED, YELLOW: YELLOW,
        primaries: [BLUE, RED, YELLOW],

        tick: 0.05,              // seconds in one simulation step
        // A match is four rounds of three stages. Growth has no clock: it lasts as long as there are drops.
        rounds: 4,
        stages: { grow: 'Рост', fight: 'Драка', mold: 'Плесень' },
        // Seconds: the longest fight; how long the winners tidy up after the last enemy. Then every survivor leaps on the
        // rival's mother and takes `harm` of its number from her. `duty` is how much farther a hex seems while enemies live.
        fight: { time: 24, rout: 3.6, harm: 0.5, duty: 3 },
        after: { time: 6.4, harvest: 3.2 },       // seconds of the mold stage and when the harvest comes in it
        patience: 25,            // in a room: seconds the slower one has after the other is ready

        // Species. hp and hit multiply the number, speed is cells per second, reach is in table units.
        // `beats` is the colour this pure one is strong against; `power` is what a mix can do.
        kinds: {
            1: { name: 'Толстяк', tint: '#2468ff', hp: 1.8, hit: 0.78, speed: 1.2, reach: 0.8, beats: 2, does: 'медленный, очень живучий' },
            2: { name: 'Боксёр', tint: '#f2301f', hp: 1.1, hit: 1.1, speed: 2.3, reach: 0.8, beats: 4, does: 'самый быстрый, лезет в драку первым' },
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
        nimble: { walk: 0.16, blow: 0.10, from: 4, baby: 0.7 },
        might: 0.20,             // every doubling above 4 adds this part to the blow and to the skin: fusing pays off
        taste: 0.9,              // how much closer a convenient enemy seems
        blow: 0.7,               // seconds between two blows
        bite: 0.36,              // a blow takes this part of the attacker's number
        sight: 2.7,              // how far a mushroom notices an enemy
        boom: { radius: 2.5, hit: 1.2 },
        heal: 0.15,              // a healer gives back this part of its own number per blow
        charm: 0.35,             // how much of the beaten one gets up on the other side
        mother: 100,             // health of a mother

        // --- my dish: 2048 ---
        dishSize: 4,
        maxValue: 1024,
        startWith: 4,
        // Nothing grows by itself. A push costs a drop and brings three spores to choose from; the chosen one lands on a marked cell.
        // The thermostat is the speed of growth. Cold: every second push, but big. Hot: two at once, but small.
        offers: 3,
        rare: 0.10,              // chance that an offered mushroom is a ready mix
        climate: [
            { key: 'cold', name: 'Холод', does: 'растут через раз, зато крупные', count: 1, wait: 1, odds: { 4: 0.2, 8: 0.8 } },
            { key: 'warm', name: 'Тепло', does: 'растут по одному', count: 1, wait: 0, odds: { 2: 0.45, 4: 0.55 } },
            { key: 'hot', name: 'Жара', does: 'растут по двое, но мелкие', count: 2, wait: 0, odds: { 2: 1 } }
        ],
        // The whole dish goes to the fight in the order it stands in: the upper row is the front one.
        front: { gap: 1.6, step: 1.6, first: 2.3 },

        // --- the shared dish: 37 hexes in a big hexagon and a mother behind each flat side ---
        rows: [1, 4, 5, 6, 7, 6, 5, 4, 1],
        bases: [38, 0],
        middle: 19,
        round: 10.3,             // how far from the centre a mushroom may walk
        hex: 1.56,

        // --- drops: a push costs one. After a fight one colour is drawn, as in Catan: every own hex of it pays a drop ---
        food: { max: 24, start: 9, base: 7, portions: 2, tears: 4 },   // a hex is eaten up in `portions` harvests; a mother cries a drop for every 4 points of harm
        // Mold settles after a fight where nobody eats or everything is eaten, and creeps to the neighbours. A mushroom scrubs
        // it off and gets a fresh hex. every, grow and clean are seconds, bite is what the scrubbing costs per second.
        mold: { spores: [4, 5, 6, 7], every: 0.36, creep: 0.7, grow: 2.4, clean: 1.6, bite: 1.0, slow: 0.6, dread: 0.9 },

        // --- a gift before every round but the first: one of two mutations or an exchange ---
        grown: 4,                // smaller ones are babies: they do not pay in an exchange
        price: 3, swap: [[32, 0.6], [64, 0.4]],   // mushrooms paid in an exchange, the number received and its chance
        // Mutations stay till the end of the match and stack. `gives` is added to the numbers of the whole side.
        strains: {
            fist: { name: 'Перчатки', does: 'бьют сильнее', gives: { hit: 0.22 } },
            coat: { name: 'Толстая шкура', does: 'терпят больше', gives: { hp: 0.25 } },
            spring: { name: 'Пружинки', does: 'бегают быстрее', gives: { speed: 0.25, blow: 0.08 } },
            spike: { name: 'Шипы', does: 'кто бьёт, тот и колется', gives: { spike: 0.28 } },
            leech: { name: 'Присоски', does: 'лечатся от своих ударов', gives: { leech: 0.35 } },
            bang: { name: 'Запал', does: 'побитые взрываются', gives: { bang: 0.35 } },
            twin: { name: 'Близнецы', does: 'каждый третий с двойником', gives: {} },
            heir: { name: 'Наследники', does: 'павших сменяют малыши', gives: {} },
            broom: { name: 'Метла', does: 'плесень чистят втрое быстрее', gives: { broom: 2 } },
            dew: { name: 'Роса', does: '+3 капли каждый круг', gives: { dew: 3 } }
        },
        // Classes, as in auto chess: every primary colour is one. A pure mushroom gives its class the whole number, a mix shares it
        // between its colours: an orange 16 is 8 red and 8 yellow. The sum in the dish decides the step, `gives` works for
        // everybody who has this colour. So fusing never costs a step, and what to pick is a decision.
        steps: [16, 48, 112],
        classes: {
            2: { name: 'Боксёры', does: 'лупят чаще', gives: [{ blow: 0.3 }, { blow: 0.7 }, { blow: 1.2 }] },
            1: { name: 'Толстяки', does: 'терпят больше', gives: [{ hp: 0.3 }, { hp: 0.7 }, { hp: 1.2 }] },
            4: { name: 'Плеваки', does: 'бьют сильнее и дальше', gives: [{ hit: 0.3, reach: 0.4 }, { hit: 0.7, reach: 0.8 }, { hit: 1.2, reach: 1.2 }] }
        },
        // A few different species of 8 and more in one dish are a secret set; it works through the next fight.
        member: 8,
        sets: {
            lights: { of: [2, 4, 5], name: 'Светофор', does: 'враги замирают', gives: {}, frost: 2.2 },
            fire: { of: [2, 6, 4], name: 'Костёр', does: 'все бьют сильнее', gives: { hit: 0.25 } },
            sea: { of: [1, 5, 3], name: 'Океан', does: 'все понемногу лечатся', gives: { rest: 0.03 } },
            all: { of: [1, 2, 4, 3, 5, 6], name: 'Вся палитра', does: 'грибной дождь на поле', gives: {}, rain: 6 }
        },

        // --- vials: one with mutagen falls on the field in every fight, one with ice every side throws itself ---
        vial: { first: [3, 6], frost: 3, rain: 5 },
        ice: { radius: 2.4, frost: 1.9, fly: 0.35 },
        surprises: ['rain', 'double', 'giant', 'clone', 'frost', 'rainbow'],

        // --- the rival: seconds between actions, how often it thinks before it chooses, and its share of drops ---
        levels: [
            { pace: 1.2, wits: 0, drops: 0.6 },
            { pace: 1.0, wits: 0.3, drops: 0.75 },
            { pace: 0.85, wits: 0.55, drops: 0.88 },
            { pace: 0.7, wits: 0.8, drops: 0.96 },
            { pace: 0.6, wits: 1, drops: 1 },
            { pace: 0.5, wits: 1, drops: 1.1 }
        ],

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
