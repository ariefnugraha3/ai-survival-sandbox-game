// noise is a hearing radius in metres; light marks attacks the sweeper shrugs off
export const WEAPONS = {
  pistol: { ammo: 'ammo_pistol', mag: 15, damage: 24, rpm: 340, auto: false, spread: 0.008, reload: 1.3, noise: 24, kick: 0.018, range: 70, light: true, label: 'Sedang' },
  smg: { ammo: 'ammo_smg', mag: 40, damage: 14, rpm: 850, auto: true, spread: 0.026, reload: 1.9, noise: 36, kick: 0.009, range: 45, light: true, label: 'Tinggi' },
  rifle: { ammo: 'ammo_rifle', mag: 30, damage: 27, rpm: 560, auto: true, spread: 0.013, reload: 2.1, noise: 40, kick: 0.014, range: 90, label: 'Tinggi' },
  shotgun: { ammo: 'ammo_shell', mag: 10, damage: 13, pellets: 9, rpm: 80, auto: false, spread: 0.075, reload: 2.4, noise: 52, kick: 0.05, range: 26, label: 'Sangat Tinggi' },
  rpg: { ammo: 'ammo_rocket', mag: 1, damage: 190, splash: 6.5, rpm: 60, auto: false, spread: 0.004, reload: 2.8, noise: 90, kick: 0.07, range: 110, label: 'Ekstrem' },
}

export const MELEE = { damage: 20, range: 2.6, cooldown: 0.55, noise: 9 }
export const WELD = { dps: 60, range: 2.4, drain: 2.2, noise: 14 }
