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
        moves: 5,
        opening: [3, 7],         // moves of both scientists in the first round: whoever starts later gets more

        // --- my dish: 2048 ---
        dishSize: 4,
        // Cumulative % and the number of a newborn, for every mark: cold ones are rare but big, hot ones are many but small.
        odds: [[[55, 2], [90, 4], [100, 8]], [[70, 2], [95, 4], [100, 8]], [[95, 2], [100, 4]]],
        // Newborns after every push at every mark of the own thermostat: +1, +2, +3. Fusions are pure 2048 and give nothing else.
        // A hot dish that is too full at the end of the turn loses its biggest mushrooms.
        grow: [1, 2, 3],
        crowd: 7,                // from eight on a hot dish is half full and too tight
        spoil: 5,                // how many of the biggest ones go bad otherwise
        maxValue: 512,

        // --- shared dish: 11 free cells between two mothers, tall and narrow so that a phone shows it big ---
        rows: [3, 2, 3, 2, 3],   // cells in every row
        bases: [11, 1],          // where the mothers sit
        hex: 1.56,               // centre to corner
        squad: 3,                // mushrooms that fit on one cell; their numbers add up
        goal: 6,                 // whoever takes so many cells first wins; mold too
        maxRounds: 12,           // then whoever has more cells
        // Nutrients are laid out once. The number grows with the distance from the closest mother.
        needs: [[16, 20, 24], [40, 44, 48]],

        // --- mold starts in the middle and always takes the neighbour with the smallest number ---
        moldStart: 24,
        pace: [0, 1, 2],         // cells after every turn at every mark of the shared thermostat
        moldFrom: 3,             // it wakes up in this round: time to settle down
        moldLimit: 7,            // with so many cells mold beats both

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
