import { query } from "../config/db.js";

export const listKelas = (guruId) =>
  query(
    `SELECT k.*, COUNT(s.id) AS jumlah_siswa FROM kelas k
     LEFT JOIN siswa s ON s.kelas_id = k.id
     WHERE k.guru_id = ? GROUP BY k.id ORDER BY k.nama`,
    [guruId],
  );

export const createKelas = async (guruId, body) => {
  const kodeGabung = body.kodeGabung || `GME-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const result = await query(
    "INSERT INTO kelas (guru_id, nama, tahun_ajaran, kode_gabung) VALUES (?, ?, ?, ?)",
    [guruId, body.nama, body.tahunAjaran, kodeGabung],
  );
  return query("SELECT * FROM kelas WHERE id = ?", [result.insertId]).then((rows) => rows[0]);
};

export const updateKelas = async (guruId, id, body) => {
  const columns = { nama: "nama", tahunAjaran: "tahun_ajaran", kodeGabung: "kode_gabung" };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return null;
  const values = fields.map((key) => body[key]);
  values.push(id, guruId);
  await query(
    `UPDATE kelas SET ${fields.map((key) => `${columns[key]} = ?`).join(", ")} WHERE id = ? AND guru_id = ?`,
    values,
  );
  return query("SELECT * FROM kelas WHERE id = ? AND guru_id = ?", [id, guruId]).then((rows) => rows[0]);
};

export const deleteKelas = (guruId, id) =>
  query("DELETE FROM kelas WHERE id = ? AND guru_id = ?", [id, guruId]).then((result) => result.affectedRows > 0);

export const listSiswa = (guruId, kelasId) =>
  query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id WHERE k.guru_id = ? AND k.id = ? ORDER BY sw.nama`,
    [guruId, kelasId],
  );

export const createSiswa = async (guruId, kelasId, body) => {
  const [kelas] = await query("SELECT id FROM kelas WHERE id = ? AND guru_id = ?", [kelasId, guruId]);
  if (!kelas) return null;
  const result = await query(
    "INSERT INTO siswa (kelas_id, nama, nis, tim_default) VALUES (?, ?, ?, ?)",
    [kelasId, body.nama, body.nis, body.timDefault || "A"],
  );
  return query(
    "SELECT id, kelas_id, nama, nis, tim_default, login_terakhir FROM siswa WHERE id = ?",
    [result.insertId],
  ).then((rows) => rows[0]);
};

export const updateSiswa = async (guruId, kelasId, siswaId, body) => {
  const columns = { nama: "nama", nis: "nis", timDefault: "tim_default" };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return null;
  const values = fields.map((key) => body[key]);
  values.push(siswaId, kelasId, guruId);
  await query(
    `UPDATE siswa sw JOIN kelas k ON k.id = sw.kelas_id
     SET ${fields.map((key) => `sw.${columns[key]} = ?`).join(", ")}
     WHERE sw.id = ? AND sw.kelas_id = ? AND k.guru_id = ?`,
    values,
  );
  return query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE sw.id = ? AND sw.kelas_id = ? AND k.guru_id = ?`,
    [siswaId, kelasId, guruId],
  ).then((rows) => rows[0]);
};

export const deleteSiswa = (guruId, kelasId, siswaId) =>
  query(
    `DELETE sw FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE sw.id = ? AND sw.kelas_id = ? AND k.guru_id = ?`,
    [siswaId, kelasId, guruId],
  ).then((result) => result.affectedRows > 0);

export const getSiswa = (guruId, siswaId) =>
  query(
    `SELECT sw.id, sw.kelas_id, sw.nama, sw.nis, sw.tim_default, sw.login_terakhir
     FROM siswa sw JOIN kelas k ON k.id = sw.kelas_id
     WHERE sw.id = ? AND k.guru_id = ?`,
    [siswaId, guruId],
  ).then((rows) => rows[0]);
