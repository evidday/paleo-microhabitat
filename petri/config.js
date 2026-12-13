// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Class bits. A hybrid mushroom simply has several bits set.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT],
        // Trumps: an attacker of the right colour beats an equal number. Any other colour must be twice as big.
        beats: { 1: BRAWL, 2: SPIT, 4: SHIELD },

        // --- dish: roll and merge ---
        dishSize: 4,
        rollSize: 3,             // mushrooms per roll
        cheapRolls: 3,           // the price grows by one bead after every three rolls of a turn
        odds: [[70, 2], [95, 4], [100, 8]],   // cumulative % and the number that falls
        hybridAt: 32,            // different colours fuse only from this number up
        maxValue: 512,

        // --- beads: the only currency, they buy rolls ---
        startBeads: 6, secondPlayerBonus: 3,
        income: 3,               // every turn

        // --- table: three places, each pays its holder at the start of the holder's turn ---
        places: [
            { kind: 'beads', amount: 6, x: -4.45, z: -0.7 },
            { kind: 'bite', amount: 3, x: 0, z: -0.7 },      // hearts of the rival mother
            { kind: 'gift', amount: 16, x: 4.45, z: -0.7 }    // a mushroom of this number falls into the dish
        ],
        plants: 1,               // mushrooms a colony may send to the table per turn: choosing one place means skipping the others
        mother: 5.1,             // distance of the mothers from the centre
        hearts: 18,
        maxRounds: 25,

        battle: {
            radius: 4.6, step: 0.1, maxTime: 5, pause: 0.45, reach: 0.8, spitRange: 2.9, speed: 2.2,
            hit: 0.27, maxSquad: 7
        },

        // Warm colony (you) against cool colony (rival): hue tells the side, shape tells the class.
        palette: [
            { 1: '#ffc917', 2: '#f2301f', 4: '#ff4bb0', 8: '#ff8a12', grey: '#a9aeac', name: 'Тёплая колония' },
            { 1: '#17bfe6', 2: '#5a35f0', 4: '#2468ff', 8: '#14b866', grey: '#a9aeac', name: 'Холодная колония' }
        ],

        names: { 0: 'Гриб', 1: 'Панцирь', 2: 'Задира', 4: 'Плевун', 3: 'Таран', 5: 'Бастион', 6: 'Берсерк' },
        chimera: 'Химера',
        abilities: { 1: 'бьёт равного Задиру', 2: 'бьёт равного Плевуна', 4: 'бьёт равного Панциря' }
    }
})()
