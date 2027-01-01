-- Data contoh awal GameEdu untuk Supabase (PostgreSQL)

INSERT INTO public.guru (id, nama, email, password_hash, mapel, sekolah)
VALUES (1, 'Guru GameEdu', 'guru@gameedu.id', '$2a$10$xF4uU5/HFEc7BGGl2iZLiO2.iqqwN8nNWhhAS6h5bTQL4X/qWHl8q', 'Matematika', 'Sekolah GameEdu')
ON CONFLICT (email) DO UPDATE SET nama = EXCLUDED.nama;

INSERT INTO public.kelas (id, guru_id, nama, tahun_ajaran, kode_gabung)
VALUES
  (1, 1, 'XII MIPA 1', '2026/2027', 'GME-X12A'),
  (2, 1, 'XII MIPA 2', '2026/2027', 'GME-X12B')
ON CONFLICT (kode_gabung) DO UPDATE SET nama = EXCLUDED.nama;

INSERT INTO public.kuis (id, guru_id, judul, mapel, bab, kelas_sasaran, status)
VALUES
  (1, 1, 'Matriks dan Transformasi', 'Matematika', 'Bab 4', 'XII MIPA 1', 'siap'),
  (2, 1, 'Fungsi dan Komposisi', 'Matematika', 'Bab 2', 'XII MIPA 1', 'siap'),
  (3, 1, 'Latihan Penguatan Matriks', 'Matematika', 'Bab 4', 'XII MIPA 2', 'draf')
ON CONFLICT (id) DO UPDATE SET judul = EXCLUDED.judul;

INSERT INTO public.soal (id, kuis_id, tipe, teks, bloom, kesulitan, durasi_detik, pembahasan)
VALUES
  (1, 1, 'pilihan_ganda', 'Jika matriks A = [[2, 1], [0, 3]], determinan matriks A adalah?', 'C2', 'mudah', 20, 'det(A) = (2 x 3) - (1 x 0) = 6.'),
  (2, 1, 'pilihan_ganda', 'Hasil penjumlahan matriks [[4, -2], [1, 5]] + [[2, 6], [3, -1]] adalah?', 'C3', 'sedang', 30, 'Jumlahkan elemen seletak pada kedua matriks.'),
  (3, 2, 'pilihan_ganda', 'Jika h(x) = 3x - 2 dan k(x) = x + 5, berapakah nilai (h o k)(2)?', 'C4', 'sulit', 45, 'k(2) = 7, kemudian h(7) = 19.')
ON CONFLICT (id) DO UPDATE SET teks = EXCLUDED.teks;

INSERT INTO public.opsi (soal_id, huruf, teks, is_kunci)
VALUES
  (1, 'A', '5', FALSE), (1, 'B', '6', TRUE), (1, 'C', '3', FALSE), (1, 'D', '2', FALSE),
  (2, 'A', '[[6, 4], [4, 4]]', TRUE), (2, 'B', '[[6, 8], [4, 6]]', FALSE), (2, 'C', '[[2, 4], [-2, 4]]', FALSE), (2, 'D', '[[8, 4], [2, 4]]', FALSE),
  (3, 'A', '13', FALSE), (3, 'B', '19', TRUE), (3, 'C', '11', FALSE), (3, 'D', '15', FALSE)
ON CONFLICT (soal_id, huruf) DO UPDATE SET teks = EXCLUDED.teks, is_kunci = EXCLUDED.is_kunci;

INSERT INTO public.siswa (kelas_id, nama, nis, tim_default)
VALUES
  (1, 'Andi Pratama', '20261001', 'A'), (1, 'Bunga Lestari', '20261002', 'B'),
  (1, 'Citra Anggraini', '20261003', 'C'), (1, 'Dimas Saputra', '20261004', 'D'),
  (1, 'Eka Putri', '20261005', 'A'), (1, 'Fajar Ramadhan', '20261006', 'B'),
  (1, 'Gita Permata', '20261007', 'C'), (1, 'Hendra Wijaya', '20261008', 'D'),
  (1, 'Intan Safitri', '20261009', 'A'), (1, 'Joko Kurniawan', '20261010', 'B'),
  (2, 'Kirana Dewi', '20262001', 'C'), (2, 'Lukman Hakim', '20262002', 'D'),
  (2, 'Maya Sari', '20262003', 'A'), (2, 'Nanda Putra', '20262004', 'B'),
  (2, 'Oki Setiawan', '20262005', 'C'), (2, 'Puspa Melati', '20262006', 'D'),
  (2, 'Qori Amalia', '20262007', 'A'), (2, 'Rizki Firmansyah', '20262008', 'B'),
  (2, 'Salsa Nabila', '20262009', 'C'), (2, 'Teguh Santoso', '20262010', 'D')
ON CONFLICT (kelas_id, nis) DO UPDATE SET nama = EXCLUDED.nama;

-- Sinkronkan sequence identity setelah insert ID eksplisit
SELECT setval(pg_get_serial_sequence('public.guru', 'id'), COALESCE((SELECT MAX(id) FROM public.guru), 1), true);
SELECT setval(pg_get_serial_sequence('public.kelas', 'id'), COALESCE((SELECT MAX(id) FROM public.kelas), 1), true);
SELECT setval(pg_get_serial_sequence('public.kuis', 'id'), COALESCE((SELECT MAX(id) FROM public.kuis), 1), true);
SELECT setval(pg_get_serial_sequence('public.soal', 'id'), COALESCE((SELECT MAX(id) FROM public.soal), 1), true);
SELECT setval(pg_get_serial_sequence('public.opsi', 'id'), COALESCE((SELECT MAX(id) FROM public.opsi), 1), true);
SELECT setval(pg_get_serial_sequence('public.siswa', 'id'), COALESCE((SELECT MAX(id) FROM public.siswa), 1), true);
