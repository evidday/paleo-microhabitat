// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Colour bits. A colour shows how big the number is, like in 2048, and means nothing else.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT],

        // --- a round: lab, secret order, battles, harvest ---
        pushes: 4,               // pushes of the own dish per round
        squad: 3,                // mushrooms in one order; also the most a cell holds
        goal: 8,                 // stars that win
        maxRounds: 14,           // then whoever has more stars, then more cells

        // --- my dish: 2048 ---
        dishSize: 4,
        odds: [[70, 2], [95, 4], [100, 8]],   // cumulative % and the number of a newborn
        hues: { 2: 0, 4: SHIELD, 8: SPIT, 16: BRAWL, 32: SPIT | BRAWL, 64: SHIELD | SPIT | BRAWL },
        maxValue: 512,

        // --- reagents: kept on the shelf beside the dish, used for free ---
        shelf: 3,
        reagents: ['catalyst', 'scalpel', 'pipette', 'tonic'],
        pipette: 8,              // the mushroom a pipette drops into the dish
        tonic: 1.5,              // a squad on a tonic is so much stronger in its next fight

        // --- the plan: three steps, both plans run step by step at once ---
        steps: 4,
        // --- the shared temperature: heat helps who attacks, cold helps who holds, and sets the pace of mold ---
        degrees: [10, 25, 40],
        edge: 1.3,               // how much heat helps an attack and cold a defence
        settle: true,            // after every round the shared dish returns to 25 degrees
        moldPace: [0, 2, 1],     // mold spreads every so many rounds at every mark; 0 means it sleeps

        // --- the shared dish: 11 free cells between two mothers ---
        rows: [3, 2, 3, 2, 3],
        bases: [11, 1],
        hex: 1.56,
        // What every cell gives at the end of a round. The same for both sides, mirrored.
        types: { 0: 'broth', 2: 'broth', 10: 'broth', 12: 'broth', 3: 'broth', 9: 'broth', 4: 'store', 8: 'store', 5: 'star', 6: 'star', 7: 'star' },
        // The wild guard of every free cell, by the same table.
        guards: { broth: [8, 12, 16], store: [16, 20, 24], star: [28, 32, 36] },
        storeEvery: 2,           // a store hands out a reagent every so many rounds
        moldStart: 32,           // mold sits on the middle star at the start

        battle: {
            radius: 4.6, step: 0.1, maxTime: 5, pause: 0.45, reach: 0.8, spitRange: 2.9, speed: 2.2,
            hit: 0.27, maxSquad: 7
        },

        palette: { 1: '#2468ff', 2: '#f2301f', 4: '#ffc917', 8: '#14b866' },
        broth: '#f0c98a', rot: '#5f8f2a',

        doctors: ['Рыжиков', 'Синявкин']
    }
})()
