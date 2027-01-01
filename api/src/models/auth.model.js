import { execute, query } from "../config/db.js";

export const findGuruByEmail = (email) =>
  query("SELECT * FROM guru WHERE email = $1 LIMIT 1", [email]).then((rows) => rows[0]);

export const getGuruById = (id) =>
  query("SELECT id, nama, email, mapel, sekolah FROM guru WHERE id = $1", [id]).then((rows) => rows[0]);

export const listGuru = () =>
  query("SELECT id, nama, email, mapel, sekolah, created_at FROM guru ORDER BY nama");

export const createGuru = async ({ nama, email, passwordHash, mapel = null, sekolah = null }) => {
  const rows = await query(
    `INSERT INTO guru (nama, email, password_hash, mapel, sekolah)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nama, email, mapel, sekolah`,
    [nama, email, passwordHash, mapel, sekolah],
  );
  return rows[0];
};

export const updateGuru = async (id, body) => {
  const columns = { nama: "nama", email: "email", mapel: "mapel", sekolah: "sekolah" };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
  if (!fields.length) return getGuruById(id);
  const values = fields.map((key) => body[key] ?? null);
  values.push(id);
  const rows = await query(
    `UPDATE guru SET ${fields.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
     WHERE id = $${fields.length + 1}
     RETURNING id, nama, email, mapel, sekolah`,
    values,
  );
  return rows[0];
};

export const updateGuruPassword = (id, passwordHash) =>
  query("UPDATE guru SET password_hash = $1 WHERE id = $2", [passwordHash, id]);

export const saveSmartboard = async (guruId, nama, kodePairing) => {
  const rows = await query(
    `INSERT INTO smartboard (guru_id, nama, kode_pairing, terakhir_aktif)
     VALUES ($1, $2, $3, NOW())
     RETURNING id, nama, kode_pairing, terakhir_aktif`,
    [guruId, nama, kodePairing],
  );
  return rows[0];
};

export const getSmartboardByPairing = (kodePairing) =>
  query("SELECT id, guru_id, nama, kode_pairing FROM smartboard WHERE kode_pairing = $1", [kodePairing])
    .then((rows) => rows[0]);

export const listSmartboardsByGuru = (guruId) =>
  query(
    "SELECT id, nama, kode_pairing, terakhir_aktif, created_at FROM smartboard WHERE guru_id = $1 ORDER BY created_at DESC",
    [guruId],
  );

export const deleteSmartboard = (guruId, id) =>
  execute("DELETE FROM smartboard WHERE id = $1 AND guru_id = $2", [id, guruId])
    .then((result) => result.rowCount > 0);

export const touchSmartboard = (id) =>
  query("UPDATE smartboard SET terakhir_aktif = NOW() WHERE id = $1", [id]);
