const build = (name, color, icon, desc) => ({ name, type: 'bangunan', color, icon, desc })
const ammo = (name, color) => ({ name, type: 'amunisi', color, icon: 'ammo', desc: 'Amunisi, ditumpuk tanpa batas.' })

export const ITEMS = {
  scrap: { name: 'Scrap Metal', type: 'bahan', color: '#a9b2b8', icon: 'plate', desc: 'Bahan dasar konstruksi dan peluru.' },
  copper: { name: 'Copper Wire', type: 'bahan', color: '#e08a4a', icon: 'coil', desc: 'Dari panel dinding.' },
  battery: { name: 'Battery Cell', type: 'konsumsi', color: '#7fd34e', icon: 'battery', desc: 'Pakai: +50 baterai. Juga bahan rakitan.', use: { battery: 50 } },
  valve: { name: 'Steam Valve', type: 'bahan', color: '#d65a4a', icon: 'valve', desc: 'Langka, dari pipa uap Zona Turbin di barat Monas.' },
  chip: { name: 'Microchip', type: 'bahan', color: '#4ec9d3', icon: 'chip', desc: 'Dari bangkai robot dan mesin berat.' },
  coolant: { name: 'Coolant Canister', type: 'bahan', color: '#5fe0b0', icon: 'tank', desc: 'Dari Zona Pendingin di selatan Monas, untuk medkit dan perangkap uap.' },

  food: { name: 'Makanan Kaleng', type: 'konsumsi', color: '#d9a35b', icon: 'can', desc: 'Pakai: +35 lapar. Hanya dari looting.', use: { hunger: 35 } },
  water: { name: 'Air Botol', type: 'konsumsi', color: '#6bb8ff', icon: 'bottle', desc: 'Pakai: +40 haus. Hanya dari looting.', use: { thirst: 40 } },
  medkit: { name: 'Medkit', type: 'konsumsi', color: '#ff6b6b', icon: 'cross', desc: 'Pakai: +50 HP.', use: { health: 50 } },
  filter: { name: 'Filter Cadangan', type: 'konsumsi', color: '#b6c96b', icon: 'filter', desc: 'Pakai: +50% filter oksigen.', use: { oxygen: 50 } },

  crowbar: { name: 'Linggis Baja', type: 'alat', color: '#d0463c', icon: 'crowbar', desc: 'Membongkar peti dan panel, memukul jarak dekat.' },
  welder: { name: 'Pemotong Las', type: 'alat', color: '#ffb03a', icon: 'welder', desc: 'Memotong pintu baja, membongkar mesin 3x lebih cepat. Memakai baterai.' },
  scanner: { name: 'Pemindai Rongsokan', type: 'alat', color: '#58d6ff', icon: 'scanner', desc: 'Klik kiri: tandai rongsokan di mini-map. Memakai baterai.' },
  mask: { name: 'Masker Oksigen', type: 'pasif', color: '#9ab39a', icon: 'mask', desc: 'Terpasang otomatis di zona gas.' },
  silencer: { name: 'Peredam Suara', type: 'pasif', color: '#7d8794', icon: 'silencer', desc: 'Memangkas separuh kebisingan alat dan senjata.' },

  pistol: { name: 'Pistol', type: 'senjata', color: '#c8ccd0', icon: 'gun' },
  smg: { name: 'SMG', type: 'senjata', color: '#c8ccd0', icon: 'smg' },
  rifle: { name: 'Assault Rifle', type: 'senjata', color: '#c8ccd0', icon: 'rifle' },
  shotgun: { name: 'Shotgun', type: 'senjata', color: '#c8ccd0', icon: 'shotgun' },
  rpg: { name: 'RPG', type: 'senjata', color: '#c8ccd0', icon: 'rpg' },

  ammo_pistol: ammo('Peluru Pistol', '#e6c35c'),
  ammo_smg: ammo('Peluru SMG', '#e6a15c'),
  ammo_rifle: ammo('Peluru Rifle', '#c9e65c'),
  ammo_shell: ammo('Paku Shotgun', '#e6685c'),
  ammo_rocket: ammo('Roket', '#ff8a3a'),

  floor: build('Lantai', '#8d949a', 'floor', 'Fondasi markas dan dek lantai atas.'),
  wall: build('Dinding', '#8d949a', 'wall', 'Menutup akses dan menahan tembakan.'),
  door: build('Pintu', '#b08a4a', 'door', 'E untuk buka atau kunci.'),
  window: build('Jendela', '#8ab0c0', 'window', 'Celah tembak berjeruji.'),
  stairs: build('Tangga', '#8d949a', 'stairs', 'Naik ke lantai berikutnya.'),
  fence: build('Pagar', '#9a8d5a', 'fence', 'Memperlambat bot pembersih.'),
  turret: build('AutoTurret', '#d6a13a', 'turret', 'Menembak robot dalam sudut 180 derajat di depannya, dan ke segala arah dalam jarak 9 m.'),
  workbench: build('Workbench', '#b07a4a', 'bench', 'Untuk merakit peluru, senjata, dan equipment.'),
  generator: build('Generator Utama', '#ff9c3a', 'generator', 'Zona aman, lampu, dan pengisian daya. Bising.'),
  emp: build('EMP Trap', '#5ab0ff', 'emp', 'Melumpuhkan drone di sekitarnya selama 6 detik.'),
  steamtrap: build('Perangkap Uap', '#d0d6da', 'steam', 'Menyembur robot darat yang melintas.'),
}
