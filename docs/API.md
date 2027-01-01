# GameEdu API

REST API untuk dashboard guru, smartboard, dan aplikasi siswa. Semua endpoint diawali
`/api` dan menggunakan JSON UTF-8.

## Menjalankan API

Persyaratan: Node.js 20+ dan database PostgreSQL (Supabase).

```powershell
Copy-Item api\.env.example api\.env
Set-Location api
npm ci
npm run dev
```

Sebelum menjalankan API, buat proyek Supabase dan jalankan
`api/database/schema.supabase.sql` melalui SQL Editor. Jalankan
`api/database/seed.supabase.sql` jika memerlukan data contoh. Isi `DATABASE_URL`
dengan connection string **Session pooler** Supabase dan `JWT_SECRET` dengan nilai
acak sekurang-kurangnya 32 karakter di `api/.env`. `CORS_ORIGIN` berisi `*` untuk
pengembangan atau daftar origin frontend yang dipisahkan koma.

Untuk menghubungkan frontend guru dan smartboard, buat file `.env` di root project
dengan `VITE_API_URL=http://localhost:3000`, lalu jalankan frontend dari root project
dengan `npm run dev`.
Untuk akses dari perangkat lain, ganti `localhost` dengan alamat IP komputer API dan
atur `CORS_ORIGIN` di `api/.env` ke origin frontend yang diizinkan.

Untuk deployment publik, gunakan Supabase untuk database, Render untuk API
Express/Socket.IO, dan Vercel untuk frontend. Konfigurasi layanan dan langkah
deployment tersedia di `render.yaml`, `vercel.json`, dan bagian deploy publik pada
`README.md`.

Data contoh menyediakan guru `guru@gameedu.id` dengan kata sandi `GameEdu123!`.
Ubah kata sandi akun seed sebelum menggunakan API di luar lingkungan lokal. Kode kelas
seed: `GME-X12A` dan `GME-X12B`.

## Format respons dan autentikasi

Semua respons menggunakan format yang sama:

```json
{ "data": { "id": 12 }, "pesan": "Berhasil" }
```

Respons gagal:

```json
{ "data": null, "pesan": "Data tidak ditemukan" }
```

Endpoint guru memerlukan `Authorization: Bearer <token-guru>`. Endpoint mobile selain
`POST /api/mobile/masuk` memerlukan token siswa. Token guru berlaku 12 jam dan token
siswa berlaku 30 hari.

## Autentikasi

### `POST /api/auth/login`

Body: `{ "email": "guru@gameedu.id", "password": "kata-sandi" }`

Berhasil `200`: `{ "data": { "token": "...", "guru": { "id": 1, "nama": "..." } }, "pesan": "Berhasil masuk" }`

### `POST /api/auth/pairing` — token guru

Body: `{ "nama": "Smartboard Ruang XII" }`

Berhasil `201`: `{ "data": { "id": 1, "nama": "Smartboard Ruang XII", "kode_pairing": "123456" }, "pesan": "Kode pairing dibuat" }`

### `POST /api/auth/pairing/konfirmasi` — smartboard

Body: `{ "kodePairing": "123456" }`

Mengonfirmasi kode yang dibuat oleh guru dan mengembalikan token smartboard untuk
koneksi perangkat. Berhasil `200`: `{ "data": { "token": "...", "smartboard": { "id": 1, "nama": "Smartboard Ruang XII" } }, "pesan": "Smartboard berhasil dipasangkan" }`.

## Kuis dan soal — token guru

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/kuis` | Daftar kuis milik guru dan jumlah soal |
| POST | `/api/kuis` | Membuat kuis |
| GET | `/api/kuis/:id` | Detail kuis beserta soal dan opsi |
| PUT | `/api/kuis/:id` | Memperbarui kuis |
| DELETE | `/api/kuis/:id` | Menghapus kuis |
| POST | `/api/kuis/:kuisId/soal` | Menambahkan soal ke kuis |
| POST | `/api/soal` | Menambahkan soal; `kuisId` dikirim di body |
| PUT | `/api/soal/:id` | Memperbarui soal dan/atau opsi |
| DELETE | `/api/soal/:id` | Menghapus soal |

Contoh membuat kuis:

```json
{
  "judul": "Matriks dan Transformasi",
  "mapel": "Matematika",
  "bab": "Bab 4",
  "kelasSasaran": "XII MIPA 1",
  "status": "siap"
}
```

Contoh menambahkan soal (semua tipe soal menyimpan satu opsi kunci; untuk soal isian,
gunakan opsi A sebagai teks jawaban benar):

```json
{
  "kuisId": 1,
  "tipe": "pilihan_ganda",
  "teks": "Berapakah determinan matriks A?",
  "bloom": "C2",
  "kesulitan": "mudah",
  "durasiDetik": 30,
  "pembahasan": "Hitung determinan dari elemen diagonal.",
  "opsi": [
    { "huruf": "A", "teks": "5", "isKunci": false },
    { "huruf": "B", "teks": "6", "isKunci": true }
  ]
}
```

API memvalidasi enum tipe (`pilihan_ganda`, `benar_salah`, `isian`), Bloom (`C1`–`C6`),
kesulitan (`mudah`, `sedang`, `sulit`), huruf opsi A–D yang unik, dan tepat satu opsi
kunci jawaban. Opsi kunci hanya tersedia pada detail kuis guru; API mobile tidak pernah
mengirim kunci sebelum siswa menjawab.

## Kelas dan siswa — token guru

| Method | Endpoint | Keterangan |
|---|---|---|
| GET / POST | `/api/kelas` | Daftar kelas / membuat kelas |
| PUT / DELETE | `/api/kelas/:id` | Memperbarui / menghapus kelas |
| GET | `/api/kelas/:kelasId/siswa` | Daftar siswa kelas |
| POST | `/api/kelas/:kelasId/siswa` | Menambahkan siswa |
| PUT / DELETE | `/api/kelas/:kelasId/siswa/:siswaId` | Memperbarui / menghapus siswa |
| GET | `/api/siswa/:id` | Detail siswa dan sesi yang diikuti |

Contoh membuat kelas: `{ "nama": "XII MIPA 1", "tahunAjaran": "2026/2027" }`.
Kode gabung dibuat otomatis dan ikut dikembalikan pada respons. Contoh siswa:
`{ "nama": "Rara Anggraini", "nis": "20261040", "timDefault": "A" }`.

## Sesi dan laporan — token guru

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/sesi?status=berlangsung` | Daftar sesi milik guru; status opsional |
| POST | `/api/sesi` | Membuat sesi, termasuk `kode_room` |
| GET / PUT / DELETE | `/api/sesi/:id` | Melihat / memperbarui / menghapus sesi |
| GET | `/api/sesi/:id/percobaan` | Riwayat percobaan dan skor siswa untuk sesi |
| GET | `/api/laporan/kelas/:id` | Akurasi per Bloom, siswa, dan miskonsepsi |

Contoh membuat sesi:

```json
{
  "kuisId": 1,
  "kelasId": 1,
  "nama": "Sprint Kuis Bab 4",
  "template": "speed_clash",
  "mode": "arena",
  "status": "terjadwal"
}
```

Template yang diterima: `speed_clash`, `rebut_sawah`; mode: `latihan`, `arena`;
status: `draf`, `terjadwal`, `berlangsung`, `selesai`. Sesi mengembalikan kode room
enam digit yang dapat dibagikan kepada siswa.
Sesi yang sudah selesai dapat dimulai kembali sebagai percobaan berikutnya dengan kode
room yang sama. Jawaban dan papan peringkat setiap percobaan disimpan terpisah.

## API aplikasi siswa

### `POST /api/mobile/masuk` — publik

Body: `{ "kodeKelas": "GME-X12A", "nis": "20261001" }`

Respons `200` menyertakan token siswa dan profil `{ id, nama, kelas, tim }`.
Pasangan kode kelas/NIS yang salah menghasilkan `404`.

### Endpoint bertoken siswa

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/mobile/beranda` | Profil, sesi aktif, statistik, latihan terakhir |
| POST | `/api/mobile/sesi/gabung` | Body `{ "kodeRoom": "482913" }` |
| GET | `/api/mobile/sesi/:kodeRoom/soal` | Soal sesi tanpa kunci jawaban |
| GET | `/api/mobile/latihan` | Daftar kuis siap untuk kelas siswa |
| POST | `/api/mobile/latihan/:kuisId/mulai` | Membuat percobaan dan mengembalikan soal tanpa kunci |
| POST | `/api/mobile/latihan/percobaan/:id/jawab` | Menyimpan jawaban dan tingkat keyakinan |
| GET | `/api/mobile/latihan/percobaan/:id/hasil` | Menutup percobaan dan mengembalikan hasil |
| GET | `/api/mobile/peringkat?periode=minggu` | Peringkat kelas (`minggu`, `bulan`, `semua`) |

Jawaban untuk sesi realtime dikirim melalui event Socket.IO `answer:submit`, agar server
dapat memastikan soal masih aktif dan batas waktu belum terlewati. Lihat
[`EVENTS.md`](./EVENTS.md) untuk format event.

Contoh mengirim jawaban latihan:

```json
{
  "soalId": 1,
  "opsiId": 2,
  "waktuMs": 4200,
  "yakin": "cukup"
}
```

Jawaban sesi diterima hanya dari peserta sesi aktif; responsnya hanya mengonfirmasi
penerimaan, bukan memberitahukan apakah jawaban benar. Kebenaran jawaban dan poin selalu
dihitung oleh server, dan waktu jawab sesi realtime diukur oleh server (bukan nilai dari
perangkat siswa). Satu peserta tidak dapat mengirim jawaban ganda untuk soal yang sama.
Soal untuk siswa tidak menyertakan kunci maupun pembahasan sebelum jawaban diberikan.
Hasil latihan merangkum akurasi per level Bloom serta soal yang dijawab salah.

## Kode status

| Status | Arti |
|---|---|
| 200 / 201 | Berhasil |
| 400 | Validasi input gagal |
| 401 / 403 | Token tidak ada/tidak valid atau peran tidak sesuai |
| 404 | Data atau endpoint tidak ditemukan |
| 409 | Nilai unik duplikat atau data masih dipakai |
| 500 | Kesalahan server; detail teknis hanya dicatat pada log server |

## Riwayat perubahan

- 1.0.0: API awal GameEdu, format respons `{ data, pesan }`.
