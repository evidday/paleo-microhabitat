// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. A colour shows how big the number is, like in 2048, and means nothing else.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT],

        // --- temperature, three marks on both thermostats ---
        degrees: [10, 25, 40],

        // --- moves: the only currency. A push and a planting cost one each, the thermostat is free ---
        moves: 5,
        opening: [3, 5],         // moves of both scientists in the first round: whoever starts later gets more

        // --- my dish: 2048 ---
        dishSize: 4,
        odds: [[70, 2], [95, 4], [100, 8]],   // cumulative % and the number of a newborn
        // The colour of every number; bigger ones wear two and three colours at once.
        hues: { 2: 0, 4: SHIELD, 8: SPIT, 16: BRAWL, 32: SPIT | BRAWL, 64: SHIELD | SPIT | BRAWL },
        // Newborns after every push at every mark of the own thermostat: +1, +2, +3. Fusions are pure 2048 and give nothing else.
        grow: [1, 2, 3],
        room: 7,                 // so many live through the end of a turn; the rest go bad, the biggest first
        maxValue: 512,

        // --- shared dish: 11 free cells between two mothers, tall and narrow so that a phone shows it big ---
        rows: [3, 2, 3, 2, 3],   // cells in every row
        bases: [11, 1],          // where the mothers sit
        hex: 1.56,               // centre to corner
        squad: 3,                // mushrooms that fit on one cell; their numbers add up
        rich: [5, 6, 7],         // the cells of the middle row...
        prize: 3,                // ...count as so many
        goal: 9,                 // whoever holds so much land first wins; the same number for mold
        maxRounds: 12,           // then whoever has more cells
        // Nutrients are laid out once. The number grows with the distance from the closest mother.
        needs: [[8, 12, 16, 24, 32], [24, 28, 32]],

        // --- mold starts in the middle and always takes the neighbour with the smallest number ---
        moldStart: 28,
        steam: 4,                // a round is hot or cold when its pushes lean so far from the middle mark
        pace: [0, 1, 2],         // cells after every round at every mark of the shared thermostat
        moldFrom: 1,             // the first round when it moves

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
