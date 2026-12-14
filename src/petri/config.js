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
        opening: [2, 6],         // moves of both scientists in the first round: whoever starts later gets more

        // --- my dish: 2048 ---
        dishSize: 4,
        // Cumulative % and the number of a newborn, for every mark: cold ones are rare but big, hot ones are many but small.
        odds: [[[40, 2], [80, 4], [100, 8]], [[70, 2], [95, 4], [100, 8]], [[95, 2], [100, 4]]],
        // Growth at every mark of the own thermostat: newborns after a push and for every fusion in it.
        // Cold: nothing sprouts by itself. Heat: a lot, but at the end of the turn a hot dish that is too full loses its biggest mushrooms.
        grow: [[1, 1], [3, 1], [3, 2]],
        crowd: 8,                // a hot dish may hold so many: a half
        spoil: 4,                // how many of the biggest ones go bad otherwise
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
        moldFrom: 3,             // it wakes up in this round: time to settle down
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
