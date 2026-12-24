// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    var BLUE = 1, RED = 2, YELLOW = 4

    window.petriConfig = {
        BLUE: BLUE, RED: RED, YELLOW: YELLOW,
        primaries: [BLUE, RED, YELLOW],

        tick: 0.05,              // seconds in one simulation step
        // A round goes step by step, one thing on the screen at a time. At home everybody has his own steps: a gift (in some rounds),
        // the shop, the dish. Then both sides choose a pool on the shared dish, the fight goes by itself, and the leftovers rot.
        rounds: 7,
        gifts: { rounds: [1, 3, 5], count: 3 },
        // Seconds: the longest fight and how long the winners drink after the last enemy. Then the survivors leap on the rival's mother
        // and take `harm` of what they have more than the rival.
        fight: { time: 24, rout: 6, harm: 0.55 },
        after: { time: 5.2, rot: 3.6 },           // seconds of the last stage and when the leftovers rot in it
        patience: 25,            // in a room: seconds the slower one has after the other is ready

        // Species. The number of a mushroom is its price, its health and its strength at once. hp and hit multiply the number,
        // speed is table units per second, reach is in table units, `row` is where it likes to stand.
        // `star` is the number from which the species shows its `power` (`trick` in a word, `does` in a line); `most` is the biggest one on the shelf, `odds` how often it comes.
        kinds: {
            0: { name: 'Плесень', tint: '#6b7f47', hp: 1.3, hit: 0.8, speed: 0.95, reach: 0.8 },
            5: { name: 'Лекарь', tint: '#17b35c', hp: 1, hit: 0.4, speed: 1.55, reach: 2.6, row: 3, star: 2, most: 4, odds: 13, power: 'heal', trick: 'лечит', does: 'лечит своих, даже больших' },
            3: { name: 'Баюн', tint: '#a03cf0', hp: 1, hit: 0.4, speed: 1.6, reach: 2.3, row: 2, star: 2, most: 4, odds: 12, power: 'sleep', trick: 'усыпляет', does: 'усыпляет любого, даже гиганта' },
            4: { name: 'Плевака', tint: '#ffc917', hp: 0.82, hit: 0.92, speed: 1.7, reach: 2.7, row: 2, star: 4, most: 16, odds: 18, power: 'fan', trick: 'бьёт троих', does: 'плюёт сразу в троих' },
            6: { name: 'Бомба', tint: '#ff7a12', hp: 0.9, hit: 0.9, speed: 2.1, reach: 0.7, row: 1, star: 8, most: 16, odds: 13, power: 'boom', trick: 'взрывается', does: 'взрывается в толпе врагов' },
            1: { name: 'Толстяк', tint: '#2468ff', hp: 1.7, hit: 0.75, speed: 1.4, reach: 0.8, row: 0, star: 8, most: 32, odds: 18, power: 'guard', trick: 'прикрывает', does: 'прикрывает: враги бьют только его' },
            2: { name: 'Боксёр', tint: '#f2301f', hp: 1.1, hit: 1.15, speed: 2.1, reach: 0.8, row: 0, star: 16, most: 32, odds: 18, power: 'sweep', trick: 'вихрь', does: 'раскидывает всех вокруг' },
            7: { name: 'Соня', tint: '#ffffff', hp: 2.1, hit: 2.1, speed: 1.9, reach: 0.9, row: 1, star: 32, most: 32, odds: 8, power: 'wake', trick: 'просыпается', does: 'просыпается и крушит всех' }
        },
        shown: [5, 3, 4, 6, 1, 2, 7],             // the order in the rules: from those who are good at once to those one has to grow

        // --- fighting ---
        // Size and pace: 8 is ordinary, every doubling from there is slower by this power of two and fours are quicker. Twos are clumsy babies.
        nimble: { walk: 0.12, blow: 0.08, from: 4, baby: 0.85 },
        might: 0.08,             // every doubling above 2 adds this part to the blow and to the skin
        blow: 0.7,               // seconds between two blows
        bite: 0.46,              // a blow takes this part of the attacker's number
        strong: 0.24,            // a blow that takes this part of a victim sends it head over heels
        sight: 2.7,              // how far a mushroom notices an enemy
        heal: { part: 0.055, least: 0.6, far: 3.0 },     // a healer gives back this part of the FRIEND's number per blow
        sleep: { time: 1.1, awake: 1.7 },                // seconds a lulled one sleeps and how long nobody can lull it again
        fan: { more: 2, part: 0.3 },                     // a spitter hits so many others too, with this part of a blow
        boom: { radius: 2.4, hit: 1.15 },
        guard: { far: 3.4, skin: 1.25 },                 // rivals so near to a guard strike only him; his skin is thicker
        sweep: { radius: 1.9, part: 0.7 },
        mother: 100,             // health of a mother

        // --- my dish: sixteen places. Two equal mushrooms fuse when I say so ---
        dishSize: 4,
        maxValue: 2048,
        // Every mushroom warms the dish. While there are no more than `cozy`, it is fine: `clean` rotten places get clean every round.
        // Every one above that costs a place: after the fight mold takes it. When no place is free, mold takes the smallest mushroom.
        cozy: 8, clean: 2,

        // --- the shelf: five by chance, buy as many as the drops allow, the rest wait ---
        shelf: 5,
        shake: 1,                // drops for five new ones
        odds: [{ 2: 0.75, 4: 0.25 }, { 2: 0.6, 4: 0.32, 8: 0.08 }, { 2: 0.45, 4: 0.37, 8: 0.18 }, { 2: 0.35, 4: 0.35, 8: 0.24, 16: 0.06 }, { 2: 0.28, 4: 0.3, 8: 0.28, 16: 0.14 }, { 2: 0.22, 4: 0.26, 8: 0.3, 16: 0.22 }, { 2: 0.2, 4: 0.22, 8: 0.28, 16: 0.22, 32: 0.08 }],
        // Drops: at the start, every round (and more with every round), for the beaten side.
        drops: { start: 14, round: 6, more: 2, tears: 4, tearsMore: 2 },
        // On the shared dish the thick ones stand in front, healers behind, in rows by species.
        front: { gap: 1.75, step: 1.05, first: 6.3 },

        // --- the shared dish: 37 hexes in a big hexagon and a mother behind each flat side ---
        rows: [1, 4, 5, 6, 7, 6, 5, 4, 1],
        bases: [38, 0],
        middle: 19,
        round: 10.3,             // how far from the centre a mushroom may walk
        hex: 1.56,
        // Four pools of broth in a diamond: a small one in front of each side and two rich ones in the middle, on the left and on the right.
        // The number is how many drops are in it. Whoever stands in a pool drinks `sip` drops a second, but only while no rival stands there.
        // After `rot` seconds of a fight what is left gets up as a lump of mold with the same number.
        pools: { near: { z: 3.6, food: 3, more: 1 }, rich: { x: 4.7, total: 13, more: 5, least: 0.3 }, radius: 1.95, sip: 0.24, crowd: 6, rot: 12, taste: 5, merge: 2.6 },
        // Mold crawls to the nearest pool or mushroom, drinks and grows. Beaten, it turns into a pool with `back` of its number.
        // Two lumps closer than `merge` are one. Whatever is alive after a fight bites both mothers with `harm` of its number.
        mold: { might: 1.5, back: 0.7, harm: 0.2, sip: 0.8, merge: 3.2 },
        // The squad runs to the chosen pool so much quicker. `near` is how close counts as having come.
        call: { speed: 1.5, near: 2.4 },

        // Gifts: mutations that stay till the end of the match and stack. `brief` stands under the flask, `gives` is added to the numbers of the whole side.
        strains: {
            fist: { name: 'Перчатки', brief: 'бьют сильнее', does: 'все бьют сильнее', gives: { hit: 0.16 } },
            coat: { name: 'Шкура', brief: 'терпят больше', does: 'все терпят больше', gives: { hp: 0.18 } },
            spring: { name: 'Пружинки', brief: 'бегут быстрее', does: 'все бегают быстрее', gives: { speed: 0.25, blow: 0.08 } },
            spike: { name: 'Шипы', brief: 'колются', does: 'кто бьёт, тот колется', gives: { spike: 0.22 } },
            leech: { name: 'Присоски', brief: 'лечатся ударом', does: 'лечатся ударами', gives: { leech: 0.24 } },
            bang: { name: 'Запал', brief: 'взрыв напоследок', does: 'побитые взрываются', gives: { bang: 0.3 } },
            twin: { name: 'Близнецы', brief: 'двойники', does: 'каждый третий с двойником', gives: {} },
            heir: { name: 'Потомки', brief: 'малыш за павшего', does: 'павших сменяют малыши', gives: {} },
            broom: { name: 'Метла', brief: 'метёт плесень', does: 'плесень бьют втрое', gives: { broom: 2 } },
            dew: { name: 'Роса', brief: '+4 капли в круг', does: 'каждый круг ещё 4 капли', gives: {} }
        },
        dew: 4,

        // --- the rival: seconds between actions, how often it thinks before it chooses, and its share of drops ---
        levels: [
            { pace: 0.9, wits: 0, drops: 0.65 },
            { pace: 0.8, wits: 0.3, drops: 0.8 },
            { pace: 0.7, wits: 0.55, drops: 0.9 },
            { pace: 0.6, wits: 0.8, drops: 1 },
            { pace: 0.5, wits: 1, drops: 1 },
            { pace: 0.45, wits: 1, drops: 1.2 }
        ],

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
