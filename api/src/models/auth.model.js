import { query } from "../config/db.js";

export const findGuruByEmail = (email) =>
  query("SELECT * FROM guru WHERE email = ? LIMIT 1", [email]).then((rows) => rows[0]);

export const getGuruById = (id) =>
  query("SELECT id, nama, email, mapel, sekolah FROM guru WHERE id = ?", [id]).then((rows) => rows[0]);

export const saveSmartboard = async (guruId, nama, kodePairing) => {
  const result = await query(
    "INSERT INTO smartboard (guru_id, nama, kode_pairing, terakhir_aktif) VALUES (?, ?, ?, NOW())",
    [guruId, nama, kodePairing],
  );
  return query("SELECT id, nama, kode_pairing, terakhir_aktif FROM smartboard WHERE id = ?", [result.insertId])
    .then((rows) => rows[0]);
};

export const getSmartboardByPairing = (kodePairing) =>
  query("SELECT id, guru_id, nama, kode_pairing FROM smartboard WHERE kode_pairing = ?", [kodePairing])
    .then((rows) => rows[0]);

export const touchSmartboard = (id) =>
  query("UPDATE smartboard SET terakhir_aktif = NOW() WHERE id = ?", [id]);
