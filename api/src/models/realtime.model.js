import { query, withTransaction } from "../config/db.js";

export async function getSessionById(id) {
  const rows = await query(
    `SELECT se.*, k.judul AS judul_kuis
     FROM sesi se JOIN kuis k ON k.id = se.kuis_id WHERE se.id = $1`,
    [id],
  );
  return rows[0];
}

export async function getSessionByRoom(kodeRoom) {
  const rows = await query("SELECT * FROM sesi WHERE kode_room = $1", [kodeRoom]);
  return rows[0];
}

export async function getSafeQuestions(kuisId) {
  const rows = await query(
    `SELECT s.id, s.teks, s.bloom, s.durasi_detik, o.huruf, o.teks AS opsi_teks
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id
     WHERE s.kuis_id = $1 ORDER BY s.id, o.huruf`,
    [kuisId],
  );
  const questions = new Map();
  for (const row of rows) {
    if (!questions.has(row.id)) {
      questions.set(row.id, {
        soalId: row.id,
        teks: row.teks,
        bloom: row.bloom,
        durasiDetik: row.durasi_detik,
        opsi: [],
      });
    }
    if (row.huruf) questions.get(row.id).opsi.push({ huruf: row.huruf, teks: row.opsi_teks });
  }
  return [...questions.values()];
}

export async function openSessionLobby(sessionId, guruId) {
  return withTransaction(async (client) => {
    const sessions = await client.query(
      "SELECT id, kuis_id, kelas_id, kode_room, template, status FROM sesi WHERE id = $1 AND guru_id = $2 FOR UPDATE",
      [sessionId, guruId],
    );
    const session = sessions.rows[0];
    if (!session) return { error: "Sesi tidak ditemukan atau bukan milik guru ini", status: 404 };
    const questions = await client.query(
      "SELECT id FROM soal WHERE kuis_id = $1 ORDER BY id",
      [session.kuis_id],
    );
    if (!questions.rows.length) return { error: "Kuis belum memiliki soal", status: 409 };
    if (["draf", "selesai"].includes(session.status)) {
      await client.query(
        "UPDATE sesi SET status = 'terjadwal' WHERE id = $1 AND guru_id = $2",
        [sessionId, guruId],
      );
      session.status = "terjadwal";
    }
    const peserta = await client.query(
      `SELECT ps.siswa_id AS "siswaId", sw.nama, ps.tim
       FROM peserta_sesi ps JOIN siswa sw ON sw.id = ps.siswa_id
       WHERE ps.sesi_id = $1 ORDER BY ps.joined_at`,
      [sessionId],
    );
    return {
      session,
      peserta: peserta.rows,
      totalSoal: questions.rows.length,
    };
  });
}

export async function startSession(sessionId, guruId) {
  return withTransaction(async (client) => {
    const sessions = await client.query(
      "SELECT id, kuis_id, kelas_id, kode_room, template, status FROM sesi WHERE id = $1 AND guru_id = $2 FOR UPDATE",
      [sessionId, guruId],
    );
    const session = sessions.rows[0];
    if (!session) return { error: "Sesi tidak ditemukan atau bukan milik guru ini", status: 404 };
    if (!["terjadwal", "berlangsung", "selesai"].includes(session.status)) {
      return { error: "Sesi belum terjadwal atau tidak dapat dimulai", status: 409 };
    }
    const questions = await client.query(
      "SELECT id FROM soal WHERE kuis_id = $1 ORDER BY id",
      [session.kuis_id],
    );
    if (!questions.rows.length) return { error: "Kuis belum memiliki soal", status: 409 };
    const attemptRows = await client.query(
      `SELECT id, nomor, soal_aktif, soal_mulai_at, status
       FROM percobaan_sesi WHERE sesi_id = $1 ORDER BY nomor DESC LIMIT 1 FOR UPDATE`,
      [sessionId],
    );
    let attempt = attemptRows.rows[0];
    if (session.status !== "berlangsung" || attempt?.status !== "berlangsung") {
      const numbers = await client.query(
        "SELECT COALESCE(MAX(nomor), 0) + 1 AS nomor FROM percobaan_sesi WHERE sesi_id = $1",
        [sessionId],
      );
      const inserted = await client.query(
        `INSERT INTO percobaan_sesi (sesi_id, nomor, status, soal_aktif, soal_mulai_at)
         VALUES ($1, $2, 'berlangsung', 0, NOW())
         RETURNING id, nomor, soal_aktif, soal_mulai_at, status`,
        [sessionId, numbers.rows[0].nomor],
      );
      attempt = {
        ...inserted.rows[0],
        nomor: Number(inserted.rows[0].nomor),
      };
      await client.query(
        `INSERT INTO peserta_percobaan (percobaan_id, siswa_id, tim, poin, joined_at)
         SELECT $1, ps.siswa_id, ps.tim, 0, ps.joined_at
         FROM peserta_sesi ps WHERE ps.sesi_id = $2
         ON CONFLICT (percobaan_id, siswa_id) DO UPDATE SET tim = EXCLUDED.tim`,
        [attempt.id, sessionId],
      );
    }
    await client.query(
      `UPDATE sesi SET status = 'berlangsung', mulai_at = COALESCE(mulai_at, NOW()),
       selesai_at = NULL WHERE id = $1`,
      [sessionId],
    );
    if (session.template === "rebut_sawah") {
      for (let baris = 1; baris <= 5; baris += 1) {
        for (let kolom = 1; kolom <= 5; kolom += 1) {
          const nilai = (baris === 3 && kolom === 3)
            ? 500
            : [100, 200, 300, 500][Math.floor(Math.random() * 4)];
          await client.query(
            `INSERT INTO petak_sawah (sesi_id, percobaan_id, baris, kolom, nilai)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (percobaan_id, baris, kolom) DO UPDATE SET percobaan_id = EXCLUDED.percobaan_id`,
            [sessionId, attempt.id, baris, kolom, nilai],
          );
        }
      }
    }
    return {
      session: { ...session, status: "berlangsung" },
      attempt,
      questions: questions.rows,
    };
  });
}

export async function joinSession(siswaId, kodeRoom) {
  const sessions = await query(
    `SELECT se.id, se.kuis_id, se.kelas_id, se.kode_room, se.status, se.template,
            sw.nama AS nama_siswa, sw.tim_default,
            p.id AS percobaan_id, p.nomor AS percobaan_ke,
            p.soal_aktif, p.soal_mulai_at
     FROM sesi se JOIN siswa sw ON sw.kelas_id = se.kelas_id
     LEFT JOIN percobaan_sesi p ON p.sesi_id = se.id AND p.status = 'berlangsung'
     WHERE se.kode_room = $1 AND sw.id = $2 AND se.status IN ('terjadwal', 'berlangsung')`,
    [kodeRoom, siswaId],
  );
  const session = sessions[0];
  if (!session) return null;
  await query(
    `INSERT INTO peserta_sesi (sesi_id, siswa_id, tim)
     VALUES ($1, $2, $3) ON CONFLICT (sesi_id, siswa_id) DO NOTHING`,
    [session.id, siswaId, session.tim_default],
  );
  if (session.percobaan_id) {
    await query(
      `INSERT INTO peserta_percobaan (percobaan_id, siswa_id, tim)
       VALUES ($1, $2, $3)
       ON CONFLICT (percobaan_id, siswa_id) DO NOTHING`,
      [session.percobaan_id, siswaId, session.tim_default],
    );
  }
  const scores = await query(
    "SELECT poin, tim FROM peserta_sesi WHERE sesi_id = $1 AND siswa_id = $2",
    [session.id, siswaId],
  );
  return {
    ...session,
    percobaan_id: session.percobaan_id === null ? null : Number(session.percobaan_id),
    percobaan_ke: session.percobaan_ke === null ? null : Number(session.percobaan_ke),
    poin: scores[0].poin,
    tim: scores[0].tim,
  };
}

export async function saveRealtimeAnswer(siswaId, body, questionId) {
  return withTransaction(async (client) => {
    const sessions = await client.query(
      `SELECT se.id FROM sesi se
       JOIN percobaan_sesi p ON p.sesi_id = se.id AND p.id = $1 AND p.status = 'berlangsung'
       JOIN peserta_percobaan pp ON pp.percobaan_id = p.id AND pp.siswa_id = $2
       WHERE se.id = $3 AND se.status = 'berlangsung' FOR UPDATE OF se`,
      [body.percobaanId, siswaId, body.sesiId],
    );
    if (!sessions.rows.length) return { error: "Siswa bukan peserta sesi yang sedang berlangsung", status: 403 };
    const existing = await client.query(
      "SELECT id FROM jawaban WHERE siswa_id = $1 AND percobaan_id = $2 AND soal_id = $3 LIMIT 1",
      [siswaId, body.percobaanId, questionId],
    );
    if (existing.rows.length) return { error: "Jawaban untuk soal ini sudah diterima", status: 409 };
    const options = await client.query(
      `SELECT o.id, o.is_kunci FROM opsi o JOIN soal so ON so.id = o.soal_id
       JOIN sesi se ON se.kuis_id = so.kuis_id
       WHERE o.soal_id = $1 AND se.id = $2 AND (o.id = $3 OR o.huruf = $4)`,
      [questionId, body.sesiId, Number(body.opsiId) || -1, body.opsi || ""],
    );
    if (!options.rows.length) return { error: "Pilihan tidak ditemukan pada soal sesi ini", status: 400 };
    const correct = Boolean(options.rows[0].is_kunci);
    const timeMs = Number.isSafeInteger(body.waktuMs) && body.waktuMs > 0 ? body.waktuMs : 0;
    const points = correct ? Math.max(100, 1000 - Math.floor(timeMs / 100)) : 0;
    await client.query(
      `INSERT INTO jawaban (siswa_id, soal_id, opsi_id, sesi_id, percobaan_id, benar, waktu_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [siswaId, questionId, options.rows[0].id, body.sesiId, body.percobaanId, correct, timeMs],
    );
    if (points) {
      await client.query(
        "UPDATE peserta_percobaan SET poin = poin + $1 WHERE percobaan_id = $2 AND siswa_id = $3",
        [points, body.percobaanId, siswaId],
      );
    }
    return { correct, points };
  });
}

export async function getAnswerCounts(sesiId, soalId, percobaanId) {
  return query(
    `SELECT COUNT(DISTINCT j.siswa_id)::int AS sudah,
            (SELECT COUNT(*)::int FROM peserta_percobaan WHERE percobaan_id = $1) AS total
     FROM jawaban j WHERE j.sesi_id = $2 AND j.soal_id = $3 AND j.percobaan_id = $1`,
    [percobaanId, sesiId, soalId],
  );
}

export async function getAnswerForStudent(sesiId, soalId, siswaId, percobaanId) {
  const rows = await query(
    `SELECT j.benar, j.opsi_id, j.waktu_ms, pp.poin, pp.tim,
            correct.huruf AS kunci, so.pembahasan
     FROM jawaban j JOIN peserta_percobaan pp ON pp.percobaan_id = j.percobaan_id AND pp.siswa_id = j.siswa_id
     JOIN soal so ON so.id = j.soal_id
     LEFT JOIN opsi correct ON correct.soal_id = so.id AND correct.is_kunci = TRUE
     WHERE j.sesi_id = $1 AND j.soal_id = $2 AND j.siswa_id = $3 AND j.percobaan_id = $4`,
    [sesiId, soalId, siswaId, percobaanId],
  );
  return rows[0];
}

export const getLeaderboard = (percobaanId) =>
  query(
    `SELECT sw.id AS "siswaId", sw.nama, pp.tim, pp.poin
     FROM peserta_percobaan pp JOIN siswa sw ON sw.id = pp.siswa_id
     WHERE pp.percobaan_id = $1 ORDER BY pp.poin DESC, sw.nama`,
    [percobaanId],
  );

export async function updateAttemptProgress(percobaanId, index, startedAt) {
  await query(
    "UPDATE percobaan_sesi SET soal_aktif = $1, soal_mulai_at = $2 WHERE id = $3 AND status = 'berlangsung'",
    [index, new Date(startedAt), percobaanId],
  );
}

export async function finishSession(sesiId, guruId, percobaanId) {
  return withTransaction(async (client) => {
    const attemptResult = await client.query(
      `UPDATE percobaan_sesi p
       SET status = 'selesai', selesai_at = NOW()
       FROM sesi se
       WHERE se.id = p.sesi_id AND p.id = $1 AND se.id = $2 AND se.guru_id = $3 AND p.status = 'berlangsung'`,
      [percobaanId, sesiId, guruId],
    );
    if (!attemptResult.rowCount) return false;
    await client.query(
      `UPDATE sesi SET status = 'selesai', selesai_at = NOW()
       WHERE id = $1 AND guru_id = $2 AND status = 'berlangsung'`,
      [sesiId, guruId],
    );
    return true;
  });
}

export async function claimTerritory(sesiId, percobaanId, siswaId, baris, kolom) {
  return withTransaction(async (client) => {
    const participants = await client.query(
      `SELECT pp.tim FROM peserta_percobaan pp
       JOIN percobaan_sesi p ON p.id = pp.percobaan_id
       JOIN sesi se ON se.id = p.sesi_id
       WHERE p.id = $1 AND pp.siswa_id = $2 AND se.id = $3 AND se.status = 'berlangsung'
         AND p.status = 'berlangsung'
         AND se.template = 'rebut_sawah' FOR UPDATE OF pp`,
      [percobaanId, siswaId, sesiId],
    );
    if (!participants.rows.length) return { error: "Siswa bukan peserta Rebut Sawah yang sedang berlangsung", status: 403 };
    const plots = await client.query(
      "SELECT id, nilai, tim_pemilik FROM petak_sawah WHERE percobaan_id = $1 AND baris = $2 AND kolom = $3 FOR UPDATE",
      [percobaanId, baris, kolom],
    );
    if (!plots.rows.length) return { error: "Petak tidak ditemukan", status: 404 };
    if (plots.rows[0].tim_pemilik) return { error: "Petak sudah dimiliki tim lain", status: 409 };
    await client.query(
      "UPDATE petak_sawah SET tim_pemilik = $1 WHERE id = $2",
      [participants.rows[0].tim, plots.rows[0].id],
    );
    await client.query(
      "UPDATE peserta_percobaan SET poin = poin + $1 WHERE percobaan_id = $2 AND tim = $3",
      [plots.rows[0].nilai, percobaanId, participants.rows[0].tim],
    );
    return { baris, kolom, nilai: plots.rows[0].nilai, timPemilik: participants.rows[0].tim };
  });
}

export const getTerritoryBoard = (percobaanId) =>
  query(
    `SELECT baris, kolom, nilai, tim_pemilik AS "timPemilik"
     FROM petak_sawah WHERE percobaan_id = $1 ORDER BY baris, kolom`,
    [percobaanId],
  );
