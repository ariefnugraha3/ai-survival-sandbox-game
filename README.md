# Scrap-Tech Ruin

Survival sandbox first-person di Jakarta Pusat. Sistem kota pintar mengunci pusat kota dengan tembok karantina, robotnya berpatroli, dan warga terakhir bertahan di Posko Monas. Three.js untuk dunia 3D, Phaser 3 untuk HUD, semua aset dibuat lewat kode.

## Menjalankan

```
npm install
npm run dev
```

`npm run build` menghasilkan situs statis di `dist/`. Setiap push ke `main` di-deploy oleh Vercel memakai `vercel.json`.

## Dunia

Kota 3,2 x 3,2 km (skala 1:2,5) dengan jalan, rel, sungai, stasiun, dan 47 landmark yang mengikuti denah Jakarta Pusat. Datanya ada di `src/data/jakarta.js`, dalam koordinat denah aslinya:

| Data | Isi |
| --- | --- |
| `roads` | `raya` 2 x 3 lajur dengan median, `jalan` 2 x 1 lajur, `gang` selebar satu truk |
| `rails`, `stations`, `toll` | rel layang dan rel tanah, stasiun, tol layang |
| `rivers`, `parks`, `zones`, `landmarks` | sungai, taman, kelurahan beserta jenis bangunannya, gedung penting |

Rumah, ruko, dan gedung di antaranya diisi otomatis dan selalu sama. City Shift hanya memindahkan barikade, rongsokan, dan gas.

## Grafis

Satu hari di dalam game berjalan 16 menit, lengkap dengan bayangan matahari, senja, dan lampu kota malam. Preset di menu:

| Preset | Isi |
| --- | --- |
| auto | memilih preset dari GPU, lalu menurunkan resolusi atau preset sendiri kalau tidak sampai 60 fps |
| kentang | tanpa peta bayangan, jarak pandang pendek, resolusi terendah |
| rendah | tanpa pascaproses, bayangan statis, resolusi render diturunkan |
| sedang | normal map, bloom, gradasi warna, aspal basah |
| tinggi | tambahan MSAA, bayangan halus, sorot cahaya matahari, jarak muat lebih jauh |

Di semua preset, kalau GPU mulai penuh MSAA diganti penghalus tepi yang lebih ringan, lalu resolusi render diturunkan sementara.

## Kontrol

| Tombol | Aksi |
| --- | --- |
| WASD, Shift, Spasi | gerak, lari, lompat |
| Klik kiri / kanan | tembak atau pasang / bidik |
| E | ketuk untuk memakai, tahan untuk membongkar |
| F | senter |
| R | isi ulang, atau putar bangunan |
| Tab | inventaris dan crafting |
| M | peta: sekitar, seluruh kota, tutup |
| 1-0, scroll | quick slot |
| Esc | jeda |
