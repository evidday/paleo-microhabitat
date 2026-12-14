// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Class bits. A hybrid mushroom simply has several bits set.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT],

        // --- my dish: roll and merge ---
        dishSize: 4,
        rollSize: 3,             // mushrooms per roll
        odds: [[70, 2], [95, 4], [100, 8]],   // cumulative % and the number that falls
        hybridAt: 32,            // different colours fuse only from this number up
        maxValue: 512,

        // --- temperature, three marks on every thermostat ---
        degrees: [10, 25, 40],
        strains: [SHIELD, SPIT, BRAWL],       // which strain loves which mark
        favour: 55,              // % chance that the loved strain sprouts; the other two share the rest
        // The shared dish lives faster when it is warm: drops per puddle change, and so does the speed of mold.
        yield: [-1, 0, 1],
        pace: [0, 1, 2],

        // --- rolls (golden spores): the only currency ---
        startRolls: 4, secondPlayerBonus: 2,   // the second scientist starts later, so gets a head start
        income: 2,               // every turn
        landPerRoll: 4,          // every four own cells add one more roll per turn

        // --- shared dish: 17 free cells between two mothers, like an island in Catan ---
        hex: 1.56,               // centre to corner
        squad: 3,                // mushrooms that fit on one cell; their numbers add up
        throws: 2,               // actions per turn: plant a colony or move the shared thermostat one mark
        goal: 30,                // a mother this big wins
        // Every puddle of nutrients carries a number to collect. The list of numbers moves on every `step` rounds.
        needs: [[4, 6, 8, 10], [8, 10, 12, 14, 16], [12, 14, 18, 20, 22], [18, 20, 24, 26, 28]],
        step: 3,
        kinds: ['grow', 'grow', 'rolls'],   // equal chances
        portion: 8,              // one drop for every 8 points of the number, rounded up
        rollBonus: 1,            // golden spores come with one drop more
        exact: 2,                // an exact sum multiplies the portion
        salad: 1,                // three different colours on a cell add this many rolls
        first: 3,                // puddles on each half at the start
        drip: 2,                 // puddles that fall on each half every round
        fresh: 3,                // rounds before an uneaten puddle rots into mold
        moldLimit: 8,            // with this many cells mold wins
        creep: 2,                // one new cell per round for every two moldy ones
        cleanGrow: 2,            // beating mold feeds the mother too
        maxRounds: 30,

        battle: {
            radius: 4.6, step: 0.1, maxTime: 5, pause: 0.45, reach: 0.8, spitRange: 2.9, speed: 2.2,
            hit: 0.27, maxSquad: 7
        },

        // Warm colony (you) against cool colony (rival): hue tells the side, shape tells the class.
        palette: [
            { 1: '#ffc917', 2: '#f2301f', 4: '#ff4bb0', 8: '#ff8a12', grey: '#a9aeac', name: 'Тёплая колония' },
            { 1: '#17bfe6', 2: '#5a35f0', 4: '#2468ff', 8: '#14b866', grey: '#a9aeac', name: 'Холодная колония' }
        ],

        // Nutrients: green broth feeds the mother, golden spores are rolls. Neither colour belongs to a colony.
        broth: '#7fd600', spores: '#ffb51f',

        names: { 0: 'Гриб', 1: 'Панцирь', 2: 'Задира', 4: 'Плевун', 3: 'Таран', 5: 'Бастион', 6: 'Берсерк' },
        chimera: 'Химера',
        latin: { 1: 'Bronius tverdus', 2: 'Zadirus vulgaris', 4: 'Plevatus maximus' },
        doctors: ['Рыжиков', 'Синявкин']
    }
})()
