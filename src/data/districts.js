export const DISTRICTS = [
  {
    name: 'Sektor Fondasi',
    wall: [0.62, 0.64, 0.66], floor: [0.6, 0.6, 0.6], accent: [1, 0.72, 0.36],
    lamps: [[1, 0.64, 0.3], [1, 0.8, 0.56]],
    haze: [1, 1, 1],
    quads: { yard: 4, containers: 2, room: 1, empty: 3 }, halls: {}, hallChance: 0,
    loot: { pile: 7, crate: 3, locker: 2, panel: 1, carcass: 1 }, lootCount: [5, 7],
  },
  {
    name: 'Distrik Turbin & Uap',
    wall: [0.68, 0.54, 0.44], floor: [0.58, 0.5, 0.44], accent: [1, 0.42, 0.1],
    lamps: [[1, 0.52, 0.2], [1, 0.6, 0.28]],
    haze: [1.08, 0.97, 0.88],
    quads: { block: 7, room: 3, turbine: 2, pipes: 2, boiler: 2, yard: 1, empty: 2 },
    halls: { reactor: 2, turbines: 3, tower: 1 }, hallChance: 0.3,
    loot: { panel: 5, valve: 5, pile: 3, crate: 2, machine: 2, locker: 1, carcass: 1 }, lootCount: [8, 12],
  },
  {
    name: 'Gudang Perakitan',
    wall: [0.6, 0.64, 0.7], floor: [0.62, 0.62, 0.62], accent: [1, 0.8, 0.12],
    lamps: [[1, 0.68, 0.36], [0.8, 0.9, 1]],
    haze: [0.98, 1, 1.04],
    quads: { block: 7, room: 3, containers: 3, shelves: 2, assembly: 2, yard: 1, empty: 2 },
    halls: { crane: 3, tower: 1 }, hallChance: 0.28,
    loot: { crate: 4, carcass: 4, pile: 4, machine: 2, panel: 1, locker: 2 }, lootCount: [8, 13],
  },
  {
    name: 'Saluran Pendingin',
    wall: [0.5, 0.6, 0.6], floor: [0.52, 0.58, 0.57], accent: [0.1, 1, 0.66],
    lamps: [[0.66, 1, 0.8], [1, 0.72, 0.4]],
    haze: [0.92, 1.03, 0.98],
    quads: { block: 7, room: 3, tanks: 2, chillers: 2, canal: 2, pipes: 1, yard: 1, empty: 2 },
    halls: { tankfarm: 3, reactor: 1, tower: 1 }, hallChance: 0.3,
    loot: { coolant: 5, machine: 3, vault: 1, panel: 2, crate: 2, carcass: 2, locker: 1 }, lootCount: [8, 12],
  },
]

export const GAS_FOG = [0.3, 0.42, 0.16]
