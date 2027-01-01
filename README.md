# GameEdu

Aplikasi web berbasis React untuk kebutuhan **Dashboard Guru**, **Tambah Soal**, **Bank Soal**, serta simulasi **Smartboard**, **Perebutan Zona**, dan **Mobile** pada rombel **XII MIPA 3** (Tim Singo, Rajawali, Badak, dan Garuda).

## Anggota Kelompok
- **Ketua Kelompok:** [Varenza Andre Saputra] ([2455202073])
- **Anggota 2:** [Ilham Alfiando] ([2455202032])
- **Anggota 3:** [Dendi Perdiansah] ([2455202020])
- **Anggota 4:** [Apri Yansyah] ([2455202010])

## Cara Menjalankan Project
```bash
npm install
npm run dev
```

## Backend API GameEdu

Backend Express dan Socket.IO tersedia di folder `api/` dan memakai PostgreSQL
(Supabase). Persyaratan lokal: Node.js 20+ dan proyek Supabase.

1. Di Supabase, buka **SQL Editor**, jalankan `api/database/schema.supabase.sql`,
   lalu jalankan `api/database/seed.supabase.sql` jika membutuhkan data contoh.
2. Salin `api\.env.example` ke `api\.env`. Isi `DATABASE_URL` dari Supabase
   **Session pooler** dan ubah `JWT_SECRET` menjadi rahasia acak minimal 32 karakter.
3. Jalankan API dan frontend di dua terminal:

   ```powershell
   cd api
   npm ci
   npm run dev
   ```

   ```powershell
   Copy-Item .env.example .env
   npm ci
   npm run dev
   ```

   Frontend lokal menggunakan `VITE_API_URL=http://localhost:3000`. Buka
   `http://localhost:5173/GameEduPlatform/`.

Jangan commit atau membagikan file `.env` maupun connection string database.
Data contoh menyediakan akun `guru@gameedu.id` / `GameEdu123!`; ganti kata sandinya
sebelum aplikasi dipakai sungguhan.

Daftar request Postman tersedia di `docs\gameedu.postman_collection.json`, dokumentasi
REST di `docs\API.md`, dan referensi realtime di `docs\EVENTS.md`.

## Deploy publik (Supabase, Render, dan Vercel)

Deploy tiga bagian secara terpisah: Supabase untuk database, Render untuk API
Express/Socket.IO, dan Vercel untuk frontend. `render.yaml` menyiapkan blueprint API;
`vercel.json` menyiapkan build frontend, sedangkan `.vercelignore` mencegah folder
backend `api/` ikut terdeteksi sebagai Serverless Functions di Vercel.

1. **Database Supabase:** buat proyek baru, buka **SQL Editor**, lalu jalankan
   `api/database/schema.supabase.sql`. Jangan jalankan seed akun contoh pada database
   publik; file `api/database/seed.supabase.sql` hanya untuk pengujian/demo.
   Di **Project Settings > Database**, salin connection string **Session pooler**
   (port 5432). Pastikan password database sudah diganti sesuai password proyekmu.
2. **API Render:** push repository ke GitHub, buat akun Render, lalu pilih
   **New > Blueprint** dan sambungkan repository. Render akan membaca `render.yaml`.
   Isi environment variables `DATABASE_URL` (connection string Supabase),
   `JWT_SECRET` (buat nilai acak minimal 32 karakter, misalnya dengan Node.js:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`),
   dan `CORS_ORIGIN` dengan
   `*` sementara agar API dapat dideploy sebelum domain frontend diketahui. Tunggu
   deploy sukses dan catat URL API Render.
3. **Frontend Vercel:** buat akun Vercel, pilih **Add New > Project**, impor repository
   GitHub ini, dan gunakan root directory proyek. Tambahkan environment variable
   `VITE_API_URL` berisi URL dasar API Render (misalnya
   `https://<nama-api>.onrender.com`, tanpa `/api`). Deploy; Vercel akan memakai
   `vercel.json` untuk build Vite dan routing SPA. Catat domain Vercel.
4. Kembali ke Render, ganti `CORS_ORIGIN` dari `*` ke domain Vercel yang tepat
   (misalnya `https://nama-proyek.vercel.app`, tanpa garis miring di akhir), lalu
   deploy ulang API. Buka domain Vercel dan uji login, kelas, serta sesi realtime.

Gunakan **Production** environment variables pada kedua layanan. Jangan masukkan
`DATABASE_URL` atau `JWT_SECRET` ke Vercel, ke kode frontend, atau ke GitHub. Paket
gratis Render dapat tidur saat tidak digunakan sehingga permintaan pertama mungkin
lambat; pilih paket yang selalu aktif jika aplikasi perlu selalu responsif.

## Cara Memainkan Sesi Game

1. Masuk sebagai guru, lalu buka **Sesi game** dan klik **+ Buat sesi**.
2. Pilih kelas dan kuis yang sudah berisi soal. Pilih template **Speed Clash** atau
   **Territory Grid**, lalu klik **Tampilkan di smartboard**.
3. Smartboard menampilkan soal dan kode room. Soal berikutnya muncul otomatis setelah
   semua siswa yang bergabung menjawab atau waktu habis; guru juga dapat membuka
   kunci jawaban dan melanjutkan soal secara manual.
4. Guru dan siswa membuka `http://localhost:5173/GameEduPlatform/`, lalu memilih jenis akun
   pada halaman awal. Siswa masuk dengan kode kelas dan NIS, kemudian memasukkan kode
   room dari smartboard untuk bergabung dan menjawab. Tautan `?mode=siswa` tetap tersedia
   sebagai jalan pintas langsung ke halaman siswa.
5. Setelah semua soal selesai, buka kembali sesi tersebut dan pilih **Mulai percobaan
   baru**. Kode room tetap sama; jawaban dan skor setiap percobaan disimpan terpisah.

Untuk memakai HP di jaringan lokal, atur `VITE_API_URL` di `.env` root ke alamat IP
komputer yang menjalankan API, lalu mulai Vite dengan `npm run dev -- --host 0.0.0.0`.
Dokumentasi event realtime tersedia di `docs\EVENTS.md`.

