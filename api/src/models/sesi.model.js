import { execute, query } from "../config/db.js";

function roomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export const listSesi = (guruId, status) =>
  query(
    `SELECT se.*, k.judul AS judul_kuis, kl.nama AS nama_kelas,
            (SELECT COUNT(*)::int FROM peserta_sesi ps WHERE ps.sesi_id = se.id) AS jumlah_peserta,
            (SELECT COUNT(*)::int FROM percobaan_sesi p WHERE p.sesi_id = se.id) AS jumlah_percobaan
     FROM sesi se JOIN kuis k ON k.id = se.kuis_id JOIN kelas kl ON kl.id = se.kelas_id
     WHERE se.guru_id = $1 AND ($2::text IS NULL OR se.status = $2)
     ORDER BY se.created_at DESC`,
    [guruId, status || null],
  );

export const createSesi = async (guruId, body) => {
  const rows = await query(
    `INSERT INTO sesi (guru_id, kuis_id, kelas_id, nama, template, mode, kode_room, status, jadwal)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [guruId, body.kuisId, body.kelasId, body.nama, body.template || "speed_clash",
      body.mode || "arena", roomCode(), body.status || "draf", body.jadwal || null],
  );
  return getSesi(guruId, rows[0].id);
};

export const getSesi = async (guruId, id) => {
  const rows = await query(
    `SELECT se.*, k.judul AS judul_kuis, kl.nama AS nama_kelas
     FROM sesi se JOIN kuis k ON k.id = se.kuis_id JOIN kelas kl ON kl.id = se.kelas_id
     WHERE se.id = $1 AND se.guru_id = $2`,
    [id, guruId],
  );
  if (!rows[0]) return null;
  rows[0].peserta = await query(
    `SELECT ps.*, sw.nama, sw.nis FROM peserta_sesi ps JOIN siswa sw ON sw.id = ps.siswa_id
     WHERE ps.sesi_id = $1 ORDER BY ps.poin DESC`,
    [id],
  );
  rows[0].percobaan = await listSessionAttempts(guruId, id);
  return rows[0];
};

export async function listSessionAttempts(guruId, sessionId) {
  const session = await query(
    "SELECT id FROM sesi WHERE id = $1 AND guru_id = $2",
    [sessionId, guruId],
  );
  if (!session.length) return null;
  const attempts = await query(
    `SELECT id, nomor, status, mulai_at, selesai_at
     FROM percobaan_sesi WHERE sesi_id = $1 ORDER BY nomor DESC`,
    [sessionId],
  );
  for (const attempt of attempts) {
    attempt.nomor = Number(attempt.nomor);
    attempt.peserta = await query(
      `SELECT sw.id AS "siswaId", sw.nama, pp.tim, pp.poin
       FROM peserta_percobaan pp JOIN siswa sw ON sw.id = pp.siswa_id
       WHERE pp.percobaan_id = $1 ORDER BY pp.poin DESC, sw.nama`,
      [attempt.id],
    );
  }
  return attempts;
}

export const updateSesi = async (guruId, id, body) => {
  const columns = {
    kuisId: "kuis_id", kelasId: "kelas_id", nama: "nama", template: "template",
    mode: "mode", status: "status", jadwal: "jadwal",
  };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return getSesi(guruId, id);
  const values = fields.map((key) => body[key] ?? null);
  values.push(id, guruId);
  await query(
    `UPDATE sesi SET ${fields.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
     WHERE id = $${fields.length + 1} AND guru_id = $${fields.length + 2}`,
    values,
  );
  return getSesi(guruId, id);
};

export const deleteSesi = (guruId, id) =>
  execute("DELETE FROM sesi WHERE id = $1 AND guru_id = $2", [id, guruId])
    .then((result) => result.rowCount > 0);

export const getSesiAktifSiswa = (kelasId) =>
  query(
    `SELECT se.id, se.nama, se.template, se.mode, se.kode_room, se.status, se.jadwal,
            k.judul AS judul_kuis
     FROM sesi se JOIN kuis k ON k.id = se.kuis_id
     WHERE se.kelas_id = $1 AND se.status IN ('terjadwal', 'berlangsung')
     ORDER BY se.jadwal`,
    [kelasId],
  );

export const joinSesi = async (kelasId, siswaId, kodeRoom) => {
  const rows = await query(
    `SELECT se.id, se.status, sw.tim_default FROM sesi se
     JOIN siswa sw ON sw.id = $1 AND sw.kelas_id = se.kelas_id
     WHERE se.kode_room = $2 AND se.status IN ('terjadwal', 'berlangsung')`,
    [siswaId, kodeRoom],
  );
  if (!rows[0]) return null;
  await query(
    `INSERT INTO peserta_sesi (sesi_id, siswa_id, tim)
     VALUES ($1, $2, $3) ON CONFLICT (sesi_id, siswa_id) DO NOTHING`,
    [rows[0].id, siswaId, rows[0].tim_default],
  );
  return query(
    "SELECT id, sesi_id, siswa_id, tim, poin FROM peserta_sesi WHERE sesi_id = $1 AND siswa_id = $2",
    [rows[0].id, siswaId],
  ).then((result) => ({ ...result[0], status: rows[0].status }));
};
