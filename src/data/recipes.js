const r = (out, cost, bench = false, n = 1) => ({ out, cost, bench, n })

export const RECIPES = {
  Alat: [
    r('crowbar', { scrap: 3 }),
    r('filter', { scrap: 2, copper: 1 }),
    r('mask', { scrap: 2, copper: 1 }),
    r('welder', { scrap: 4, battery: 2 }, true),
    r('scanner', { scrap: 3, copper: 2, chip: 1 }, true),
    r('silencer', { scrap: 4, valve: 1 }, true),
    r('medkit', { scrap: 1, coolant: 1 }, true),
  ],
  Bangunan: [
    r('generator', { scrap: 5, copper: 3, battery: 1 }),
    r('workbench', { scrap: 6, copper: 2, valve: 1 }),
    r('floor', { scrap: 3 }),
    r('wall', { scrap: 4 }),
    r('door', { scrap: 4, copper: 1 }),
    r('window', { scrap: 3 }),
    r('stairs', { scrap: 4 }),
    r('fence', { scrap: 2 }),
    r('turret', { scrap: 8, copper: 3, chip: 1 }),
    r('emp', { copper: 2, chip: 1, battery: 1 }),
    r('steamtrap', { scrap: 3, valve: 1, coolant: 1 }),
  ],
  Senjata: [
    r('pistol', { scrap: 4, valve: 1 }, true),
    r('smg', { scrap: 6, copper: 2, valve: 1 }, true),
    r('shotgun', { scrap: 7, valve: 2 }, true),
    r('rifle', { scrap: 8, valve: 2, chip: 1 }, true),
    r('rpg', { scrap: 10, valve: 3, battery: 2, chip: 1 }, true),
  ],
  Amunisi: [
    r('ammo_pistol', { scrap: 2 }, true, 15),
    r('ammo_smg', { scrap: 4 }, true, 40),
    r('ammo_rifle', { scrap: 4, copper: 1 }, true, 30),
    r('ammo_shell', { scrap: 3 }, true, 10),
    r('ammo_rocket', { scrap: 4, battery: 1 }, true, 1),
  ],
}
