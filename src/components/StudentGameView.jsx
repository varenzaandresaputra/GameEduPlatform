import { useEffect, useRef, useState } from "react";
import { apiRequest, connectRealtime } from "../services/api";
import { emitWithAck } from "../services/socket";
import {
  playClaimSound,
  playCorrectSound,
  playTapSound,
  playTickSound,
  playVictorySound,
  playWrongSound,
} from "../utils/sound";
import "./StudentGameView.css";

export default function StudentGameView({ onBackToRoleSelection }) {
  const [classCode, setClassCode] = useState("");
  const [nis, setNis] = useState("");
  const [student, setStudent] = useState(null);
  const [token, setToken] = useState(null);
  const [roomInput, setRoomInput] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [sessionInfo, setSessionInfo] = useState(null);
  const [sawahBoard, setSawahBoard] = useState([]);
  const [claimsAvailable, setClaimsAvailable] = useState(0);
  const [claimMessage, setClaimMessage] = useState("");
  const [isPickingTile, setIsPickingTile] = useState(false);
  const [question, setQuestion] = useState(null);
  const [selectedOptionKey, setSelectedOptionKey] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [answerStatus, setAnswerStatus] = useState("");
  const [answerResult, setAnswerResult] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [finished, setFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const soundEnabledRef = useRef(true);
  const socketRef = useRef(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!token || !roomCode) return undefined;
    let active = true;
    const socket = connectRealtime(token);
    socketRef.current = socket;

    socket.on("connect", async () => {
      if (active) setConnected(true);
      try {
        const joinedData = await emitWithAck(socket, "room:join", { kodeRoom: roomCode });
        if (active) {
          setJoined(true);
          setSessionInfo({
            sesiId: joinedData.sesiId,
            template: joinedData.template,
            tim: joinedData.tim,
          });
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
    socket.on("game:start", (response) => {
      if (!active) return;
      if (response?.data) {
        setSessionInfo((prev) => ({
          ...(prev || {}),
          sesiId: response.data.sesiId ?? prev?.sesiId,
          template: response.data.template ?? prev?.template,
        }));
      }
      setFinished(false);
    });
    socket.on("sawah:update", (response) => {
      if (!active || !response?.data) return;
      const data = response.data;
      setSawahBoard(Array.isArray(data) ? data : data.papan || []);
    });
    socket.on("question:show", (response) => {
      if (!active) return;
      setQuestion(response.data);
      setSelectedOptionKey("");
      setSecondsLeft(response.data.durasiSisaDetik ?? response.data.durasiDetik ?? 20);
      setAnswerStatus("");
      setAnswerResult(null);
      setFinished(false);
    });
    socket.on("answer:result", (response) => {
      if (!active) return;
      setAnswerResult(response.data);
      setAnswerStatus("Hasil jawaban dibuka oleh guru.");
      if (response.data?.benar) {
        playCorrectSound(soundEnabledRef.current);
        setClaimsAvailable((prev) => prev + 1);
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((best) => Math.max(best, next));
          return next;
        });
      } else {
        playWrongSound(soundEnabledRef.current);
        setStreak(0);
      }
    });
    socket.on("leaderboard:update", (response) => {
      if (active) setLeaderboard(response.data);
    });
    socket.on("game:end", () => {
      if (active) {
        setFinished(true);
        playVictorySound(soundEnabledRef.current);
      }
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
      setSecondsLeft((remaining) => {
        const next = Math.max(0, remaining - 1);
        if (next > 0 && next <= 3) {
          playTickSound(soundEnabledRef.current);
        }
        return next;
      });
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
    setSessionInfo(null);
    setSawahBoard([]);
    setClaimsAvailable(0);
    setClaimMessage("");
    setStreak(0);
    setBestStreak(0);
    setJoined(false);
    setRoomCode(cleanCode);
  };

  const handleAnswer = async (option) => {
    if (!question || answerStatus || secondsLeft <= 0) return;
    playTapSound(soundEnabled);
    setSelectedOptionKey(option.huruf);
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
      setSelectedOptionKey("");
      setAnswerStatus("");
      setError(answerError.message);
    }
  };

  const handleLeaveRoom = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setRoomCode("");
    setRoomInput("");
    setSessionInfo(null);
    setSawahBoard([]);
    setClaimsAvailable(0);
    setClaimMessage("");
    setStreak(0);
    setBestStreak(0);
    setQuestion(null);
    setAnswerStatus("");
    setAnswerResult(null);
    setLeaderboard([]);
    setJoined(false);
    setFinished(false);
    setError("");
  };

  const handlePickTerritory = async (plot) => {
    if (!socketRef.current || !sessionInfo?.sesiId || claimsAvailable <= 0 || plot.timPemilik || isPickingTile) {
      return;
    }
    setIsPickingTile(true);
    setError("");
    setClaimMessage("");
    try {
      const result = await emitWithAck(socketRef.current, "sawah:pick", {
        sesiId: sessionInfo.sesiId,
        kodeRoom: roomCode,
        baris: plot.baris,
        kolom: plot.kolom,
      });
      playClaimSound(soundEnabled);
      setClaimsAvailable((prev) => Math.max(0, prev - 1));
      setClaimMessage(`Berhasil merebut petak (${result.baris},${result.kolom}) +${result.nilai} poin untuk Tim ${result.timPemilik}!`);
    } catch (pickError) {
      setError(pickError.message || "Petak tidak dapat direbut.");
    } finally {
      setIsPickingTile(false);
    }
  };

  const myLeaderboardEntry = leaderboard.find((entry) => Number(entry.siswaId) === Number(student?.id));
  const timerTotal = question?.durasiDetik || 20;
  const timerPct = Math.min(100, Math.max(0, (secondsLeft / timerTotal) * 100));
  const timerToneClass = secondsLeft <= 5 ? "is-danger" : secondsLeft <= 10 ? "is-warn" : "";

  const cardStyle = {
    background: "rgba(255, 255, 255, 0.96)",
    border: "1px solid #dbe3ee",
    borderRadius: "20px",
    padding: "24px",
    boxShadow: "0 18px 42px rgba(37, 99, 235, 0.1)",
  };

  return (
    <main className="student-game-page">
      <section className="student-game-shell">
        <header className="student-game-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span className="student-brand-pill">GE</span>
            <strong>GameEdu</strong>
            <span style={{ fontSize: "13px", color: "#64748b" }}>Arena Siswa</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              className="student-sound-btn"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? "Matikan efek suara" : "Nyalakan efek suara"}
            >
              {soundEnabled ? "🔊 Suara" : "🔇 Bisu"}
            </button>
            {onBackToRoleSelection && (
              <button type="button" className="student-game-link" onClick={onBackToRoleSelection}>
                Ganti jenis akun
              </button>
            )}
          </div>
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
              <span className="student-room-pill">
                Room {roomCode} · Tim {student.tim}
                {myLeaderboardEntry ? ` · ${myLeaderboardEntry.poin} poin` : ""}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {streak >= 2 && (
                  <span className="student-streak-pill" role="status">
                    🔥 {streak}x Streak!
                  </span>
                )}
                <span className={connected ? "student-conn-dot is-on" : "student-conn-dot"}>
                  {connected ? "Terhubung" : "Menghubungkan..."}
                </span>
                <button type="button" className="student-game-link" onClick={handleLeaveRoom}>
                  Keluar
                </button>
              </div>
            </div>

            {finished ? (
              <div className="student-game-waiting">
                <div className="student-victory-badge" aria-hidden="true">🏆</div>
                <h1>Permainan selesai!</h1>
                <p>Kerja bagus, {student.nama}!</p>
                <div className="student-summary-pills">
                  {myLeaderboardEntry && (
                    <span className="student-summary-chip">
                      Skor akhir: <strong>{myLeaderboardEntry.poin} poin</strong>
                    </span>
                  )}
                  {bestStreak >= 2 && (
                    <span className="student-summary-chip is-fire">
                      🔥 Rekor Streak: <strong>{bestStreak}x</strong>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  style={{ marginTop: "16px" }}
                  onClick={handleLeaveRoom}
                >
                  Gabung room lain
                </button>
              </div>
            ) : question ? (
              <>
                <div className="student-game-question-meta">
                  <span>Soal {question.nomor} dari {question.total}</span>
                  <strong className={timerToneClass}>{secondsLeft} detik</strong>
                </div>
                <div className="student-timer-track" aria-hidden="true">
                  <div
                    className={`student-timer-fill ${timerToneClass}`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
                <h1 className="student-game-question">{question.teks}</h1>
                <div className="student-game-options">
                  {question.opsi.map((option) => (
                    <button
                      type="button"
                      key={option.huruf}
                      className={`opt-${option.huruf} ${selectedOptionKey === option.huruf ? "is-picked" : ""}`}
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
                  <div className={answerResult.benar ? "student-game-result is-correct" : "student-game-result is-wrong"}>
                    <strong>{answerResult.benar ? "🎉 Benar! Mantap!" : "💡 Belum tepat, tetap semangat!"}</strong>
                    <span>Total skor: {answerResult.poin} poin</span>
                    {answerResult.pembahasan && <p>{answerResult.pembahasan}</p>}
                  </div>
                )}
              </>
            ) : (
              <div className="student-game-waiting">
                <h1>{joined ? "Menunggu guru memulai" : "Bergabung..."}</h1>
                <p>
                  {joined
                    ? `Anda sudah masuk sebagai ${student.nama} (Tim ${student.tim}).${sessionInfo?.template === "rebut_sawah" ? " Mode: Territory Grid." : ""} Soal akan muncul begitu guru menekan Mulai.`
                    : "Menghubungkan ke room permainan."}
                </p>
              </div>
            )}

            {sessionInfo?.template === "rebut_sawah" && sawahBoard.length > 0 && !finished && (
              <div className="student-sawah-panel">
                <div className="student-sawah-head">
                  <strong>Papan Territory Grid (Tim {student.tim})</strong>
                  <span className={claimsAvailable > 0 ? "sawah-claim-badge is-ready" : "sawah-claim-badge"}>
                    {claimsAvailable > 0
                      ? `${claimsAvailable} kesempatan rebut petak`
                      : "Jawab benar untuk merebut petak"}
                  </span>
                </div>
                {claimMessage && <p className="student-game-status" role="status">{claimMessage}</p>}
                <div className="student-sawah-grid" role="grid" aria-label="Papan Territory Grid 5x5">
                  {sawahBoard.map((plot) => {
                    const owned = Boolean(plot.timPemilik);
                    const canPick = !owned && claimsAvailable > 0 && !isPickingTile;
                    const toneClass = owned ? `is-team-${plot.timPemilik}` : "";
                    return (
                      <button
                        key={`${plot.baris}-${plot.kolom}`}
                        type="button"
                        className={`student-sawah-tile ${toneClass} ${canPick ? "is-pickable" : ""}`}
                        disabled={!canPick}
                        onClick={() => handlePickTerritory(plot)}
                      >
                        <strong>{owned ? `Tim ${plot.timPemilik}` : plot.nilai}</strong>
                        <small>{plot.baris === 3 && plot.kolom === 3 && !owned ? "Lumbung" : `${plot.baris},${plot.kolom}`}</small>
                      </button>
                    );
                  })}
                </div>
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
