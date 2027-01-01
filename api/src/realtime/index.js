import jwt from "jsonwebtoken";
import process from "node:process";
import { query } from "../config/db.js";
import * as Realtime from "../models/realtime.model.js";
import { EVENTS } from "./events.js";

const REVEAL_DELAY_MS = 2000;

function envelope(data, pesan = "Berhasil") {
  return { data, pesan };
}

function sendError(socket, ack, status, pesan) {
  const response = { data: null, pesan };
  socket.emit(EVENTS.GAME_ERROR, { ...response, status });
  if (typeof ack === "function") ack(response);
}

function getToken(socket, payload) {
  return payload?.token || socket.handshake.auth?.token;
}

function authorizedHost(socket, session) {
  return socket.user.role === "smartboard"
    ? Number(socket.user.guruId) === Number(session.guru_id)
    : socket.user.role === "guru" && Number(socket.user.sub) === Number(session.guru_id);
}

function remainingSeconds(question, startedAt) {
  if (!startedAt) return question.durasiDetik;
  return Math.max(0, Math.ceil((startedAt + question.durasiDetik * 1000 - Date.now()) / 1000));
}

function timestamp(value) {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function showQuestion(io, room, session, questions, index, startedAt, attemptId, attemptNumber) {
  if (index >= questions.length) {
    io.to(room).emit(EVENTS.GAME_END, envelope({ sesiId: session.id, juara: null, skorAkhir: [] }, "Permainan selesai"));
    return;
  }
  const question = questions[index];
  io.to(room).emit(EVENTS.QUESTION_SHOW, envelope({
    sesiId: session.id,
    percobaanId: attemptId,
    percobaanKe: attemptNumber,
    nomor: index + 1,
    total: questions.length,
    soalId: question.soalId,
    teks: question.teks,
    opsi: question.opsi,
    durasiDetik: question.durasiDetik,
    durasiSisaDetik: remainingSeconds(question, startedAt),
  }));
}

export function attachRealtime(io, {
  realtime = Realtime,
  databaseQuery = query,
  revealDelayMs = REVEAL_DELAY_MS,
} = {}) {
  const sessionQuestions = new Map();
  const currentAttemptId = new Map();
  const currentAttemptNumber = new Map();
  const currentQuestion = new Map();
  const questionStartedAt = new Map();
  const questionTimers = new Map();
  const transitionTimers = new Map();
  const transitioningQuestions = new Map();
  const advancingRooms = new Set();

  function clearRoomTimers(room) {
    clearTimeout(questionTimers.get(room));
    clearTimeout(transitionTimers.get(room));
    questionTimers.delete(room);
    transitionTimers.delete(room);
    transitioningQuestions.delete(room);
  }

  function clearSessionState(room) {
    clearRoomTimers(room);
    sessionQuestions.delete(room);
    currentAttemptId.delete(room);
    currentAttemptNumber.delete(room);
    currentQuestion.delete(room);
    questionStartedAt.delete(room);
  }

  function reportAutomaticAdvanceError(room, error) {
    console.error("GameEdu automatic question advance failed:", error);
    io.to(room).emit(EVENTS.GAME_ERROR, {
      data: null,
      pesan: "Soal tidak dapat dilanjutkan otomatis. Minta guru melanjutkan secara manual.",
      status: 500,
    });
  }

  async function revealAnswer(room, session, questions, index, attemptId) {
    const question = questions[index];
    if (!question) return;
    const keyRows = await databaseQuery(
      "SELECT huruf FROM opsi WHERE soal_id = $1 AND is_kunci = TRUE LIMIT 1",
      [question.soalId],
    );
    const explanationRows = await databaseQuery(
      "SELECT pembahasan FROM soal WHERE id = $1",
      [question.soalId],
    );
    const revealed = {
      sesiId: session.id,
      soalId: question.soalId,
      kunci: keyRows[0]?.huruf || null,
      pembahasan: explanationRows[0]?.pembahasan || null,
    };
    const members = await io.in(room).fetchSockets();
    for (const member of members) {
      if (["guru", "smartboard"].includes(member.user?.role)) {
        member.emit("answer:revealed", envelope(revealed, "Kunci jawaban dibuka"));
      } else if (member.user?.role === "siswa") {
        const answer = await realtime.getAnswerForStudent(
          session.id,
          question.soalId,
          Number(member.user.sub),
          attemptId,
        );
        if (answer) {
          member.emit(EVENTS.ANSWER_RESULT, envelope({
            benar: Boolean(answer.benar),
            poin: answer.poin,
            kunci: revealed.kunci,
            pembahasan: revealed.pembahasan,
          }));
        }
      }
    }
    io.to(room).emit(EVENTS.LEADERBOARD_UPDATE, envelope(await realtime.getLeaderboard(attemptId)));
    return revealed;
  }

  function scheduleQuestionTimeout(room, session, questions, index) {
    clearTimeout(questionTimers.get(room));
    const question = questions[index];
    if (!question) return;
    const startedAt = questionStartedAt.get(room) || Date.now();
    const deadline = startedAt + question.durasiDetik * 1000;
    const timer = setTimeout(() => {
      void beginAutomaticAdvance(room, session, questions, index)
        .catch((error) => reportAutomaticAdvanceError(room, error));
    }, Math.max(0, deadline - Date.now()));
    questionTimers.set(room, timer);
  }

  async function advanceQuestion(room, session, questions, expectedIndex) {
    if (currentQuestion.get(room) !== expectedIndex || advancingRooms.has(room)) return null;
    advancingRooms.add(room);
    clearRoomTimers(room);
    const nextIndex = expectedIndex + 1;
    const attemptId = currentAttemptId.get(room);
    try {
      if (nextIndex >= questions.length) {
        await realtime.finishSession(session.id, session.guru_id, attemptId);
        const leaderboard = await realtime.getLeaderboard(attemptId);
        io.to(room).emit(EVENTS.GAME_END, envelope({
          sesiId: session.id,
          percobaanId: attemptId,
          percobaanKe: currentAttemptNumber.get(room),
          juara: leaderboard[0] || null,
          skorAkhir: leaderboard,
        }, "Permainan selesai"));
        clearSessionState(room);
      } else {
        currentQuestion.set(room, nextIndex);
        questionStartedAt.set(room, Date.now());
        await realtime.updateAttemptProgress(attemptId, nextIndex, questionStartedAt.get(room));
        showQuestion(
          io,
          room,
          session,
          questions,
          nextIndex,
          questionStartedAt.get(room),
          attemptId,
          currentAttemptNumber.get(room),
        );
        scheduleQuestionTimeout(room, session, questions, nextIndex);
      }
      return nextIndex;
    } finally {
      advancingRooms.delete(room);
    }
  }

  async function beginAutomaticAdvance(room, session, questions, index) {
    if (currentQuestion.get(room) !== index || transitioningQuestions.has(room)) return;
    transitioningQuestions.set(room, index);
    clearTimeout(questionTimers.get(room));
    questionTimers.delete(room);

    await revealAnswer(room, session, questions, index, currentAttemptId.get(room));
    if (currentQuestion.get(room) !== index || transitioningQuestions.get(room) !== index) return;

    const timer = setTimeout(() => {
      void advanceQuestion(room, session, questions, index)
        .catch((error) => reportAutomaticAdvanceError(room, error));
    }, revealDelayMs);
    transitionTimers.set(room, timer);
  }

  function startAutomaticAdvance(room, session, questions, index) {
    void beginAutomaticAdvance(room, session, questions, index)
      .catch((error) => reportAutomaticAdvanceError(room, error));
  }

  io.use((socket, next) => {
    const token = getToken(socket);
    if (!token) return next(new Error("Token diperlukan untuk koneksi realtime"));
    try {
      const user = jwt.verify(token, process.env.JWT_SECRET);
      if (!["guru", "siswa", "smartboard"].includes(user.role)) {
        return next(new Error("Peran tidak diizinkan untuk koneksi realtime"));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error("Token realtime tidak valid atau kedaluwarsa"));
    }
  });

  io.on("connection", (socket) => {
    socket.on(EVENTS.ROOM_OPEN, async (payload = {}, ack) => {
      try {
        if (!["guru", "smartboard"].includes(socket.user.role)) {
          return sendError(socket, ack, 403, "Hanya guru atau smartboard dapat membuka ruang sesi");
        }
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || !authorizedHost(socket, session)) {
          return sendError(socket, ack, 404, "Sesi tidak ditemukan atau bukan milik guru ini");
        }
        const lobby = await realtime.openSessionLobby(session.id, session.guru_id);
        if (lobby.error) return sendError(socket, ack, lobby.status, lobby.error);

        const room = lobby.session.kode_room;
        socket.join(room);

        const attemptId = currentAttemptId.get(room);
        const isRunning = lobby.session.status === "berlangsung"
          && sessionQuestions.has(room)
          && Boolean(attemptId);

        if (isRunning) {
          const questions = sessionQuestions.get(room);
          const index = currentQuestion.get(room) || 0;
          socket.emit(EVENTS.GAME_START, envelope({
            sesiId: session.id,
            kodeRoom: room,
            template: lobby.session.template,
            percobaanId: attemptId,
            percobaanKe: currentAttemptNumber.get(room),
          }, "Sesi sedang berlangsung"));
          if (lobby.session.template === "rebut_sawah") {
            socket.emit(EVENTS.SAWAH_UPDATE, envelope(await realtime.getTerritoryBoard(attemptId)));
          }
          if (questions[index]) {
            const item = questions[index];
            socket.emit(EVENTS.QUESTION_SHOW, envelope({
              sesiId: session.id,
              percobaanId: attemptId,
              percobaanKe: currentAttemptNumber.get(room),
              nomor: index + 1,
              total: questions.length,
              soalId: item.soalId,
              teks: item.teks,
              opsi: item.opsi,
              durasiDetik: item.durasiDetik,
              durasiSisaDetik: remainingSeconds(item, questionStartedAt.get(room)),
            }));
          }
          socket.emit(EVENTS.LEADERBOARD_UPDATE, envelope(await realtime.getLeaderboard(attemptId)));
        }

        if (typeof ack === "function") {
          ack(envelope({
            sesiId: session.id,
            kodeRoom: room,
            template: lobby.session.template,
            status: lobby.session.status,
            isRunning,
            totalSoal: lobby.totalSoal,
            peserta: lobby.peserta,
          }, isRunning ? "Sesi sedang berlangsung" : "Ruang tunggu siap"));
        }
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat membuka ruang sesi");
      }
    });

    socket.on(EVENTS.ROOM_JOIN, async (payload = {}, ack) => {
      try {
        if (socket.user.role !== "siswa") return sendError(socket, ack, 403, "Hanya siswa dapat bergabung sebagai peserta");
        const token = getToken(socket, payload);
        if (!token) return sendError(socket, ack, 401, "Token siswa diperlukan");
        const verified = jwt.verify(token, process.env.JWT_SECRET);
        if (verified.role !== "siswa" || String(verified.sub) !== String(socket.user.sub)) {
          return sendError(socket, ack, 403, "Token siswa tidak sesuai dengan koneksi");
        }
        const kodeRoom = String(payload.kodeRoom || "").trim();
        if (!/^\d{6}$/.test(kodeRoom)) return sendError(socket, ack, 400, "Kode room harus enam digit");
        const participant = await realtime.joinSession(Number(socket.user.sub), kodeRoom);
        if (!participant) return sendError(socket, ack, 404, "Sesi tidak ditemukan untuk kelas siswa");
        socket.join(kodeRoom);
        const member = {
          siswaId: Number(socket.user.sub),
          nama: participant.nama_siswa,
          tim: participant.tim,
          sesiId: participant.id,
          template: participant.template,
        };
        socket.to(kodeRoom).emit(EVENTS.ROOM_PLAYER_JOINED, envelope(member, "Siswa bergabung"));
        if (participant.template === "rebut_sawah") {
          if (participant.percobaan_id) {
            socket.emit(EVENTS.SAWAH_UPDATE, envelope(await realtime.getTerritoryBoard(participant.percobaan_id)));
          }
        }
        if (participant.status === "berlangsung") {
          const questions = await realtime.getSafeQuestions(participant.kuis_id);
          const session = await realtime.getSessionByRoom(kodeRoom);
          const currentIndex = currentQuestion.has(kodeRoom)
            ? currentQuestion.get(kodeRoom)
            : Number(participant.soal_aktif) || 0;
          const startedAt = questionStartedAt.get(kodeRoom) || timestamp(participant.soal_mulai_at);
          if (participant.percobaan_id && !currentAttemptId.has(kodeRoom)) {
            currentAttemptId.set(kodeRoom, participant.percobaan_id);
            currentAttemptNumber.set(kodeRoom, participant.percobaan_ke);
            currentQuestion.set(kodeRoom, currentIndex);
            questionStartedAt.set(kodeRoom, startedAt);
            sessionQuestions.set(kodeRoom, questions);
            scheduleQuestionTimeout(kodeRoom, session, questions, currentIndex);
          }
          if (questions[currentIndex]) {
            const item = questions[currentIndex];
            socket.emit(EVENTS.QUESTION_SHOW, envelope({
              sesiId: participant.id,
              percobaanId: participant.percobaan_id,
              percobaanKe: participant.percobaan_ke,
              nomor: currentIndex + 1,
              total: questions.length,
              soalId: item.soalId,
              teks: item.teks,
              opsi: item.opsi,
              durasiDetik: item.durasiDetik,
              durasiSisaDetik: remainingSeconds(item, startedAt),
            }));
          }
        }
        if (typeof ack === "function") ack(envelope(member, "Berhasil bergabung"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat bergabung ke room");
      }
    });

    socket.on(EVENTS.GAME_START, async (payload = {}, ack) => {
      try {
        if (!["guru", "smartboard"].includes(socket.user.role)) return sendError(socket, ack, 403, "Hanya guru atau smartboard dapat memulai permainan");
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || !authorizedHost(socket, session)) return sendError(socket, ack, 404, "Sesi tidak ditemukan atau bukan milik guru ini");
        const started = await realtime.startSession(session.id, session.guru_id);
        if (started.error) return sendError(socket, ack, started.status, started.error);
        const room = started.session.kode_room;
        const attemptId = started.attempt.id;
        if (
          session.status === "berlangsung"
          && sessionQuestions.has(room)
          && currentAttemptId.get(room) === attemptId
        ) {
          const questions = sessionQuestions.get(room);
          const index = currentQuestion.get(room) || 0;
          socket.join(room);
          socket.emit(EVENTS.GAME_START, envelope({ sesiId: session.id, kodeRoom: room }, "Sesi dilanjutkan"));
          if (questions[index]) {
            const item = questions[index];
            socket.emit(EVENTS.QUESTION_SHOW, envelope({
              sesiId: session.id,
              percobaanId: attemptId,
              percobaanKe: started.attempt.nomor,
              nomor: index + 1,
              total: questions.length,
              soalId: item.soalId,
              teks: item.teks,
              opsi: item.opsi,
              durasiDetik: item.durasiDetik,
              durasiSisaDetik: remainingSeconds(item, questionStartedAt.get(room)),
            }));
            if (!questionTimers.has(room) && !transitionTimers.has(room) && !transitioningQuestions.has(room)) {
              scheduleQuestionTimeout(room, session, questions, index);
            }
          }
          if (typeof ack === "function") ack(envelope({
            sesiId: session.id,
            kodeRoom: room,
            percobaanId: attemptId,
            percobaanKe: started.attempt.nomor,
          }, "Sesi dilanjutkan"));
          return;
        }
        const questions = await realtime.getSafeQuestions(started.session.kuis_id);
        sessionQuestions.set(room, questions);
        currentAttemptId.set(room, attemptId);
        currentAttemptNumber.set(room, started.attempt.nomor);
        const index = Number(started.attempt.soal_aktif) || 0;
        const startedAt = timestamp(started.attempt.soal_mulai_at);
        currentQuestion.set(room, index);
        questionStartedAt.set(room, startedAt);
        socket.join(room);
        io.to(room).emit(EVENTS.GAME_START, envelope({
          sesiId: session.id,
          kodeRoom: room,
          template: started.session.template,
          percobaanId: attemptId,
          percobaanKe: started.attempt.nomor,
        }));
        if (session.template === "rebut_sawah") {
          io.to(room).emit(EVENTS.SAWAH_UPDATE, envelope(await realtime.getTerritoryBoard(attemptId)));
        }
        showQuestion(io, room, session, questions, index, startedAt, attemptId, started.attempt.nomor);
        scheduleQuestionTimeout(room, session, questions, index);
        if (typeof ack === "function") ack(envelope({
          sesiId: session.id,
          kodeRoom: room,
          percobaanId: attemptId,
          percobaanKe: started.attempt.nomor,
        }, "Permainan dimulai"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat memulai permainan");
      }
    });

    socket.on(EVENTS.ANSWER_SUBMIT, async (payload = {}, ack) => {
      try {
        if (socket.user.role !== "siswa") return sendError(socket, ack, 403, "Hanya siswa dapat mengirim jawaban");
        const room = String(payload.kodeRoom || "");
        if (!socket.rooms.has(room)) return sendError(socket, ack, 403, "Siswa belum bergabung ke room sesi");
        const session = await realtime.getSessionByRoom(room);
        const questions = sessionQuestions.get(room);
        const index = currentQuestion.get(room) || 0;
        const question = questions?.[index];
        if (!session || !question || Number(payload.soalId) !== Number(question.soalId)) {
          return sendError(socket, ack, 409, "Soal ini bukan soal aktif");
        }
        const elapsedMs = Math.max(0, Date.now() - (questionStartedAt.get(room) || Date.now()));
        if (elapsedMs > question.durasiDetik * 1000) {
          return sendError(socket, ack, 409, "Waktu menjawab soal telah habis");
        }
        const result = await realtime.saveRealtimeAnswer(
          Number(socket.user.sub),
          {
            ...payload,
            sesiId: session.id,
            percobaanId: currentAttemptId.get(room),
            waktuMs: elapsedMs,
          },
          question.soalId,
        );
        if (result.error) return sendError(socket, ack, result.status, result.error);
        const attemptId = currentAttemptId.get(room);
        const counts = await realtime.getAnswerCounts(session.id, question.soalId, attemptId);
        io.to(room).emit(EVENTS.ANSWER_COUNT, envelope(counts[0]));
        if (Number(counts[0]?.total) > 0 && Number(counts[0]?.sudah) >= Number(counts[0]?.total)) {
          startAutomaticAdvance(room, session, questions, index);
        }
        if (typeof ack === "function") ack(envelope({ diterima: true }, "Jawaban diterima"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Jawaban tidak dapat disimpan");
      }
    });

    socket.on(EVENTS.ANSWER_REVEAL, async (payload = {}, ack) => {
      try {
        if (!["guru", "smartboard"].includes(socket.user.role)) return sendError(socket, ack, 403, "Hanya guru atau smartboard dapat membuka jawaban");
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || !authorizedHost(socket, session)) return sendError(socket, ack, 404, "Sesi tidak ditemukan atau bukan milik guru ini");
        const room = session.kode_room;
        const questions = sessionQuestions.get(room) || await realtime.getSafeQuestions(session.kuis_id);
        const index = currentQuestion.get(room) || 0;
        const question = questions[index];
        if (!question || (payload.soalId && Number(payload.soalId) !== Number(question.soalId))) {
          return sendError(socket, ack, 409, "Soal tidak sesuai dengan soal aktif");
        }
        const revealed = await revealAnswer(room, session, questions, index, currentAttemptId.get(room));
        if (typeof ack === "function") ack(envelope(revealed, "Kunci jawaban dibuka"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat membuka kunci jawaban");
      }
    });

    socket.on(EVENTS.QUESTION_NEXT, async (payload = {}, ack) => {
      try {
        if (!["guru", "smartboard"].includes(socket.user.role)) return sendError(socket, ack, 403, "Hanya guru atau smartboard dapat melanjutkan soal");
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || !authorizedHost(socket, session)) return sendError(socket, ack, 404, "Sesi tidak ditemukan atau bukan milik guru ini");
        const room = session.kode_room;
        const questions = sessionQuestions.get(room) || await realtime.getSafeQuestions(session.kuis_id);
        const activeIndex = currentQuestion.get(room) || 0;
        const nextIndex = await advanceQuestion(room, session, questions, activeIndex);
        if (nextIndex === null) return sendError(socket, ack, 409, "Soal sedang berpindah atau sesi telah selesai");
        if (typeof ack === "function") ack(envelope({ nomorBerikutnya: nextIndex + 1 }));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat melanjutkan soal");
      }
    });

    socket.on(EVENTS.SAWAH_PICK, async (payload = {}, ack) => {
      try {
        if (socket.user.role !== "siswa") return sendError(socket, ack, 403, "Hanya siswa dapat memilih petak");
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || session.kode_room !== String(payload.kodeRoom || "")) {
          return sendError(socket, ack, 404, "Sesi Rebut Sawah tidak ditemukan");
        }
        const baris = Number(payload.baris);
        const kolom = Number(payload.kolom);
        if (!Number.isInteger(baris) || !Number.isInteger(kolom) || baris < 1 || baris > 5 || kolom < 1 || kolom > 5) {
          return sendError(socket, ack, 400, "Baris dan kolom petak harus antara 1 dan 5");
        }
        const attemptId = currentAttemptId.get(session.kode_room);
        const result = await realtime.claimTerritory(
          Number(payload.sesiId),
          attemptId,
          Number(socket.user.sub),
          baris,
          kolom,
        );
        if (result.error) return sendError(socket, ack, result.status, result.error);
        const room = String(payload.kodeRoom || "");
        io.to(room).emit(EVENTS.SAWAH_UPDATE, envelope({
          petak: result,
          timGiliran: result.timPemilik,
          papan: await realtime.getTerritoryBoard(attemptId),
        }));
        io.to(room).emit(EVENTS.LEADERBOARD_UPDATE, envelope(await realtime.getLeaderboard(attemptId)));
        if (typeof ack === "function") ack(envelope(result, "Petak berhasil dimiliki"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat memilih petak");
      }
    });

    socket.on(EVENTS.GAME_END, async (payload = {}, ack) => {
      try {
        if (!["guru", "smartboard"].includes(socket.user.role)) return sendError(socket, ack, 403, "Hanya guru atau smartboard dapat mengakhiri permainan");
        const session = await realtime.getSessionById(Number(payload.sesiId));
        if (!session || !authorizedHost(socket, session)) return sendError(socket, ack, 404, "Sesi tidak ditemukan atau bukan milik guru ini");
        const attemptId = currentAttemptId.get(session.kode_room);
        if (!attemptId) return sendError(socket, ack, 409, "Tidak ada percobaan yang sedang berlangsung");
        await realtime.finishSession(session.id, session.guru_id, attemptId);
        const scores = await realtime.getLeaderboard(attemptId);
        const result = {
          sesiId: session.id,
          percobaanId: attemptId,
          percobaanKe: currentAttemptNumber.get(session.kode_room),
          juara: scores[0] || null,
          skorAkhir: scores,
        };
        io.to(session.kode_room).emit(EVENTS.GAME_END, envelope(result, "Permainan selesai"));
        clearSessionState(session.kode_room);
        if (typeof ack === "function") ack(envelope(result, "Permainan selesai"));
      } catch (error) {
        sendError(socket, ack, 400, error.message || "Tidak dapat mengakhiri permainan");
      }
    });
  });
}
