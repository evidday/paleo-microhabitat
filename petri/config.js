// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. A mushroom never changes its colour; the bits only say which drops it costs: 2 | 4 is orange, a red drop and a yellow one.
    var BLUE = 1, RED = 2, YELLOW = 4

    window.petriConfig = {
        BLUE: BLUE, RED: RED, YELLOW: YELLOW,
        primaries: [BLUE, RED, YELLOW],

        tick: 0.05,              // seconds in one simulation step
        // A round is three stages. My dish has no clock: it lasts as long as one likes.
        rounds: 7,
        stages: { grow: 'Чашка', fight: 'Драка', mold: 'Протухло' },
        // Seconds: the longest fight and how long the winners eat after the last enemy. Then the survivors leap on the rival's mother
        // and take `harm` of what they have more than the rival.
        fight: { time: 24, rout: 5, harm: 0.4 },
        after: { time: 5, rot: 3.4 },             // seconds of the last stage and when the leftovers rot in it
        patience: 25,            // in a room: seconds the slower one has after the other is ready

        // Species. hp and hit multiply the number, speed is table units per second, reach is in table units,
        // `row` is where it likes to stand, `power` is what a mushroom of two colours can do.
        kinds: {
            0: { name: 'Плесень', tint: '#6b7f47', hp: 1, hit: 0.8, speed: 0.75, reach: 0.8, does: 'ползёт на еду и кусается' },
            1: { name: 'Толстяк', whom: 'Толстяка', tint: '#2468ff', hp: 1.8, hit: 0.78, speed: 1.3, reach: 0.8, row: 0, does: 'держит удар' },
            2: { name: 'Боксёр', whom: 'Боксёра', tint: '#f2301f', hp: 1.1, hit: 1.15, speed: 2.2, reach: 0.8, row: 0, does: 'быстрый, бьёт больно' },
            4: { name: 'Плевака', whom: 'Плеваку', tint: '#ffc917', hp: 1, hit: 1.12, speed: 1.7, reach: 2.6, row: 2, does: 'стреляет издалека' },
            6: { name: 'Бомба', whom: 'Бомбу', tint: '#ff7a12', hp: 0.9, hit: 0, speed: 2.15, reach: 0.56, row: 1, power: 'boom', does: 'взрывается в толпе' },
            5: { name: 'Лекарь', whom: 'Лекаря', tint: '#17b35c', hp: 1, hit: 0.45, speed: 1.45, reach: 2.6, row: 2, power: 'heal', does: 'лечит своих' },
            3: { name: 'Гипнотизёр', whom: 'Гипнотизёра', tint: '#a03cf0', hp: 1, hit: 1, speed: 1.65, reach: 0.8, row: 1, power: 'charm', does: 'побитый встаёт за нас' },
            7: { name: 'Радуга', whom: 'Радугу', tint: '#ffffff', hp: 0.82, hit: 0.95, speed: 1.75, reach: 0.8, row: 1, power: 'split', does: 'погибая, рассыпается на троих' }
        },

        // --- fighting ---
        // Size and pace: 8 is ordinary, every doubling from there is slower by this power of two and fours are quicker. Twos are clumsy babies.
        nimble: { walk: 0.16, blow: 0.10, from: 4, baby: 0.75 },
        might: 0.20,             // every doubling above 4 adds this part to the blow and to the skin: fusing pays off
        blow: 0.7,               // seconds between two blows
        bite: 0.36,              // a blow takes this part of the attacker's number
        strong: 0.24,            // a blow that takes this part of a victim sends it head over heels
        sight: 2.7,              // how far a mushroom notices an enemy
        boom: { radius: 2.5, hit: 1.2 },
        heal: 0.15,              // a healer gives back this part of its own number per blow
        charm: 0.45,             // how much of the beaten one gets up on the other side
        mother: 100,             // health of a mother

        // --- my dish: nine places. Two equal mushrooms, the same colour and the same number, fuse by themselves into one twice as big ---
        dishSize: 3,
        maxValue: 2048,
        startWith: 2,            // the number of the first three, one of every colour
        // Three to poke. After every poke three new ones come, all by chance.
        offers: 3,
        mix: 0.30,               // chance that an offered mushroom costs two drops; it comes a size bigger
        flask: 0.11,             // chance of a flask with a mutation instead of a mushroom, from the second round on
        odds: [{ 2: 0.7, 4: 0.3 }, { 2: 0.5, 4: 0.4, 8: 0.1 }, { 2: 0.3, 4: 0.5, 8: 0.2 }, { 4: 0.6, 8: 0.3, 16: 0.1 }, { 4: 0.3, 8: 0.5, 16: 0.2 }, { 8: 0.65, 16: 0.35 }, { 8: 0.4, 16: 0.5, 32: 0.1 }],
        // Drops of three colours. A mushroom costs a drop of its own colour, one of two colours costs both.
        drops: { start: 2, round: 1, tears: 1, max: 8 },   // of every colour: at the start, every round, for the beaten side; the most one can keep
        // The dish goes to the fight in the order it stands in: the upper row is the front one.
        front: { gap: 2.0, step: 1.9, first: 3.2 },

        // --- the shared dish: 37 hexes in a big hexagon and a mother behind each flat side ---
        rows: [1, 4, 5, 6, 7, 6, 5, 4, 1],
        bases: [38, 0],
        middle: 19,
        round: 10.3,             // how far from the centre a mushroom may walk
        hex: 1.56,
        // Coloured food grows in mirrored pairs of hexes: `pairs` before a fight and `later` more in it, one after another. Whoever stands on it eats it up in `chew` seconds and gets a drop of its colour.
        // It lies for `life` seconds of a fight, then goes bad. `smell` is how far a mushroom finds food without a lamp, `taste` is how much nearer than an enemy it seems.
        food: { pairs: 5, later: 3, first: 2.5, every: 3, chew: 1, life: [7, 18], smell: 2.4, taste: 1 },
        // Bad food gets up as a lump of mold of this number, crawls to other food and bites. It gets up again in every fight until it is beaten.
        // A beaten lump gives its food back. If mold holds `limit` hexes after a fight, it has won.
        mold: { size: [4, 8, 8, 16, 16, 32, 32], limit: 18, grow: 1.6, chew: 1.4 },

        // --- temperature: a lamp and a flask of ice ---
        // Where my lamp shines it is warm: my mushrooms run there, and in the light they walk and strike faster.
        // `near` is how close to the lamp counts as having come.
        lamp: { radius: 4.6, speed: 1.45, blow: 1.35, near: 3 },
        ice: { radius: 2.8, frost: 2, fly: 0.35 },

        // Mutations stay till the end of the match and stack. `gives` is added to the numbers of the whole side.
        // A flask costs a drop of every colour.
        strains: {
            fist: { name: 'Перчатки', does: 'все бьют сильнее', gives: { hit: 0.18 } },
            coat: { name: 'Толстая шкура', does: 'все терпят больше', gives: { hp: 0.2 } },
            spring: { name: 'Пружинки', does: 'все бегают быстрее', gives: { speed: 0.2, blow: 0.08 } },
            spike: { name: 'Шипы', does: 'кто бьёт, тот колется', gives: { spike: 0.24 } },
            leech: { name: 'Присоски', does: 'лечатся ударами', gives: { leech: 0.28 } },
            bang: { name: 'Запал', does: 'побитые взрываются', gives: { bang: 0.3 } },
            twin: { name: 'Близнецы', does: 'каждый третий с двойником', gives: {} },
            heir: { name: 'Наследники', does: 'павших сменяют малыши', gives: {} },
            broom: { name: 'Метла', does: 'плесень бьют втрое', gives: { broom: 2 } },
            dew: { name: 'Роса', does: 'каждый круг ещё по капле', gives: {} }
        },

        // --- a vial with mutagen falls on the field in every fight: whoever comes first gets a surprise ---
        vial: { first: [4, 7], frost: 3, rain: 4 },
        surprises: ['rain', 'double', 'giant', 'clone', 'frost', 'rainbow'],

        // --- the rival: seconds between actions, how often it thinks before it chooses, and its share of drops ---
        levels: [
            { pace: 1.3, wits: 0, drops: 0.6 },
            { pace: 1.1, wits: 0.3, drops: 0.75 },
            { pace: 0.95, wits: 0.55, drops: 0.9 },
            { pace: 0.8, wits: 0.8, drops: 1 },
            { pace: 0.7, wits: 1, drops: 1 },
            { pace: 0.6, wits: 1, drops: 1.2 }
        ],

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
