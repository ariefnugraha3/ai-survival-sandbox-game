# Scrap-Tech Ruin

Survival sandbox first-person di dalam kota pabrik otomatis yang terus bergeser. Three.js untuk dunia 3D, Phaser 3 untuk HUD, semua aset dibuat lewat kode.

## Menjalankan

```
npm install
npm run dev
```

`npm run build` menghasilkan situs statis di `dist/`. Setiap push ke `main` di-deploy oleh Vercel memakai `vercel.json`.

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
| 1-0, scroll | quick slot |
| Esc | jeda |
