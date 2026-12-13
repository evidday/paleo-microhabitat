// All tunable numbers, names and colours of the petri-dish game. Read-only at runtime.
;(function() {
    'use strict'

    // Class bits. A hybrid mushroom simply has several bits set.
    var SHIELD = 1, BRAWL = 2, SPIT = 4, HEAL = 8

    window.petriConfig = {
        SHIELD: SHIELD, BRAWL: BRAWL, SPIT: SPIT, HEAL: HEAL,
        classes: [SHIELD, BRAWL, SPIT, HEAL],

        // --- dish (2048) ---
        dishSize: 4,
        startSpores: 4,
        startMoves: 18,          // first turn: grow a starting colony
        moves: 6,                // dish moves per turn before the land adds its beads
        secondPlayerBonus: 4,    // compensates for moving second
        fourChance: 10,          // % that a new spore is a 4 instead of a 2
        minPaint: 8,             // younger spores ignore pigment
        hybridAt: 64,            // different colours fuse only from this number up
        maxValue: 256,
        startPaint: 3, paint: 1, maxPaint: 6,

        // --- field ---
        radius: 3,               // 37 hexes
        minPlant: 8,
        coreMass: 100, coreRegen: 2,
        brawlAttack: 1.5, shieldDefence: 1.5, healVsMold: 3,
        healShare: 0.25,
        // Captured soil gives the same thing at once and then every turn while it is yours.
        perHalf: { sugar: 7, water: 3, yeast: 5 },
        yields: { sugar: 1, water: 1, yeast: 2 },   // dish moves, pigment, strength of every mushroom

        // --- automatic battle ---
        battle: {
            radius: 4.6, step: 0.1, maxTime: 10, pause: 0.6, reach: 0.8, spitRange: 2.9, speed: 1.7,
            hit: 0.15, brawl: 1.5, armor: 0.62, heal: 0.14, healPause: 1.8, healRange: 3, healVsMold: 2,
            helpShare: 0.5, maxSquad: 8,
            // What a skill adds to the mass in the strength shown before a fight.
            worth: { attack: 1.5, defend: 1.5, healMold: 2 }
        },

        // --- black mold: the third player ---
        mold: {
            base: 9,             // contamination % per round
            perNutrient: 0.8,    // plus this for every captured hex
            lateRound: 10, lateExtra: 12,
            mass: 12, massPerWave: 5, growth: 1, maxMass: 70, spawnMass: 8
        },
        maxRounds: 45,

        // Warm colony (you) against cool colony (rival): hue tells the side, shape tells the class.
        palette: [
            { 1: '#ffc917', 2: '#f2301f', 4: '#ff4bb0', 8: '#ff8a12', grey: '#a9aeac', name: 'Тёплая колония' },
            { 1: '#17bfe6', 2: '#5a35f0', 4: '#2468ff', 8: '#14b866', grey: '#a9aeac', name: 'Холодная колония' }
        ],

        names: {
            0: 'Серый гриб', 1: 'Панцирь', 2: 'Задира', 4: 'Плевун', 8: 'Знахарь',
            3: 'Таран', 5: 'Бастион', 9: 'Санитар', 6: 'Берсерк', 10: 'Хирург', 12: 'Туман'
        },
        chimera: 'Химера',
        abilities: {
            1: 'в защите в полтора раза сильнее', 2: 'в атаке в полтора раза сильнее', 4: 'помогает друзьям за две клетки половиной силы', 8: 'каждый ход лечит раненых рядом, против плесени вдвое сильнее'
        },
        kinds: {
            plain: { name: 'Пустой агар', gain: 'ничего не даёт' },
            sugar: { name: 'Бульон', gain: 'сдвиг' },
            water: { name: 'Вода', gain: 'краска' },
            yeast: { name: 'Дрожжи', gain: 'сила' },
            base: { name: 'Материнская грибница', gain: 'сердце колонии' }
        }
    }
})()
