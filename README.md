# GameEdu

Aplikasi web berbasis React untuk kebutuhan **Dashboard Guru**, **Tambah Soal**, **Bank Soal**, serta simulasi **Smartboard**, **Perebutan Zona**, dan **Mobile** pada rombel **XII MIPA 1** (Tim Garuda, Rajawali, Elang, dan Merpati).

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

Backend Express, Socket.IO, dan skema MySQL tersedia di folder `api/`. Persyaratan:
Node.js 20+ dan MySQL 8+ (MariaDB 10.11 juga dapat dipakai).

1. Buat database `gameedu` dan data contoh:

   ```powershell
   cmd /c "mysql -u root -p < api\database\schema.sql"
   cmd /c "mysql -u root -p gameedu < api\database\seed.sql"
   ```

2. Salin `api\.env.example` menjadi `api\.env`, kemudian atur koneksi MySQL dan
   `JWT_SECRET` (rahasia acak minimal 32 karakter):

   ```powershell
   Copy-Item api\.env.example api\.env
   cd api
   npm install
   npm run dev
   ```

   Biarkan terminal ini tetap berjalan.

   Jika database GameEdu sudah ada, jalankan migrasi satu kali sebelum menyalakan API:

   ```powershell
   cmd /c "mysql -u root -p gameedu < api\database\migrations\001_session_attempts.sql"
   ```

   Migrasi ini menambahkan riwayat percobaan sesi tanpa menghapus jawaban atau skor lama.

3. Buka terminal PowerShell kedua di root project. Salin `.env.example` ke `.env`,
   pastikan `VITE_API_URL=http://localhost:3000`, lalu jalankan frontend:

   ```powershell
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

4. Buka `http://localhost:5173/GameEduPlatform/` di browser. API lokal tersedia pada
   `http://localhost:3000/api`.

Akun contoh lokal: `guru@gameedu.id` / `GameEdu123!`. Ganti kata sandi contoh sebelum
digunakan di luar pengembangan lokal.

Daftar request Postman tersedia di `docs\gameedu.postman_collection.json`, dokumentasi
REST di `docs\API.md`, dan referensi realtime di `docs\EVENTS.md`.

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

## Deploy Frontend ke GitHub Pages

1. Pada repository GitHub, buka **Settings > Pages**, lalu pilih **GitHub Actions**
   sebagai sumber build dan deployment.
2. Push perubahan ke branch `main`; workflow akan membangun dan menerbitkan frontend.
3. URL frontend adalah `https://varenzaandresaputra.github.io/GameEduPlatform/`.

GitHub Pages hanya meng-host frontend. Agar login dan permainan realtime berfungsi
online, deploy API Socket.IO dan database MySQL ke layanan yang dapat diakses publik,
lalu tambahkan repository variable `VITE_API_URL` di **Settings > Secrets and variables
> Actions > Variables** dengan URL dasar server API, tanpa akhiran `/api`.