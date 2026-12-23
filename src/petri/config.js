// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. Fusing joins the bits, exactly like paints: 2 | 4 is orange.
    var BLUE = 1, RED = 2, YELLOW = 4

    window.petriConfig = {
        BLUE: BLUE, RED: RED, YELLOW: YELLOW,
        primaries: [BLUE, RED, YELLOW],

        tick: 0.05,              // seconds in one simulation step
        length: 150,             // seconds in a match
        rush: 30,                // the last seconds, when everything grows twice as fast

        // Species. hp and hit multiply the number, speed is cells per second, reach is in table units.
        // `beats` is the colour this pure one is strong against; `power` is what a mix can do.
        kinds: {
            1: { name: 'Толстяк', tint: '#2468ff', hp: 1.65, hit: 0.78, speed: 0.95, reach: 0.8, beats: 2, does: 'медленный, очень живучий' },
            2: { name: 'Таран', tint: '#f2301f', hp: 1.1, hit: 1.25, speed: 1.85, reach: 0.8, beats: 4, does: 'быстрый, больно бьёт' },
            4: { name: 'Плевака', tint: '#ffc917', hp: 0.75, hit: 0.8, speed: 1.2, reach: 2.4, beats: 1, does: 'стреляет издалека' },
            6: { name: 'Бомба', tint: '#ff7a12', hp: 0.9, hit: 0, speed: 1.7, reach: 0.8, power: 'boom', does: 'добегает и взрывается' },
            5: { name: 'Лекарь', tint: '#17b35c', hp: 1, hit: 0.45, speed: 1.15, reach: 2.4, power: 'heal', does: 'лечит своих' },
            3: { name: 'Гипнотизёр', tint: '#a03cf0', hp: 0.9, hit: 0.9, speed: 1.3, reach: 0.8, power: 'charm', does: 'побеждённый встаёт за него' },
            7: { name: 'Радуга', tint: '#ffffff', hp: 0.82, hit: 0.95, speed: 1.4, reach: 0.8, power: 'split', does: 'погибая, рассыпается на троих' }
        },
        counter: 2.2,            // damage of a pure colour against the one it beats

        // --- fighting ---
        // Size and pace: 8 is ordinary, every doubling from there is slower by this power of two and fours are quicker.
        // Newborn twos are clumsy babies, so a good swarm is grown and not just let out.
        nimble: { walk: 0.25, blow: 0.36, from: 4, baby: 0.85 },
        taste: 0.9,              // how much closer a convenient enemy seems
        blow: 0.7,               // seconds between two blows
        bite: 0.22,              // a blow takes this part of the attacker's number
        greed: 1.2,              // how much closer a free hex seems than the rival's mother
        sight: 2.7,              // how far a mushroom notices an enemy
        boom: { radius: 1.9, hit: 1.15 },
        heal: 0.15,              // a healer gives back this part of its own number per blow
        charm: 0.35,             // how much of the beaten one gets up on the other side
        mother: { hp: 140, hit: 2, reach: 2.5 },

        // --- my dish: 2048 ---
        dishSize: 4,
        maxValue: 1024,
        startWith: 5,
        flock: 4,                // up to this number a tap releases everybody of the same number at once
        // Growth at both ends of the thermostat; everything between is mixed in proportion.
        grow: {
            every: [1.9, 0.92],                   // seconds between newborns, cold and hot
            four: [0.8, 0.12],                    // chance that a newborn is a 4 instead of a 2
            lucky: 0.04,                          // chance of an 8 at any temperature
            mercy: 0.4,                           // how much faster the side without a single hex grows
            stray: 0.1                            // chance of a colour that does not belong here
        },

        // --- the shared dish: 13 hexes, two of them hold the mothers ---
        rows: [3, 2, 3, 2, 3],
        bases: [11, 1],
        middle: 6,
        hex: 1.56,
        bloom: 2.1,              // seconds between blooms of a random hex
        bloomValue: { side: 2, middle: 4 },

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
