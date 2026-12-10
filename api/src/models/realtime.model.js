import { query, withTransaction } from "../config/db.js";

export async function getSessionById(id) {
  const rows = await query(
    `SELECT se.*, k.judul AS judul_kuis
     FROM sesi se JOIN kuis k ON k.id = se.kuis_id WHERE se.id = ?`,
    [id],
  );
  return rows[0];
}

export async function getSessionByRoom(kodeRoom) {
  const rows = await query("SELECT * FROM sesi WHERE kode_room = ?", [kodeRoom]);
  return rows[0];
}

export async function getSafeQuestions(kuisId) {
  const rows = await query(
    `SELECT s.id, s.teks, s.bloom, s.durasi_detik, o.huruf, o.teks AS opsi_teks
     FROM soal s LEFT JOIN opsi o ON o.soal_id = s.id
     WHERE s.kuis_id = ? ORDER BY s.id, o.huruf`,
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

export async function startSession(sessionId, guruId) {
  return withTransaction(async (connection) => {
    const [sessions] = await connection.execute(
      "SELECT id, kuis_id, kelas_id, kode_room, template, status FROM sesi WHERE id = ? AND guru_id = ? FOR UPDATE",
      [sessionId, guruId],
    );
    const session = sessions[0];
    if (!session) return { error: "Sesi tidak ditemukan atau bukan milik guru ini", status: 404 };
    if (!["terjadwal", "berlangsung", "selesai"].includes(session.status)) {
      return { error: "Sesi belum terjadwal atau tidak dapat dimulai", status: 409 };
    }
    const [questions] = await connection.execute(
      "SELECT id FROM soal WHERE kuis_id = ? ORDER BY id",
      [session.kuis_id],
    );
    if (!questions.length) return { error: "Kuis belum memiliki soal", status: 409 };
    const [attemptRows] = await connection.execute(
      `SELECT id, nomor, soal_aktif, soal_mulai_at, status
       FROM percobaan_sesi WHERE sesi_id = ? ORDER BY nomor DESC LIMIT 1 FOR UPDATE`,
      [sessionId],
    );
    let attempt = attemptRows[0];
    if (session.status !== "berlangsung" || attempt?.status !== "berlangsung") {
      const [numbers] = await connection.execute(
        "SELECT COALESCE(MAX(nomor), 0) + 1 AS nomor FROM percobaan_sesi WHERE sesi_id = ?",
        [sessionId],
      );
      const [insertedAttempt] = await connection.execute(
        `INSERT INTO percobaan_sesi (sesi_id, nomor, status, soal_aktif, soal_mulai_at)
         VALUES (?, ?, 'berlangsung', 0, NOW())`,
        [sessionId, numbers[0].nomor],
      );
      attempt = {
        id: insertedAttempt.insertId,
        nomor: Number(numbers[0].nomor),
        soal_aktif: 0,
        soal_mulai_at: new Date(),
        status: "berlangsung",
      };
      await connection.execute(
        `INSERT INTO peserta_percobaan (percobaan_id, siswa_id, tim, poin, joined_at)
         SELECT ?, ps.siswa_id, ps.tim, 0, ps.joined_at
         FROM peserta_sesi ps WHERE ps.sesi_id = ?
         ON DUPLICATE KEY UPDATE tim = VALUES(tim)`,
        [attempt.id, sessionId],
      );
    }
    await connection.execute(
      `UPDATE sesi SET status = 'berlangsung', mulai_at = COALESCE(mulai_at, NOW()),
       selesai_at = NULL WHERE id = ?`,
      [sessionId],
    );
    if (session.template === "rebut_sawah") {
      for (let baris = 1; baris <= 5; baris += 1) {
        for (let kolom = 1; kolom <= 5; kolom += 1) {
          const nilai = [100, 200, 300, 500][Math.floor(Math.random() * 4)];
          await connection.execute(
            `INSERT INTO petak_sawah (sesi_id, percobaan_id, baris, kolom, nilai)
             VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE percobaan_id = VALUES(percobaan_id)`,
            [sessionId, attempt.id, baris, kolom, nilai],
          );
        }
      }
    }
    return {
      session: { ...session, status: "berlangsung" },
      attempt,
      questions,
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
     WHERE se.kode_room = ? AND sw.id = ? AND se.status IN ('terjadwal', 'berlangsung')`,
    [kodeRoom, siswaId],
  );
  const session = sessions[0];
  if (!session) return null;
  await query(
    `INSERT INTO peserta_sesi (sesi_id, siswa_id, tim)
     VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [session.id, siswaId, session.tim_default],
  );
  if (session.percobaan_id) {
    await query(
      `INSERT INTO peserta_percobaan (percobaan_id, siswa_id, tim)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE siswa_id = VALUES(siswa_id)`,
      [session.percobaan_id, siswaId, session.tim_default],
    );
  }
  const [scores] = await query(
    "SELECT poin, tim FROM peserta_sesi WHERE sesi_id = ? AND siswa_id = ?",
    [session.id, siswaId],
  );
  return {
    ...session,
    percobaan_id: session.percobaan_id === null ? null : Number(session.percobaan_id),
    percobaan_ke: session.percobaan_ke === null ? null : Number(session.percobaan_ke),
    poin: scores.poin,
    tim: scores.tim,
  };
}

export async function saveRealtimeAnswer(siswaId, body, questionId) {
  return withTransaction(async (connection) => {
    const [sessions] = await connection.execute(
      `SELECT se.id FROM sesi se
       JOIN percobaan_sesi p ON p.sesi_id = se.id AND p.id = ? AND p.status = 'berlangsung'
       JOIN peserta_percobaan pp ON pp.percobaan_id = p.id AND pp.siswa_id = ?
       WHERE se.id = ? AND se.status = 'berlangsung' FOR UPDATE`,
      [body.percobaanId, siswaId, body.sesiId],
    );
    if (!sessions.length) return { error: "Siswa bukan peserta sesi yang sedang berlangsung", status: 403 };
    const [existing] = await connection.execute(
      "SELECT id FROM jawaban WHERE siswa_id = ? AND percobaan_id = ? AND soal_id = ? LIMIT 1",
      [siswaId, body.percobaanId, questionId],
    );
    if (existing.length) return { error: "Jawaban untuk soal ini sudah diterima", status: 409 };
    const [options] = await connection.execute(
      `SELECT o.id, o.is_kunci FROM opsi o JOIN soal so ON so.id = o.soal_id
       JOIN sesi se ON se.kuis_id = so.kuis_id
       WHERE o.soal_id = ? AND se.id = ? AND (o.id = ? OR o.huruf = ?)`,
      [questionId, body.sesiId, body.opsiId || -1, body.opsi || ""],
    );
    if (!options.length) return { error: "Pilihan tidak ditemukan pada soal sesi ini", status: 400 };
    const correct = Boolean(options[0].is_kunci);
    const timeMs = Number.isSafeInteger(body.waktuMs) && body.waktuMs > 0 ? body.waktuMs : 0;
    const points = correct ? Math.max(100, 1000 - Math.floor(timeMs / 100)) : 0;
    await connection.execute(
      `INSERT INTO jawaban (siswa_id, soal_id, opsi_id, sesi_id, percobaan_id, benar, waktu_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [siswaId, questionId, options[0].id, body.sesiId, body.percobaanId, correct, timeMs],
    );
    if (points) {
      await connection.execute(
        "UPDATE peserta_percobaan SET poin = poin + ? WHERE percobaan_id = ? AND siswa_id = ?",
        [points, body.percobaanId, siswaId],
      );
    }
    return { correct, points };
  });
}

export async function getAnswerCounts(sesiId, soalId, percobaanId) {
  return query(
    `SELECT COUNT(DISTINCT j.siswa_id) AS sudah,
            (SELECT COUNT(*) FROM peserta_percobaan WHERE percobaan_id = ?) AS total
     FROM jawaban j WHERE j.sesi_id = ? AND j.soal_id = ? AND j.percobaan_id = ?`,
    [percobaanId, sesiId, soalId, percobaanId],
  );
}

export async function getAnswerForStudent(sesiId, soalId, siswaId, percobaanId) {
  const rows = await query(
    `SELECT j.benar, j.opsi_id, j.waktu_ms, pp.poin, pp.tim,
            correct.huruf AS kunci, so.pembahasan
     FROM jawaban j JOIN peserta_percobaan pp ON pp.percobaan_id = j.percobaan_id AND pp.siswa_id = j.siswa_id
     JOIN soal so ON so.id = j.soal_id
     LEFT JOIN opsi correct ON correct.soal_id = so.id AND correct.is_kunci = TRUE
     WHERE j.sesi_id = ? AND j.soal_id = ? AND j.siswa_id = ? AND j.percobaan_id = ?`,
    [sesiId, soalId, siswaId, percobaanId],
  );
  return rows[0];
}

export const getLeaderboard = (percobaanId) =>
  query(
    `SELECT sw.id AS siswaId, sw.nama, pp.tim, pp.poin
     FROM peserta_percobaan pp JOIN siswa sw ON sw.id = pp.siswa_id
     WHERE pp.percobaan_id = ? ORDER BY pp.poin DESC, sw.nama`,
    [percobaanId],
  );

export async function updateAttemptProgress(percobaanId, index, startedAt) {
  await query(
    "UPDATE percobaan_sesi SET soal_aktif = ?, soal_mulai_at = ? WHERE id = ? AND status = 'berlangsung'",
    [index, new Date(startedAt), percobaanId],
  );
}

export async function finishSession(sesiId, guruId, percobaanId) {
  return withTransaction(async (connection) => {
    const [attemptResult] = await connection.execute(
      `UPDATE percobaan_sesi p JOIN sesi se ON se.id = p.sesi_id
       SET p.status = 'selesai', p.selesai_at = NOW()
       WHERE p.id = ? AND se.id = ? AND se.guru_id = ? AND p.status = 'berlangsung'`,
      [percobaanId, sesiId, guruId],
    );
    if (!attemptResult.affectedRows) return false;
    await connection.execute(
      `UPDATE sesi SET status = 'selesai', selesai_at = NOW()
       WHERE id = ? AND guru_id = ? AND status = 'berlangsung'`,
      [sesiId, guruId],
    );
    return true;
  });
}

export async function claimTerritory(sesiId, percobaanId, siswaId, baris, kolom) {
  return withTransaction(async (connection) => {
    const [participants] = await connection.execute(
      `SELECT pp.tim FROM peserta_percobaan pp
       JOIN percobaan_sesi p ON p.id = pp.percobaan_id
       JOIN sesi se ON se.id = p.sesi_id
       WHERE p.id = ? AND pp.siswa_id = ? AND se.id = ? AND se.status = 'berlangsung'
         AND p.status = 'berlangsung'
         AND se.template = 'rebut_sawah' FOR UPDATE`,
      [percobaanId, siswaId, sesiId],
    );
    if (!participants.length) return { error: "Siswa bukan peserta Rebut Sawah yang sedang berlangsung", status: 403 };
    const [plots] = await connection.execute(
      "SELECT id, nilai, tim_pemilik FROM petak_sawah WHERE percobaan_id = ? AND baris = ? AND kolom = ? FOR UPDATE",
      [percobaanId, baris, kolom],
    );
    if (!plots.length) return { error: "Petak tidak ditemukan", status: 404 };
    if (plots[0].tim_pemilik) return { error: "Petak sudah dimiliki tim lain", status: 409 };
    await connection.execute(
      "UPDATE petak_sawah SET tim_pemilik = ? WHERE id = ?",
      [participants[0].tim, plots[0].id],
    );
    await connection.execute(
      "UPDATE peserta_percobaan SET poin = poin + ? WHERE percobaan_id = ? AND tim = ?",
      [plots[0].nilai, percobaanId, participants[0].tim],
    );
    return { baris, kolom, nilai: plots[0].nilai, timPemilik: participants[0].tim };
  });
}

export const getTerritoryBoard = (percobaanId) =>
  query(
    "SELECT baris, kolom, nilai, tim_pemilik AS timPemilik FROM petak_sawah WHERE percobaan_id = ? ORDER BY baris, kolom",
    [percobaanId],
  );
