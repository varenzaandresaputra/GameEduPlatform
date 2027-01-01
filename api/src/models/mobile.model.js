import { query, withTransaction } from "../config/db.js";

export const findSiswaByKelasDanNis = async (kodeKelas, nis) => {
  const rows = await query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, k.nama AS nama_kelas
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE k.kode_gabung = $1 AND sw.nis = $2`,
    [kodeKelas, nis],
  );
  return rows[0];
};

export const updateLoginTerakhir = (siswaId) =>
  query("UPDATE siswa SET login_terakhir = NOW() WHERE id = $1", [siswaId]);

export const getBeranda = async (siswaId, kelasId) => {
  const [siswa] = await query(
    "SELECT sw.id, sw.nama, sw.nis, sw.tim_default, k.nama AS kelas FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id WHERE sw.id = $1",
    [siswaId],
  );
  const sesi = await query(
    `SELECT id, nama, template, kode_room, status FROM sesi
     WHERE kelas_id = $1 AND status IN ('terjadwal', 'berlangsung') ORDER BY jadwal`,
    [kelasId],
  );
  const statistik = await query(
    `SELECT COUNT(*)::int AS jumlah_latihan, COALESCE(AVG(skor), 0)::float AS rata_rata_skor
     FROM latihan WHERE siswa_id = $1 AND selesai_at IS NOT NULL`,
    [siswaId],
  );
  const latihanTerakhir = await query(
    `SELECT l.id, l.skor, l.mulai_at, l.selesai_at, k.id AS kuis_id, k.judul
     FROM latihan l JOIN kuis k ON k.id = l.kuis_id
     WHERE l.siswa_id = $1 ORDER BY l.mulai_at DESC LIMIT 5`,
    [siswaId],
  );
  return { siswa, sesi, statistik: statistik[0], latihanTerakhir };
};

export const listLatihan = (kelasId) =>
  query(
    `SELECT k.id, k.judul, k.mapel, k.bab, k.kelas_sasaran,
            COUNT(DISTINCT s.id)::int AS jumlah_soal
     FROM kuis k LEFT JOIN soal s ON s.kuis_id = k.id
     WHERE k.status = 'siap' AND (k.kelas_sasaran IS NULL OR k.kelas_sasaran = (
       SELECT nama FROM kelas WHERE id = $1
     ))
     GROUP BY k.id ORDER BY k.updated_at DESC`,
    [kelasId],
  );

export const ownsPublishedKuis = async (kuisId, kelasId) => {
  const rows = await query(
    `SELECT k.id FROM kuis k JOIN kelas kl ON kl.id = $1
     WHERE k.id = $2 AND k.status = 'siap'
       AND (k.kelas_sasaran IS NULL OR k.kelas_sasaran = kl.nama)`,
    [kelasId, kuisId],
  );
  return rows.length > 0;
};

export const startLatihan = async (siswaId, kuisId) => {
  const rows = await query(
    "INSERT INTO latihan (siswa_id, kuis_id) VALUES ($1, $2) RETURNING *",
    [siswaId, kuisId],
  );
  return rows[0];
};

export const getLatihan = async (siswaId, latihanId) => {
  const rows = await query(
    `SELECT l.*, k.judul FROM latihan l JOIN kuis k ON k.id = l.kuis_id
     WHERE l.id = $1 AND l.siswa_id = $2`,
    [latihanId, siswaId],
  );
  return rows[0];
};

export async function saveLatihanAnswer(siswaId, latihanId, body) {
  return withTransaction(async (client) => {
    const attempts = await client.query(
      "SELECT id, kuis_id, selesai_at FROM latihan WHERE id = $1 AND siswa_id = $2 FOR UPDATE",
      [latihanId, siswaId],
    );
    const attempt = attempts.rows[0];
    if (!attempt || attempt.selesai_at) return null;
    const questions = await client.query(
      "SELECT id, tipe FROM soal WHERE id = $1 AND kuis_id = $2",
      [body.soalId, attempt.kuis_id],
    );
    if (!questions.rows.length) {
      const error = new Error("Soal tidak ditemukan pada kuis ini");
      error.status = 404;
      throw error;
    }
    let benar = false;
    let opsiId = null;
    if (body.opsiId) {
      const options = await client.query(
        "SELECT id, is_kunci FROM opsi WHERE id = $1 AND soal_id = $2",
        [body.opsiId, body.soalId],
      );
      if (!options.rows.length) {
        const error = new Error("Opsi tidak ditemukan pada soal ini");
        error.status = 400;
        throw error;
      }
      opsiId = options.rows[0].id;
      benar = Boolean(options.rows[0].is_kunci);
    } else if (body.isian !== undefined) {
      const keys = await client.query(
        "SELECT teks FROM opsi WHERE soal_id = $1 AND is_kunci = TRUE LIMIT 1",
        [body.soalId],
      );
      benar = Boolean(keys.rows[0] && keys.rows[0].teks.trim().toLowerCase() === String(body.isian).trim().toLowerCase());
    }
    await client.query(
      `INSERT INTO jawaban (siswa_id, soal_id, opsi_id, latihan_id, isian, benar, waktu_ms, yakin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [siswaId, body.soalId, opsiId, latihanId, body.isian ?? null, benar,
        body.waktuMs || 0, body.yakin || null],
    );
    await client.query(
      "UPDATE latihan SET skor = skor + $1 WHERE id = $2",
      [benar ? 100 : 0, latihanId],
    );
    return { benar };
  });
}

export async function getHasilLatihan(siswaId, latihanId) {
  const attempt = await getLatihan(siswaId, latihanId);
  if (!attempt) return null;
  const aggregate = await query(
    `SELECT COUNT(*)::int AS jumlah_dijawab,
            COALESCE(SUM(j.benar::int), 0)::int AS jumlah_benar,
            COALESCE(ROUND(AVG(j.benar::int) * 100), 0)::int AS akurasi
     FROM jawaban j WHERE j.latihan_id = $1`,
    [latihanId],
  );
  const perBloom = await query(
    `SELECT so.bloom,
            COUNT(*)::int AS jumlah_jawaban,
            COALESCE(ROUND(AVG(j.benar::int) * 100), 0)::int AS persen_benar
     FROM jawaban j JOIN soal so ON so.id = j.soal_id
     WHERE j.latihan_id = $1 GROUP BY so.bloom ORDER BY so.bloom`,
    [latihanId],
  );
  const jawabanSalah = await query(
    `SELECT j.soal_id, so.teks FROM jawaban j JOIN soal so ON so.id = j.soal_id
     WHERE j.latihan_id = $1 AND j.benar = FALSE`,
    [latihanId],
  );
  return { latihan: attempt, ringkasan: aggregate[0], perBloom, jawabanSalah };
}

export const finishLatihan = (siswaId, latihanId) =>
  query(
    "UPDATE latihan SET selesai_at = NOW() WHERE id = $1 AND siswa_id = $2 AND selesai_at IS NULL",
    [latihanId, siswaId],
  );

export const getPeringkat = (kelasId, period) => {
  const interval = period === "bulan" ? "INTERVAL '1 month'" : period === "semua" ? null : "INTERVAL '7 days'";
  const filter = interval ? `AND j.created_at >= NOW() - ${interval}` : "";
  return query(
    `SELECT sw.id, sw.nama, sw.tim_default AS tim,
            COALESCE(SUM(CASE WHEN j.benar THEN 100 ELSE 0 END), 0)::int AS poin,
            COUNT(j.id)::int AS jumlah_jawaban
     FROM siswa sw LEFT JOIN jawaban j ON j.siswa_id = sw.id ${filter}
     WHERE sw.kelas_id = $1 GROUP BY sw.id, sw.nama, sw.tim_default ORDER BY poin DESC, sw.nama`,
    [kelasId],
  );
};
