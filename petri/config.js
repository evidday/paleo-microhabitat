// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. A colour is a temperature and nothing else; a grey newborn has no bits.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT],

        // --- temperature, three marks on both thermostats ---
        degrees: [10, 25, 40],
        strains: [SHIELD, SPIT, BRAWL],       // the colour of each mark
        double: 2,               // the colour of the shared dish counts twice, in attack and in defence

        // --- moves: the only currency. A push, a turn of a thermostat and a planting cost one each ---
        moves: 4,
        opening: [2, 7],         // moves of both scientists in the first round: whoever starts later gets more

        // --- my dish: 2048 ---
        dishSize: 4,
        odds: [[70, 2], [95, 4], [100, 8]],   // cumulative % and the number of the mushroom that sprouts after a push
        sprouts: 1,              // newborns after every push
        spores: 2,               // and for every fusion in it: this is why good pushes matter
        maxValue: 512,

        // --- shared dish: 17 free cells between two mothers ---
        hex: 1.56,               // centre to corner
        squad: 3,                // mushrooms that fit on one cell; their numbers add up
        goal: 8,                 // whoever takes so many cells first wins; mold too
        maxRounds: 12,           // then whoever has more cells
        // Nutrients are laid out once. The number grows with the distance from the closest mother.
        needs: [[20, 24, 28], [56, 64, 72], [96, 112, 128]],

        // --- mold starts in the middle and always takes the neighbour with the smallest number ---
        moldStart: 64,
        pace: [0, 1, 2],         // cells after every turn at every mark of the shared thermostat
        moldLimit: 8,            // the same number as for the players

        battle: {
            radius: 4.6, step: 0.1, maxTime: 5, pause: 0.45, reach: 0.8, spitRange: 2.9, speed: 2.2,
            hit: 0.27, maxSquad: 7
        },

        // One palette for both players: blue is cold, yellow is warm, red is hot. Sides differ by light and dark.
        palette: { 1: '#2468ff', 2: '#f2301f', 4: '#ffc917', 8: '#14b866' },
        broth: '#f0c98a', rot: '#5f8f2a',

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
