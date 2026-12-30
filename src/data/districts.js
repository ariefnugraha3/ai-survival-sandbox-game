export const DISTRICTS = [
  {
    name: 'Sektor Fondasi',
    wall: [0.62, 0.64, 0.66], floor: [0.6, 0.6, 0.6], accent: [1, 0.72, 0.36],
    lamps: [[1, 0.74, 0.42], [0.85, 0.9, 1]],
    fog: [0.032, 0.038, 0.046],
    quads: { yard: 4, containers: 2, room: 1, empty: 3 }, halls: {}, hallChance: 0,
    loot: { pile: 7, crate: 3, locker: 2, panel: 1, carcass: 1 }, lootCount: [5, 7],
  },
  {
    name: 'Distrik Turbin & Uap',
    wall: [0.68, 0.54, 0.44], floor: [0.58, 0.5, 0.44], accent: [1, 0.42, 0.1],
    lamps: [[1, 0.5, 0.18], [1, 0.62, 0.3]],
    fog: [0.055, 0.034, 0.022],
    quads: { turbine: 3, pipes: 3, boiler: 3, block: 2, room: 2, yard: 1 },
    halls: { reactor: 2, turbines: 3, tower: 1 }, hallChance: 0.3,
    loot: { panel: 5, valve: 5, pile: 3, crate: 2, machine: 2, locker: 1, carcass: 1 }, lootCount: [8, 12],
  },
  {
    name: 'Gudang Perakitan',
    wall: [0.6, 0.64, 0.7], floor: [0.62, 0.62, 0.62], accent: [1, 0.8, 0.12],
    lamps: [[0.72, 0.86, 1], [0.95, 0.95, 0.85]],
    fog: [0.03, 0.04, 0.056],
    quads: { containers: 4, shelves: 3, assembly: 3, room: 2, block: 1, yard: 1 },
    halls: { crane: 3, tower: 1 }, hallChance: 0.28,
    loot: { crate: 4, carcass: 4, pile: 4, machine: 2, panel: 1, locker: 2 }, lootCount: [8, 13],
  },
  {
    name: 'Saluran Pendingin',
    wall: [0.46, 0.62, 0.62], floor: [0.44, 0.56, 0.54], accent: [0.1, 1, 0.66],
    lamps: [[0.3, 1, 0.75], [0.5, 0.95, 1]],
    fog: [0.018, 0.05, 0.044],
    quads: { tanks: 4, chillers: 3, canal: 3, pipes: 2, room: 2, yard: 1 },
    halls: { tankfarm: 3, reactor: 1, tower: 1 }, hallChance: 0.3,
    loot: { coolant: 5, machine: 3, vault: 1, panel: 2, crate: 2, carcass: 2, locker: 1 }, lootCount: [8, 12],
  },
]

export const GAS_FOG = [0.075, 0.13, 0.035]
