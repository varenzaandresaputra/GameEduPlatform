import { execute, query } from "../config/db.js";

export const listKelas = (guruId) =>
  query(
    `SELECT k.*, COUNT(s.id)::int AS jumlah_siswa FROM kelas k
     LEFT JOIN siswa s ON s.kelas_id = k.id
     WHERE k.guru_id = $1 GROUP BY k.id ORDER BY k.nama`,
    [guruId],
  );

export const createKelas = async (guruId, body) => {
  const kodeGabung = body.kodeGabung || `GME-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const rows = await query(
    "INSERT INTO kelas (guru_id, nama, tahun_ajaran, kode_gabung) VALUES ($1, $2, $3, $4) RETURNING *",
    [guruId, body.nama, body.tahunAjaran, kodeGabung],
  );
  return rows[0];
};

export const updateKelas = async (guruId, id, body) => {
  const columns = { nama: "nama", tahunAjaran: "tahun_ajaran", kodeGabung: "kode_gabung" };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return null;
  const values = fields.map((key) => body[key]);
  values.push(id, guruId);
  const rows = await query(
    `UPDATE kelas SET ${fields.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
     WHERE id = $${fields.length + 1} AND guru_id = $${fields.length + 2}
     RETURNING *`,
    values,
  );
  return rows[0];
};

export const deleteKelas = (guruId, id) =>
  execute("DELETE FROM kelas WHERE id = $1 AND guru_id = $2", [id, guruId])
    .then((result) => result.rowCount > 0);

export const listSiswa = (guruId, kelasId) =>
  query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id WHERE k.guru_id = $1 AND k.id = $2 ORDER BY sw.nama`,
    [guruId, kelasId],
  );

export const createSiswa = async (guruId, kelasId, body) => {
  const kelas = await query("SELECT id FROM kelas WHERE id = $1 AND guru_id = $2", [kelasId, guruId]);
  if (!kelas.length) return null;
  const rows = await query(
    `INSERT INTO siswa (kelas_id, nama, nis, tim_default)
     VALUES ($1, $2, $3, $4)
     RETURNING id, kelas_id, nama, nis, tim_default, login_terakhir`,
    [kelasId, body.nama, body.nis, body.timDefault || "A"],
  );
  return rows[0];
};

export const updateSiswa = async (guruId, kelasId, siswaId, body) => {
  const columns = { nama: "nama", nis: "nis", timDefault: "tim_default" };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return null;
  const values = fields.map((key) => body[key]);
  values.push(siswaId, kelasId, guruId);
  const rows = await query(
    `UPDATE siswa sw
     SET ${fields.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
     FROM kelas k
     WHERE sw.kelas_id = k.id AND sw.id = $${fields.length + 1} AND sw.kelas_id = $${fields.length + 2} AND k.guru_id = $${fields.length + 3}
     RETURNING sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir`,
    values,
  );
  return rows[0];
};

export const deleteSiswa = (guruId, kelasId, siswaId) =>
  execute(
    `DELETE FROM siswa sw USING kelas k
     WHERE sw.kelas_id = k.id AND sw.id = $1 AND sw.kelas_id = $2 AND k.guru_id = $3`,
    [siswaId, kelasId, guruId],
  ).then((result) => result.rowCount > 0);

export const getSiswa = (guruId, siswaId) =>
  query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE sw.id = $1 AND k.guru_id = $2`,
    [siswaId, guruId],
  ).then((rows) => rows[0]);
