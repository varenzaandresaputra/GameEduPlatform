import { useEffect, useRef, useState } from "react";
import { apiRequest, connectRealtime } from "../services/api";
import { emitWithAck } from "../services/socket";
import "./StudentGameView.css";

export default function StudentGameView({ onBackToRoleSelection }) {
  const [classCode, setClassCode] = useState("");
  const [nis, setNis] = useState("");
  const [student, setStudent] = useState(null);
  const [token, setToken] = useState(null);
  const [roomInput, setRoomInput] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [question, setQuestion] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [answerStatus, setAnswerStatus] = useState("");
  const [answerResult, setAnswerResult] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [finished, setFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const socketRef = useRef(null);

  useEffect(() => {
    if (!token || !roomCode) return undefined;
    let active = true;
    const socket = connectRealtime(token);
    socketRef.current = socket;

    socket.on("connect", async () => {
      if (active) setConnected(true);
      try {
        await emitWithAck(socket, "room:join", { kodeRoom: roomCode });
        if (active) {
          setJoined(true);
          setError("");
        }
      } catch (joinError) {
        if (active) {
          setConnected(false);
          setJoined(false);
          setError(joinError.message === "Sesi tidak ditemukan untuk kelas siswa"
            ? "Sesi tidak ditemukan, tidak cocok dengan kelas, atau sudah berakhir. Minta guru mulai sesi baru lalu masukkan kode room terbaru."
            : joinError.message);
          setRoomCode("");
        }
        socket.disconnect();
      }
    });
    socket.on("connect_error", (socketError) => {
      if (active) setError(socketError.message || "Koneksi realtime gagal.");
    });
    socket.on("disconnect", () => {
      if (active) setConnected(false);
    });
    socket.on("game:error", (response) => {
      if (active) setError(response.pesan || "Permintaan permainan gagal.");
    });
    socket.on("question:show", (response) => {
      if (!active) return;
      setQuestion(response.data);
      setSecondsLeft(response.data.durasiSisaDetik ?? response.data.durasiDetik ?? 20);
      setAnswerStatus("");
      setAnswerResult(null);
      setFinished(false);
    });
    socket.on("answer:result", (response) => {
      if (!active) return;
      setAnswerResult(response.data);
      setAnswerStatus("Hasil jawaban dibuka oleh guru.");
    });
    socket.on("leaderboard:update", (response) => {
      if (active) setLeaderboard(response.data);
    });
    socket.on("game:end", () => {
      if (active) setFinished(true);
    });

    return () => {
      active = false;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, roomCode]);

  useEffect(() => {
    if (!question) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [question]);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await apiRequest("/mobile/masuk", {
        method: "POST",
        body: { kodeKelas: classCode.trim(), nis: nis.trim() },
        token: null,
      });
      setStudent(result.siswa);
      setToken(result.token);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = (event) => {
    event.preventDefault();
    const cleanCode = roomInput.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("Kode room harus terdiri dari 6 angka.");
      return;
    }
    setError("");
    setQuestion(null);
    setJoined(false);
    setRoomCode(cleanCode);
  };

  const handleAnswer = async (option) => {
    if (!question || answerStatus || secondsLeft <= 0) return;
    setAnswerStatus("Mengirim jawaban...");
    setError("");
    try {
      await emitWithAck(socketRef.current, "answer:submit", {
        kodeRoom: roomCode,
        soalId: question.soalId,
        opsi: option.huruf,
      });
      setAnswerStatus("Jawaban terkirim. Menunggu siswa lain menjawab atau waktu habis.");
    } catch (answerError) {
      setAnswerStatus("");
      setError(answerError.message);
    }
  };

  const handleLeaveRoom = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setRoomCode("");
    setRoomInput("");
    setQuestion(null);
    setAnswerStatus("");
    setAnswerResult(null);
    setLeaderboard([]);
    setJoined(false);
    setFinished(false);
    setError("");
  };

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #dbe3ee",
    borderRadius: "18px",
    padding: "24px",
    boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)",
  };

  return (
    <main className="student-game-page">
      <section className="student-game-shell">
        <header className="student-game-heading">
          <strong>GameEdu</strong>
          <span>Permainan siswa</span>
          {onBackToRoleSelection && (
            <button type="button" className="student-game-link" onClick={onBackToRoleSelection}>
              Ganti jenis akun
            </button>
          )}
        </header>

        {error && <div className="student-game-error" role="alert">{error}</div>}

        {!student ? (
          <form className="student-game-card" style={cardStyle} onSubmit={handleLogin}>
            <h1>Masuk sebagai siswa</h1>
            <p>Gunakan kode kelas dan NIS yang diberikan guru.</p>
            <button
              type="button"
              className="student-game-demo"
              onClick={() => {
                setClassCode("GME-X12A");
                setNis("20261001");
                setError("");
              }}
            >
              Isi Demo Siswa
            </button>
            <label>
              Kode kelas
              <input
                autoComplete="off"
                required
                value={classCode}
                onChange={(event) => setClassCode(event.target.value.toUpperCase())}
                placeholder="Contoh: GME-X12A"
              />
            </label>
            <label>
              NIS
              <input
                autoComplete="username"
                required
                value={nis}
                onChange={(event) => setNis(event.target.value)}
                placeholder="Masukkan NIS"
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Memeriksa..." : "Masuk"}
            </button>
          </form>
        ) : !roomCode ? (
          <form className="student-game-card" style={cardStyle} onSubmit={handleJoinRoom}>
            <h1>Hai, {student.nama}</h1>
            <p>Kelas {student.kelas} · Tim {student.tim}</p>
            <label>
              Kode room dari smartboard
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                pattern="[0-9]{6}"
                required
                value={roomInput}
                onChange={(event) => setRoomInput(event.target.value.replace(/\D/g, ""))}
                placeholder="6 angka"
              />
            </label>
            <button type="submit">Gabung permainan</button>
          </form>
        ) : (
          <section className="student-game-card" style={cardStyle} aria-live="polite">
            <div className="student-game-room">
              <span>Room {roomCode}</span>
              <span>{connected ? "Terhubung" : "Menghubungkan..."}</span>
              <button type="button" className="student-game-link" onClick={handleLeaveRoom}>
                Keluar room
              </button>
            </div>

            {finished ? (
              <div className="student-game-waiting">
                <h1>Permainan selesai</h1>
                <p>Terima kasih sudah bermain, {student.nama}.</p>
              </div>
            ) : question ? (
              <>
                <div className="student-game-question-meta">
                  Soal {question.nomor} dari {question.total}
                  <strong>{secondsLeft} detik</strong>
                </div>
                <h1 className="student-game-question">{question.teks}</h1>
                <div className="student-game-options">
                  {question.opsi.map((option) => (
                    <button
                      type="button"
                      key={option.huruf}
                      disabled={Boolean(answerStatus) || secondsLeft <= 0}
                      onClick={() => handleAnswer(option)}
                    >
                      <strong>{option.huruf}</strong>
                      <span>{option.teks}</span>
                    </button>
                  ))}
                </div>
                {answerStatus && <p className="student-game-status" role="status">{answerStatus}</p>}
                {answerResult && (
                  <div className="student-game-result">
                    <strong>{answerResult.benar ? "Benar!" : "Belum tepat"}</strong>
                    <span>{answerResult.poin} poin</span>
                    {answerResult.pembahasan && <p>{answerResult.pembahasan}</p>}
                  </div>
                )}
              </>
            ) : (
              <div className="student-game-waiting">
                <h1>{joined ? "Menunggu soal" : "Bergabung..."}</h1>
                <p>{joined ? "Tunggu guru memulai permainan." : "Menghubungkan ke room permainan."}</p>
              </div>
            )}

            {leaderboard.length > 0 && (
              <ol className="student-game-leaderboard" aria-label="Papan peringkat">
                {leaderboard.slice(0, 5).map((entry, index) => (
                  <li key={entry.siswaId}>
                    <span>{index + 1}. {entry.nama}</span>
                    <strong>{entry.poin} poin</strong>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
