// tool: null = bare hands. time is seconds with that tool. size = collider half extents (x, height, z)
export const LOOT = {
  pile: { name: 'Tumpukan rongsokan', tool: null, time: 0.7, noise: 5, drops: { scrap: [2, 4] }, face: false },
  crate: { name: 'Peti', tool: 'crowbar', time: 1.3, noise: 14, drops: { scrap: [3, 5] }, extra: { food: 0.4, water: 0.4, ammo_pistol: 0.25, medkit: 0.12, filter: 0.12, battery: 0.15 }, size: [0.6, 1.1, 0.6], face: false },
  locker: { name: 'Loker pekerja', tool: null, time: 1, noise: 8, drops: { scrap: [1, 2] }, extra: { food: 0.65, water: 0.7, medkit: 0.25, filter: 0.2 }, size: [0.55, 2.1, 0.35], face: true, depth: 0.7 },
  panel: { name: 'Panel sirkuit', tool: 'crowbar', time: 1.5, noise: 12, drops: { copper: [2, 4] }, extra: { chip: 0.12 }, face: true, depth: 0.24 },
  valve: { name: 'Katup pipa uap', tool: 'crowbar', time: 2.2, noise: 20, drops: { valve: [1, 1], scrap: [1, 2] }, face: true, depth: 0.7 },
  carcass: { name: 'Bangkai robot', tool: 'crowbar', time: 1.8, noise: 14, drops: { scrap: [2, 4], battery: [1, 2] }, extra: { chip: 0.45, copper: 0.5 }, face: false },
  machine: { name: 'Mesin berat', tool: 'crowbar', fast: 'welder', time: 5, noise: 26, drops: { scrap: [7, 11], copper: [1, 3] }, extra: { chip: 0.7, valve: 0.4, battery: 0.4 }, size: [0.95, 1.8, 0.6], face: true, depth: 1.2 },
  vault: { name: 'Lemari besi', tool: 'welder', time: 3, noise: 24, drops: { chip: [1, 3], valve: [1, 2], scrap: [4, 8] }, extra: { coolant: 0.6, medkit: 0.6, ammo_rifle: 0.5, ammo_rocket: 0.35 }, size: [0.7, 1.7, 0.6], face: true, depth: 1.2 },
  coolant: { name: 'Tabung pendingin', tool: 'crowbar', time: 1.6, noise: 12, drops: { coolant: [1, 2] }, extra: { scrap: 0.6 }, size: [0.4, 1.5, 0.4], face: false },
  steeldoor: { name: 'Pintu baja terkunci', tool: 'welder', time: 2.6, noise: 28, drops: { scrap: [3, 5] }, size: [1.5, 3.4, 0.2], face: false },
  bag: { name: 'Tas milikmu', tool: null, time: 0.4, noise: 0, drops: {}, face: false },
}
