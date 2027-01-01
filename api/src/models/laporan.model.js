import { query } from "../config/db.js";

export const laporanKelas = async (guruId, kelasId) => {
  const [kelas] = await query("SELECT id, nama FROM kelas WHERE id = $1 AND guru_id = $2", [kelasId, guruId]);
  if (!kelas) return null;
  const perBloom = await query(
    `SELECT so.bloom,
            ROUND(AVG(j.benar::int) * 100)::int AS persen_benar,
            COUNT(*)::int AS jumlah_jawaban
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = $1 GROUP BY so.bloom ORDER BY so.bloom`,
    [kelasId],
  );
  const siswa = await query(
    `SELECT sw.id, sw.nama,
            COUNT(j.id)::int AS jumlah_jawaban,
            COALESCE(ROUND(AVG(j.benar::int) * 100), 0)::int AS akurasi
     FROM siswa sw LEFT JOIN jawaban j ON j.siswa_id = sw.id
     WHERE sw.kelas_id = $1 GROUP BY sw.id, sw.nama ORDER BY sw.nama`,
    [kelasId],
  );
  const miskonsepsi = await query(
    `SELECT so.id AS soal_id, so.teks, so.bloom, COUNT(*)::int AS jumlah_yakin_salah
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = $1 AND j.yakin = 'yakin' AND j.benar = FALSE
     GROUP BY so.id, so.teks, so.bloom ORDER BY jumlah_yakin_salah DESC`,
    [kelasId],
  );
  const hardestQuestions = await query(
    `SELECT so.id AS soal_id, so.teks, so.bloom,
            ROUND(AVG(j.benar::int) * 100)::int AS persen_benar,
            COUNT(*)::int AS jumlah_jawaban,
            (SELECT o2.huruf FROM jawaban j2
             JOIN opsi o2 ON o2.id = j2.opsi_id
             WHERE j2.soal_id = so.id AND j2.siswa_id IN (
               SELECT id FROM siswa WHERE kelas_id = $1
             ) AND j2.benar = FALSE
             GROUP BY o2.huruf ORDER BY COUNT(*) DESC LIMIT 1) AS pengecoh
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = $1
     GROUP BY so.id, so.teks, so.bloom ORDER BY persen_benar ASC, jumlah_jawaban DESC LIMIT 10`,
    [kelasId],
  );
  const [ringkasan] = await query(
    `SELECT
       (SELECT COUNT(DISTINCT se.id)::int FROM sesi se
        JOIN peserta_sesi ps ON ps.sesi_id = se.id
        JOIN siswa sw ON sw.id = ps.siswa_id
        WHERE sw.kelas_id = $1 AND se.status = 'selesai') AS sesi_selesai,
       (SELECT COALESCE(ROUND(AVG(ps.poin)), 0)::int FROM peserta_sesi ps
        JOIN siswa sw ON sw.id = ps.siswa_id
        WHERE sw.kelas_id = $1) AS rata_rata_skor,
       (SELECT COUNT(DISTINCT j.siswa_id)::int FROM jawaban j
        JOIN siswa sw ON sw.id = j.siswa_id
        WHERE sw.kelas_id = $1) AS siswa_aktif,
       (SELECT COUNT(*)::int FROM siswa WHERE kelas_id = $1) AS jumlah_siswa,
       (SELECT COALESCE(ROUND(AVG(j.benar::int) * 100), 0)::int FROM jawaban j
        JOIN soal so ON so.id = j.soal_id JOIN siswa sw ON sw.id = j.siswa_id
        WHERE sw.kelas_id = $1 AND so.bloom IN ('C4', 'C5', 'C6')) AS akurasi_hots`,
    [kelasId],
  );
  return { kelas, ringkasan, perBloom, siswa, miskonsepsi, hardestQuestions };
};
