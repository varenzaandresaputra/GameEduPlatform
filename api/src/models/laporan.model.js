import { query } from "../config/db.js";

export const laporanKelas = async (guruId, kelasId) => {
  const [kelas] = await query("SELECT id, nama FROM kelas WHERE id = ? AND guru_id = ?", [kelasId, guruId]);
  if (!kelas) return null;
  const perBloom = await query(
    `SELECT so.bloom, ROUND(AVG(j.benar) * 100) AS persen_benar, COUNT(*) AS jumlah_jawaban
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = ? GROUP BY so.bloom ORDER BY so.bloom`,
    [kelasId],
  );
  const siswa = await query(
    `SELECT sw.id, sw.nama, COUNT(j.id) AS jumlah_jawaban,
            COALESCE(ROUND(AVG(j.benar) * 100), 0) AS akurasi
     FROM siswa sw LEFT JOIN jawaban j ON j.siswa_id = sw.id
     WHERE sw.kelas_id = ? GROUP BY sw.id ORDER BY sw.nama`,
    [kelasId],
  );
  const miskonsepsi = await query(
    `SELECT so.id AS soal_id, so.teks, so.bloom, COUNT(*) AS jumlah_yakin_salah
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = ? AND j.yakin = 'yakin' AND j.benar = FALSE
     GROUP BY so.id ORDER BY jumlah_yakin_salah DESC`,
    [kelasId],
  );
  const hardestQuestions = await query(
    `SELECT so.id AS soal_id, so.teks, so.bloom,
            ROUND(AVG(j.benar) * 100) AS persen_benar,
            COUNT(*) AS jumlah_jawaban,
            (SELECT o2.huruf FROM jawaban j2
             JOIN opsi o2 ON o2.id = j2.opsi_id
             WHERE j2.soal_id = so.id AND j2.siswa_id IN (
               SELECT id FROM siswa WHERE kelas_id = ?
             ) AND j2.benar = FALSE
             GROUP BY o2.huruf ORDER BY COUNT(*) DESC LIMIT 1) AS pengecoh
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     JOIN siswa sw ON sw.id = j.siswa_id
     WHERE sw.kelas_id = ?
     GROUP BY so.id ORDER BY persen_benar ASC, jumlah_jawaban DESC LIMIT 10`,
    [kelasId, kelasId],
  );
  const [ringkasan] = await query(
    `SELECT
       (SELECT COUNT(DISTINCT se.id) FROM sesi se
        JOIN peserta_sesi ps ON ps.sesi_id = se.id
        JOIN siswa sw ON sw.id = ps.siswa_id
        WHERE sw.kelas_id = ? AND se.status = 'selesai') AS sesi_selesai,
       (SELECT COALESCE(ROUND(AVG(ps.poin)), 0) FROM peserta_sesi ps
        JOIN siswa sw ON sw.id = ps.siswa_id
        WHERE sw.kelas_id = ?) AS rata_rata_skor,
       (SELECT COUNT(DISTINCT j.siswa_id) FROM jawaban j
        JOIN siswa sw ON sw.id = j.siswa_id
        WHERE sw.kelas_id = ?) AS siswa_aktif,
       (SELECT COUNT(*) FROM siswa WHERE kelas_id = ?) AS jumlah_siswa,
       (SELECT COALESCE(ROUND(AVG(j.benar) * 100), 0) FROM jawaban j
        JOIN soal so ON so.id = j.soal_id JOIN siswa sw ON sw.id = j.siswa_id
        WHERE sw.kelas_id = ? AND so.bloom IN ('C4', 'C5', 'C6')) AS akurasi_hots`,
    [kelasId, kelasId, kelasId, kelasId, kelasId],
  );
  return { kelas, ringkasan, perBloom, siswa, miskonsepsi, hardestQuestions };
};
