import { query, withTransaction } from "../config/db.js";

export const listKuis = (guruId) =>
  query(
    `SELECT k.*, COUNT(DISTINCT s.id) AS jumlah_soal
     FROM kuis k LEFT JOIN soal s ON s.kuis_id = k.id
     WHERE k.guru_id = ? GROUP BY k.id ORDER BY k.updated_at DESC`,
    [guruId],
  );

export const getKuis = async (guruId, id, includeKeys = true) => {
  const rows = await query("SELECT * FROM kuis WHERE id = ? AND guru_id = ?", [id, guruId]);
  if (!rows[0]) return null;
  const opsiSelect = includeKeys
    ? "'id', o.id, 'huruf', o.huruf, 'teks', o.teks, 'isKunci', o.is_kunci"
    : "'id', o.id, 'huruf', o.huruf, 'teks', o.teks";
  rows[0].soal = await query(
    `SELECT s.*, JSON_ARRAYAGG(JSON_OBJECT(${opsiSelect})) AS opsi
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id
     WHERE s.kuis_id = ? GROUP BY s.id ORDER BY s.id`,
    [id],
  );
  rows[0].soal = rows[0].soal.map((soal) => ({
    ...soal,
    opsi: typeof soal.opsi === "string" ? JSON.parse(soal.opsi) : soal.opsi,
  }));
  return rows[0];
};

export const createKuis = async (guruId, body) => {
  const result = await query(
    "INSERT INTO kuis (guru_id, judul, mapel, bab, kelas_sasaran, status) VALUES (?, ?, ?, ?, ?, ?)",
    [guruId, body.judul, body.mapel, body.bab || null, body.kelasSasaran || null, body.status || "draf"],
  );
  return getKuis(guruId, result.insertId);
};

export const updateKuis = async (guruId, id, body) => {
  const allowed = ["judul", "mapel", "bab", "kelasSasaran", "status"];
  const columns = { judul: "judul", mapel: "mapel", bab: "bab", kelasSasaran: "kelas_sasaran", status: "status" };
  const entries = allowed.filter((key) => Object.hasOwn(body, key));
  if (!entries.length) return getKuis(guruId, id);
  const values = entries.map((key) => body[key] ?? null);
  values.push(id, guruId);
  await query(
    `UPDATE kuis SET ${entries.map((key) => `${columns[key]} = ?`).join(", ")} WHERE id = ? AND guru_id = ?`,
    values,
  );
  return getKuis(guruId, id);
};

export const deleteKuis = (guruId, id) =>
  query("DELETE FROM kuis WHERE id = ? AND guru_id = ?", [id, guruId]).then((result) => result.affectedRows > 0);

export async function createSoal(guruId, kuisId, body) {
  return withTransaction(async (connection) => {
    const [kuis] = await connection.execute("SELECT id FROM kuis WHERE id = ? AND guru_id = ?", [kuisId, guruId]);
    if (!kuis.length) return null;
    const [result] = await connection.execute(
      `INSERT INTO soal (kuis_id, tipe, teks, bloom, kesulitan, durasi_detik, pembahasan)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [kuisId, body.tipe || "pilihan_ganda", body.teks, body.bloom || "C1", body.kesulitan || "mudah",
        body.durasiDetik || 30, body.pembahasan || null],
    );
    for (const option of body.opsi || []) {
      await connection.execute(
        "INSERT INTO opsi (soal_id, huruf, teks, is_kunci) VALUES (?, ?, ?, ?)",
        [result.insertId, option.huruf, option.teks, Boolean(option.isKunci)],
      );
    }
    return result.insertId;
  });
}

export async function updateSoal(guruId, id, body) {
  return withTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT s.id FROM soal s JOIN kuis k ON k.id = s.kuis_id
       WHERE s.id = ? AND k.guru_id = ?`,
      [id, guruId],
    );
    if (!rows.length) return false;
    const columns = {
      tipe: "tipe", teks: "teks", bloom: "bloom", kesulitan: "kesulitan",
      durasiDetik: "durasi_detik", pembahasan: "pembahasan",
    };
    const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
    if (fields.length) {
      const values = fields.map((key) => body[key] ?? null);
      values.push(id);
      await connection.execute(
        `UPDATE soal SET ${fields.map((key) => `${columns[key]} = ?`).join(", ")} WHERE id = ?`,
        values,
      );
    }
    if (Array.isArray(body.opsi)) {
      await connection.execute("DELETE FROM opsi WHERE soal_id = ?", [id]);
      for (const option of body.opsi) {
        await connection.execute(
          "INSERT INTO opsi (soal_id, huruf, teks, is_kunci) VALUES (?, ?, ?, ?)",
          [id, option.huruf, option.teks, Boolean(option.isKunci)],
        );
      }
    }
    return true;
  });
}

export const deleteSoal = (guruId, id) =>
  query("DELETE s FROM soal s JOIN kuis k ON k.id = s.kuis_id WHERE s.id = ? AND k.guru_id = ?", [id, guruId])
    .then((result) => result.affectedRows > 0);

export async function getSoalUntukSiswa(kuisId) {
  const rows = await query(
    `SELECT s.id, s.kuis_id, s.tipe, s.teks, s.bloom, s.kesulitan, s.durasi_detik,
            o.id AS opsi_id, o.huruf, o.teks AS opsi_teks
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id WHERE s.kuis_id = ? ORDER BY s.id, o.huruf`,
    [kuisId],
  );
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.id)) map.set(row.id, {
      id: row.id, kuisId: row.kuis_id, tipe: row.tipe, teks: row.teks, bloom: row.bloom,
      kesulitan: row.kesulitan, durasiDetik: row.durasi_detik, opsi: [],
    });
    if (row.opsi_id) map.get(row.id).opsi.push({ id: row.opsi_id, huruf: row.huruf, teks: row.opsi_teks });
  }
  return [...map.values()];
}
