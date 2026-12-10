import { query, withTransaction } from "../config/db.js";

export const findSiswaByKelasDanNis = async (kodeKelas, nis) => {
  const rows = await query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, k.nama AS nama_kelas
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE k.kode_gabung = ? AND sw.nis = ?`,
    [kodeKelas, nis],
  );
  return rows[0];
};

export const updateLoginTerakhir = (siswaId) =>
  query("UPDATE siswa SET login_terakhir = NOW() WHERE id = ?", [siswaId]);

export const getBeranda = async (siswaId, kelasId) => {
  const [siswa] = await query(
    "SELECT sw.id, sw.nama, sw.nis, sw.tim_default, k.nama AS kelas FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id WHERE sw.id = ?",
    [siswaId],
  );
  const sesi = await query(
    `SELECT id, nama, template, kode_room, status FROM sesi
     WHERE kelas_id = ? AND status IN ('terjadwal', 'berlangsung') ORDER BY jadwal`,
    [kelasId],
  );
  const statistik = await query(
    `SELECT COUNT(*) AS jumlah_latihan, COALESCE(AVG(skor), 0) AS rata_rata_skor
     FROM latihan WHERE siswa_id = ? AND selesai_at IS NOT NULL`,
    [siswaId],
  );
  const latihanTerakhir = await query(
    `SELECT l.id, l.skor, l.mulai_at, l.selesai_at, k.id AS kuis_id, k.judul
     FROM latihan l JOIN kuis k ON k.id = l.kuis_id
     WHERE l.siswa_id = ? ORDER BY l.mulai_at DESC LIMIT 5`,
    [siswaId],
  );
  return { siswa, sesi, statistik: statistik[0], latihanTerakhir };
};

export const listLatihan = (kelasId) =>
  query(
    `SELECT DISTINCT k.id, k.judul, k.mapel, k.bab, k.kelas_sasaran,
            COUNT(DISTINCT s.id) AS jumlah_soal
     FROM kuis k LEFT JOIN soal s ON s.kuis_id = k.id
     WHERE k.status = 'siap' AND (k.kelas_sasaran IS NULL OR k.kelas_sasaran = (
       SELECT nama FROM kelas WHERE id = ?
     ))
     GROUP BY k.id ORDER BY k.updated_at DESC`,
    [kelasId],
  );

export const ownsPublishedKuis = async (kuisId, kelasId) => {
  const rows = await query(
    `SELECT k.id FROM kuis k JOIN kelas kl ON kl.id = ?
     WHERE k.id = ? AND k.status = 'siap'
       AND (k.kelas_sasaran IS NULL OR k.kelas_sasaran = kl.nama)`,
    [kelasId, kuisId],
  );
  return rows.length > 0;
};

export const startLatihan = async (siswaId, kuisId) => {
  const result = await query("INSERT INTO latihan (siswa_id, kuis_id) VALUES (?, ?)", [siswaId, kuisId]);
  const latihan = await query("SELECT * FROM latihan WHERE id = ?", [result.insertId]);
  return latihan[0];
};

export const getLatihan = async (siswaId, latihanId) => {
  const rows = await query(
    `SELECT l.*, k.judul FROM latihan l JOIN kuis k ON k.id = l.kuis_id
     WHERE l.id = ? AND l.siswa_id = ?`,
    [latihanId, siswaId],
  );
  return rows[0];
};

export async function saveLatihanAnswer(siswaId, latihanId, body) {
  return withTransaction(async (connection) => {
    const [attempts] = await connection.execute(
      "SELECT id, kuis_id, selesai_at FROM latihan WHERE id = ? AND siswa_id = ? FOR UPDATE",
      [latihanId, siswaId],
    );
    const attempt = attempts[0];
    if (!attempt || attempt.selesai_at) return null;
    const [questions] = await connection.execute(
      "SELECT id, tipe FROM soal WHERE id = ? AND kuis_id = ?",
      [body.soalId, attempt.kuis_id],
    );
    if (!questions.length) {
      const error = new Error("Soal tidak ditemukan pada kuis ini");
      error.status = 404;
      throw error;
    }
    let benar = false;
    let opsiId = null;
    if (body.opsiId) {
      const [options] = await connection.execute(
        `SELECT id, is_kunci FROM opsi WHERE id = ? AND soal_id = ?`,
        [body.opsiId, body.soalId],
      );
      if (!options.length) {
        const error = new Error("Opsi tidak ditemukan pada soal ini");
        error.status = 400;
        throw error;
      }
      opsiId = options[0].id;
      benar = Boolean(options[0].is_kunci);
    } else if (body.isian !== undefined) {
      const [keys] = await connection.execute(
        "SELECT teks FROM opsi WHERE soal_id = ? AND is_kunci = TRUE LIMIT 1",
        [body.soalId],
      );
      benar = Boolean(keys[0] && keys[0].teks.trim().toLowerCase() === String(body.isian).trim().toLowerCase());
    }
    await connection.execute(
      `INSERT INTO jawaban (siswa_id, soal_id, opsi_id, latihan_id, isian, benar, waktu_ms, yakin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [siswaId, body.soalId, opsiId, latihanId, body.isian ?? null, benar,
        body.waktuMs || 0, body.yakin || null],
    );
    await connection.execute(
      "UPDATE latihan SET skor = skor + ? WHERE id = ?",
      [benar ? 100 : 0, latihanId],
    );
    return { benar };
  });
}

export async function getHasilLatihan(siswaId, latihanId) {
  const attempt = await getLatihan(siswaId, latihanId);
  if (!attempt) return null;
  const [aggregate] = await query(
    `SELECT COUNT(*) AS jumlah_dijawab, SUM(j.benar) AS jumlah_benar,
            ROUND(AVG(j.benar) * 100) AS akurasi
     FROM jawaban j WHERE j.latihan_id = ?`,
    [latihanId],
  );
  const perBloom = await query(
    `SELECT so.bloom, COUNT(*) AS jumlah_jawaban,
            ROUND(AVG(j.benar) * 100) AS persen_benar
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     WHERE j.latihan_id = ? GROUP BY so.bloom ORDER BY so.bloom`,
    [latihanId],
  );
  const jawabanSalah = await query(
    `SELECT j.soal_id, so.teks FROM jawaban j JOIN soal so ON so.id = j.soal_id
     WHERE j.latihan_id = ? AND j.benar = FALSE`,
    [latihanId],
  );
  return { latihan: attempt, ringkasan: aggregate[0], perBloom, jawabanSalah };
}

export const finishLatihan = (siswaId, latihanId) =>
  query(
    "UPDATE latihan SET selesai_at = NOW() WHERE id = ? AND siswa_id = ? AND selesai_at IS NULL",
    [latihanId, siswaId],
  );

export const getPeringkat = (kelasId, period) => {
  const interval = period === "bulan" ? "INTERVAL 1 MONTH" : period === "semua" ? null : "INTERVAL 7 DAY";
  const filter = interval ? `AND j.created_at >= DATE_SUB(NOW(), ${interval})` : "";
  return query(
    `SELECT sw.id, sw.nama, sw.tim_default AS tim, COALESCE(SUM(j.benar * 100), 0) AS poin,
            COUNT(j.id) AS jumlah_jawaban
     FROM siswa sw LEFT JOIN jawaban j ON j.siswa_id = sw.id ${filter}
     WHERE sw.kelas_id = ? GROUP BY sw.id ORDER BY poin DESC, sw.nama`,
    [kelasId],
  );
};

