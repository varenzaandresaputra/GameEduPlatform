import { execute, query, withTransaction } from "../config/db.js";

export const listKuis = (guruId) =>
  query(
    `SELECT k.*, COUNT(DISTINCT s.id)::int AS jumlah_soal
     FROM kuis k LEFT JOIN soal s ON s.kuis_id = k.id
     WHERE k.guru_id = $1 GROUP BY k.id ORDER BY k.updated_at DESC`,
    [guruId],
  );

export const getKuis = async (guruId, id, includeKeys = true) => {
  const rows = await query("SELECT * FROM kuis WHERE id = $1 AND guru_id = $2", [id, guruId]);
  if (!rows[0]) return null;
  const opsiBuild = includeKeys
    ? "'id', o.id, 'huruf', o.huruf, 'teks', o.teks, 'isKunci', o.is_kunci"
    : "'id', o.id, 'huruf', o.huruf, 'teks', o.teks";
  rows[0].soal = await query(
    `SELECT s.*,
            COALESCE(
              JSON_AGG(JSON_BUILD_OBJECT(${opsiBuild}) ORDER BY o.huruf)
              FILTER (WHERE o.id IS NOT NULL),
              '[]'::json
            ) AS opsi
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id
     WHERE s.kuis_id = $1 GROUP BY s.id ORDER BY s.id`,
    [id],
  );
  rows[0].soal = rows[0].soal.map((soal) => ({
    ...soal,
    opsi: typeof soal.opsi === "string" ? JSON.parse(soal.opsi) : (soal.opsi || []),
  }));
  return rows[0];
};

export const createKuis = async (guruId, body) => {
  const rows = await query(
    `INSERT INTO kuis (guru_id, judul, mapel, bab, kelas_sasaran, status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [guruId, body.judul, body.mapel, body.bab || null, body.kelasSasaran || null, body.status || "draf"],
  );
  return getKuis(guruId, rows[0].id);
};

export const updateKuis = async (guruId, id, body) => {
  const allowed = ["judul", "mapel", "bab", "kelasSasaran", "status"];
  const columns = { judul: "judul", mapel: "mapel", bab: "bab", kelasSasaran: "kelas_sasaran", status: "status" };
  const entries = allowed.filter((key) => Object.hasOwn(body, key));
  if (!entries.length) return getKuis(guruId, id);
  const values = entries.map((key) => body[key] ?? null);
  values.push(id, guruId);
  await query(
    `UPDATE kuis SET ${entries.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
     WHERE id = $${entries.length + 1} AND guru_id = $${entries.length + 2}`,
    values,
  );
  return getKuis(guruId, id);
};

export const deleteKuis = (guruId, id) =>
  execute("DELETE FROM kuis WHERE id = $1 AND guru_id = $2", [id, guruId])
    .then((result) => result.rowCount > 0);

export async function createSoal(guruId, kuisId, body) {
  return withTransaction(async (client) => {
    const kuis = await client.query("SELECT id FROM kuis WHERE id = $1 AND guru_id = $2", [kuisId, guruId]);
    if (!kuis.rows.length) return null;
    const inserted = await client.query(
      `INSERT INTO soal (kuis_id, tipe, teks, bloom, kesulitan, durasi_detik, pembahasan)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [kuisId, body.tipe || "pilihan_ganda", body.teks, body.bloom || "C1", body.kesulitan || "mudah",
        body.durasiDetik || 30, body.pembahasan || null],
    );
    const soalId = inserted.rows[0].id;
    for (const option of body.opsi || []) {
      await client.query(
        "INSERT INTO opsi (soal_id, huruf, teks, is_kunci) VALUES ($1, $2, $3, $4)",
        [soalId, option.huruf, option.teks, Boolean(option.isKunci)],
      );
    }
    return soalId;
  });
}

export async function updateSoal(guruId, id, body) {
  return withTransaction(async (client) => {
    const found = await client.query(
      `SELECT s.id FROM soal s JOIN kuis k ON k.id = s.kuis_id
       WHERE s.id = $1 AND k.guru_id = $2`,
      [id, guruId],
    );
    if (!found.rows.length) return false;
    const columns = {
      tipe: "tipe", teks: "teks", bloom: "bloom", kesulitan: "kesulitan",
      durasiDetik: "durasi_detik", pembahasan: "pembahasan",
    };
    const fields = Object.keys(columns).filter((key) => Object.hasOwn(body, key));
    if (fields.length) {
      const values = fields.map((key) => body[key] ?? null);
      values.push(id);
      await client.query(
        `UPDATE soal SET ${fields.map((key, index) => `${columns[key]} = $${index + 1}`).join(", ")}
         WHERE id = $${fields.length + 1}`,
        values,
      );
    }
    if (Array.isArray(body.opsi)) {
      await client.query("DELETE FROM opsi WHERE soal_id = $1", [id]);
      for (const option of body.opsi) {
        await client.query(
          "INSERT INTO opsi (soal_id, huruf, teks, is_kunci) VALUES ($1, $2, $3, $4)",
          [id, option.huruf, option.teks, Boolean(option.isKunci)],
        );
      }
    }
    return true;
  });
}

export const deleteSoal = (guruId, id) =>
  execute("DELETE FROM soal s USING kuis k WHERE s.kuis_id = k.id AND s.id = $1 AND k.guru_id = $2", [id, guruId])
    .then((result) => result.rowCount > 0);

export async function getSoalUntukSiswa(kuisId) {
  const rows = await query(
    `SELECT s.id, s.kuis_id, s.tipe, s.teks, s.bloom, s.kesulitan, s.durasi_detik,
            o.id AS opsi_id, o.huruf, o.teks AS opsi_teks
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id WHERE s.kuis_id = $1 ORDER BY s.id, o.huruf`,
    [kuisId],
  );
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.id)) {
      map.set(row.id, {
        id: row.id, kuisId: row.kuis_id, tipe: row.tipe, teks: row.teks, bloom: row.bloom,
        kesulitan: row.kesulitan, durasiDetik: row.durasi_detik, opsi: [],
      });
    }
    if (row.opsi_id) map.get(row.id).opsi.push({ id: row.opsi_id, huruf: row.huruf, teks: row.opsi_teks });
  }
  return [...map.values()];
}
