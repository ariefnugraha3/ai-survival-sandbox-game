// the smart city runs its machines in three zones: west of monas, north and east of it, south of it
export const DISTRICTS = [
  {
    name: 'Posko Monas',
    wall: [0.62, 0.64, 0.66], floor: [0.6, 0.6, 0.6], accent: [1, 0.72, 0.36],
    lamps: [[1, 0.64, 0.3], [1, 0.8, 0.56]],
    haze: [1, 1, 1],
    loot: { pile: 7, crate: 3, locker: 2, panel: 1, carcass: 1 }, lootCount: [5, 7],
  },
  {
    name: 'Zona Turbin',
    wall: [0.68, 0.54, 0.44], floor: [0.58, 0.5, 0.44], accent: [1, 0.42, 0.1],
    lamps: [[1, 0.52, 0.2], [1, 0.6, 0.28]],
    haze: [1.08, 0.97, 0.88],
    loot: { panel: 5, valve: 5, pile: 3, crate: 2, machine: 2, locker: 1, carcass: 1 }, lootCount: [8, 12],
  },
  {
    name: 'Zona Gudang',
    wall: [0.6, 0.64, 0.7], floor: [0.62, 0.62, 0.62], accent: [1, 0.8, 0.12],
    lamps: [[1, 0.68, 0.36], [0.8, 0.9, 1]],
    haze: [0.98, 1, 1.04],
    loot: { crate: 4, carcass: 4, pile: 4, machine: 2, panel: 1, locker: 2 }, lootCount: [8, 13],
  },
  {
    name: 'Zona Pendingin',
    wall: [0.5, 0.6, 0.6], floor: [0.52, 0.58, 0.57], accent: [0.1, 1, 0.66],
    lamps: [[0.66, 1, 0.8], [1, 0.72, 0.4]],
    haze: [0.92, 1.03, 0.98],
    loot: { coolant: 5, machine: 3, vault: 1, panel: 2, crate: 2, carcass: 2, locker: 1 }, lootCount: [8, 12],
  },
]

export const GAS_FOG = [0.3, 0.42, 0.16]
