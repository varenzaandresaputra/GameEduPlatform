import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import process from "node:process";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { io as connect } from "socket.io-client";
import { attachRealtime } from "../src/realtime/index.js";

process.env.JWT_SECRET ||= "GameEdu-realtime-test-secret-32-characters";

let server;
let socketServer;
let url;

before(async () => {
  server = createServer();
  socketServer = new Server(server);
  attachRealtime(socketServer);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => socketServer.close(resolve));
});

test("realtime sockets reject missing and invalid tokens", async () => {
  for (const token of ["", "not-a-jwt"]) {
    const socket = connect(url, {
      auth: token ? { token } : {},
      reconnection: false,
      timeout: 3000,
    });
    const error = await new Promise((resolve, reject) => {
      socket.once("connect_error", resolve);
      socket.once("connect", () => reject(new Error("Unauthenticated socket connected")));
    });
    assert.match(error.message, /Token/);
    socket.disconnect();
  }
});

test("realtime sockets accept a signed student token", async () => {
  const token = jwt.sign(
    { role: "siswa", kelasId: 1 },
    process.env.JWT_SECRET,
    { subject: "1", expiresIn: "1m" },
  );
  const socket = connect(url, {
    auth: { token },
    reconnection: false,
    timeout: 3000,
  });
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  assert.equal(socket.connected, true);
  socket.disconnect();
});

test("realtime advances after all joined students answer and when the question timer expires", async () => {
  const session = {
    id: 77,
    guru_id: 42,
    kuis_id: 9,
    kode_room: "391204",
    status: "terjadwal",
    template: "speed_clash",
  };
  const questions = [
    { soalId: 101, teks: "Pertanyaan 1", durasiDetik: 5, opsi: [] },
    { soalId: 102, teks: "Pertanyaan 2", durasiDetik: 1, opsi: [] },
    { soalId: 103, teks: "Pertanyaan 3", durasiDetik: 5, opsi: [] },
  ];
  const participants = new Set();
  const answers = new Map();
  let attemptNumber = 0;
  let currentAttempt = null;
  let attemptRunning = false;
  const fakeRealtime = {
    getSessionById: async () => session,
    getSessionByRoom: async () => session,
    startSession: async () => {
      if (!attemptRunning) {
        attemptNumber += 1;
        currentAttempt = {
          id: 500 + attemptNumber,
          nomor: attemptNumber,
          soal_aktif: 0,
          soal_mulai_at: new Date(),
          status: "berlangsung",
        };
        attemptRunning = true;
      }
      session.status = "berlangsung";
      return { session: { ...session }, attempt: currentAttempt };
    },
    getSafeQuestions: async () => questions,
    joinSession: async (siswaId) => {
      participants.add(siswaId);
      return {
        id: session.id,
        kuis_id: session.kuis_id,
        status: session.status,
        template: session.template,
        nama_siswa: `Siswa ${siswaId}`,
        tim: "A",
        percobaan_id: currentAttempt?.id || null,
        percobaan_ke: currentAttempt?.nomor || null,
        soal_aktif: currentAttempt?.soal_aktif || 0,
        soal_mulai_at: currentAttempt?.soal_mulai_at || null,
      };
    },
    saveRealtimeAnswer: async (siswaId, body, soalId) => {
      answers.set(`${body.percobaanId}:${soalId}:${siswaId}`, { benar: true, poin: 100 });
      return { correct: true, points: 100 };
    },
    getAnswerCounts: async (_sesiId, soalId, percobaanId) => {
      return [{
        sudah: [...answers.keys()].filter((key) => key.startsWith(`${percobaanId}:${soalId}:`)).length,
        total: participants.size,
      }];
    },
    getAnswerForStudent: async (_sesiId, soalId, siswaId, percobaanId) =>
      answers.get(`${percobaanId}:${soalId}:${siswaId}`),
    getLeaderboard: async () => [],
    updateAttemptProgress: async (percobaanId, index, startedAt) => {
      if (currentAttempt?.id === percobaanId) {
        currentAttempt.soal_aktif = index;
        currentAttempt.soal_mulai_at = new Date(startedAt);
      }
    },
    finishSession: async () => {
      session.status = "selesai";
      attemptRunning = false;
      if (currentAttempt) currentAttempt.status = "selesai";
      return true;
    },
    getTerritoryBoard: async () => [],
  };
  const testServer = createServer();
  const testSocketServer = new Server(testServer);
  attachRealtime(testSocketServer, {
    realtime: fakeRealtime,
    databaseQuery: async (sql) => sql.includes("SELECT huruf")
      ? [{ huruf: "A" }]
      : [{ pembahasan: "Pembahasan" }],
    revealDelayMs: 20,
  });
  await new Promise((resolve) => testServer.listen(0, "127.0.0.1", resolve));
  const testUrl = `http://127.0.0.1:${testServer.address().port}`;
  const connectedSockets = [];
  let host;
  let sessionStarted = false;

  const connectToken = (token) => new Promise((resolve, reject) => {
    const socket = connect(testUrl, { auth: { token }, reconnection: false, timeout: 3000 });
    connectedSockets.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
  const emitAck = (socket, event, payload) => new Promise((resolve, reject) => {
    socket.emit(event, payload, (response) => {
      if (!response?.data) reject(new Error(response?.pesan || `${event} failed`));
      else resolve(response.data);
    });
  });
  const waitForQuestion = (socket, number, timeout = 4000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("question:show", onQuestion);
      reject(new Error(`Question ${number} was not shown`));
    }, timeout);
    const onQuestion = (response) => {
      if (response.data.nomor !== number) return;
      clearTimeout(timer);
      socket.off("question:show", onQuestion);
      resolve(response.data);
    };
    socket.on("question:show", onQuestion);
  });
  const waitForResult = (socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("answer:result", onResult);
      reject(new Error("Answer result was not revealed"));
    }, 3000);
    const onResult = (response) => {
      clearTimeout(timer);
      socket.off("answer:result", onResult);
      resolve(response.data);
    };
    socket.on("answer:result", onResult);
  });
  const waitForGameEnd = (socket, timeout = 8000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("game:end", onEnd);
      reject(new Error("Game end event was not received"));
    }, timeout);
    const onEnd = (response) => {
      clearTimeout(timer);
      socket.off("game:end", onEnd);
      resolve(response.data);
    };
    socket.on("game:end", onEnd);
  });

  try {
    const hostToken = jwt.sign({ role: "guru" }, process.env.JWT_SECRET, { subject: "42", expiresIn: "1m" });
    const studentTokens = [11, 12].map((id) => jwt.sign(
      { role: "siswa", kelasId: 1 },
      process.env.JWT_SECRET,
      { subject: String(id), expiresIn: "1m" },
    ));
    host = await connectToken(hostToken);
    const students = await Promise.all(studentTokens.map(connectToken));
    for (const student of students) {
      await emitAck(student, "room:join", { kodeRoom: session.kode_room });
    }

    const hostQuestion1 = waitForQuestion(host, 1);
    const studentQuestions1 = students.map((student) => waitForQuestion(student, 1));
    await emitAck(host, "game:start", { sesiId: session.id });
    sessionStarted = true;
    assert.equal((await hostQuestion1).soalId, questions[0].soalId);
    assert.equal((await Promise.all(studentQuestions1))[0].percobaanKe, 1);

    await emitAck(students[0], "answer:submit", {
      kodeRoom: session.kode_room,
      soalId: questions[0].soalId,
      opsi: "A",
    });
    let question2Shown = false;
    const question2 = waitForQuestion(host, 2).then((value) => {
      question2Shown = true;
      return value;
    });
    const studentQuestions2 = students.map((student) => waitForQuestion(student, 2));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(question2Shown, false, "The first answer must not advance before other joined students answer");

    const firstStudentResult = waitForResult(students[0]);
    await emitAck(students[1], "answer:submit", {
      kodeRoom: session.kode_room,
      soalId: questions[0].soalId,
      opsi: "A",
    });
    assert.equal((await firstStudentResult).benar, true);
    const nextQuestion = await question2;
    assert.equal(nextQuestion.soalId, questions[1].soalId);
    assert.ok(nextQuestion.durasiSisaDetik >= 1, "The next question should start with its own timer");
    await Promise.all(studentQuestions2);

    const hostQuestion3 = waitForQuestion(host, 3);
    const studentQuestion3 = students.map((student) => waitForQuestion(student, 3));
    const timedQuestion = await hostQuestion3;
    assert.equal(timedQuestion.soalId, questions[2].soalId);
    assert.equal(timedQuestion.percobaanKe, 1);
    assert.ok(timedQuestion.durasiSisaDetik >= 4, "Timeout should reset the following question timer");
    await Promise.all(studentQuestion3);

    const gameEnd = waitForGameEnd(host);
    const endEvent = await gameEnd;
    assert.equal(endEvent.percobaanKe, 1);
    assert.equal([...answers.keys()].filter((key) => key.startsWith("501:")).length, 2);

    const hostQuestion1Again = waitForQuestion(host, 1);
    const studentQuestions1Again = students.map((student) => waitForQuestion(student, 1));
    const restarted = await emitAck(host, "game:start", { sesiId: session.id });
    assert.equal(restarted.percobaanKe, 2);
    assert.equal((await hostQuestion1Again).percobaanKe, 2);
    assert.equal((await Promise.all(studentQuestions1Again))[0].soalId, questions[0].soalId);
    assert.equal([...answers.keys()].filter((key) => key.startsWith("501:")).length, 2);
  } finally {
    if (sessionStarted && host?.connected) {
      try {
        await emitAck(host, "game:end", { sesiId: session.id });
      } catch (error) {
        console.error("Failed to clean up realtime test session:", error);
      }
    }
    for (const socket of connectedSockets) socket.disconnect();
    await new Promise((resolve) => testSocketServer.close(resolve));
  }
});
