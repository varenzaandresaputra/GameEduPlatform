import { useEffect, useMemo, useRef, useState } from "react";
import { connectRealtime, getAppShareUrl } from "../services/api";
import { emitWithAck } from "../services/socket";
import {
  playClaimSound,
  playTapSound,
  playVictorySound,
} from "../utils/sound";

const SMARTBOARD_SESSIONS = [
  {
    id: "sb-ses-1",
    code: "SC",
    tone: "amber",
    title: "Speed Clash",
    meta: "Bab 3 · Barisan dan deret · 10 soal · mode Latihan",
  },
  {
    id: "sb-ses-2",
    code: "TG",
    tone: "blue",
    title: "Territory Grid",
    meta: "Bab 2 · Fungsi · 12 soal · mode Arena (tim)",
  },
  {
    id: "sb-ses-3",
    code: "SC",
    tone: "amber",
    title: "Speed Clash",
    meta: "Bab 3 · Latihan remedial · 8 soal · mode Latihan",
  },
];

const DEFAULT_HOST_QUESTIONS = [
  {
    id: "hq-1",
    prompt: "Tabungan naik Rp5.000 per minggu dari Rp20.000. Kapan mencapai Rp100.000?",
    options: [
      { key: "A", text: "16 minggu", tone: "blue" },
      { key: "B", text: "20 minggu", tone: "orange" },
      { key: "C", text: "15 minggu", tone: "teal" },
      { key: "D", text: "18 minggu", tone: "indigo" },
    ],
    answered: 14,
  },
  {
    id: "hq-2",
    prompt: "Model mana yang cocok untuk pertumbuhan bakteri: aritmetika atau geometri?",
    options: [
      { key: "A", text: "Geometri (rasio tetap)", tone: "blue" },
      { key: "B", text: "Aritmetika (selisih tetap)", tone: "orange" },
      { key: "C", text: "Konstan", tone: "teal" },
      { key: "D", text: "Linear menurun", tone: "indigo" },
    ],
    answered: 16,
  },
  {
    id: "hq-3",
    prompt: "Jumlah 10 suku pertama deret 2 + 4 + 6 + ... adalah?",
    options: [
      { key: "A", text: "100", tone: "blue" },
      { key: "B", text: "110", tone: "orange" },
      { key: "C", text: "90", tone: "teal" },
      { key: "D", text: "120", tone: "indigo" },
    ],
    answered: 18,
  },
];

const LEADERBOARD_ROWS = [
  { rank: 1, name: "Tim Komering", score: 860 },
  { rank: 2, name: "Rara", score: 820 },
  { rank: 3, name: "Dimas", score: 790 },
  { rank: 4, name: "Salsa", score: 760 },
  { rank: 5, name: "Fajar", score: 700 },
];

const CLASS_CHOICES = ["XI IPA 2", "XII MIPA 1", "X IPA 1", "XI IPA 1"];

export default function SmartboardView({
  currentUser,
  activeClass,
  history = [],
  questions = [],
  onOpenGame,
  onCloseGame,
  activeGameSession = null,
  realtimeToken = null,
  apiMode = false,
}) {
  const [stage, setStage] = useState("login");
  const [emailInput, setEmailInput] = useState(currentUser?.email || "");
  const [passwordInput, setPasswordInput] = useState("••••••••");
  const [autoLogoutChecked, setAutoLogoutChecked] = useState(true);

  const [className, setClassName] = useState(activeClass?.name || "XI IPA 2");
  const [studentCount, setStudentCount] = useState(activeClass?.students || 32);
  const [showClassPicker, setShowClassPicker] = useState(false);

  const [activeSession, setActiveSession] = useState(SMARTBOARD_SESSIONS[0]);
  const [qIndex, setQIndex] = useState(2);
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const shellRef = useRef(null);
  const realtimeSocketRef = useRef(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [isGameRunning, setIsGameRunning] = useState(false);
  const [isStartingGame, setIsStartingGame] = useState(false);
  const [lobbyParticipants, setLobbyParticipants] = useState([]);
  const [liveQuestion, setLiveQuestion] = useState(null);
  const [liveAnswerCount, setLiveAnswerCount] = useState(null);
  const [liveLeaderboard, setLiveLeaderboard] = useState([]);
  const [liveBoard, setLiveBoard] = useState([]);
  const [lastBoardClaim, setLastBoardClaim] = useState("");
  const [isAnswerRevealed, setIsAnswerRevealed] = useState(false);
  const [realtimeError, setRealtimeError] = useState("");
  const [gameFinished, setGameFinished] = useState(false);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(max-width: 768px)");
    const handleChange = () => setIsMobile(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (!activeGameSession) return undefined;
    let active = true;

    const socket = connectRealtime(realtimeToken || undefined);
    realtimeSocketRef.current = socket;
    const showError = (error) => {
      if (active) setRealtimeError(error.message || "Koneksi realtime gagal.");
    };
    socket.on("connect", () => {
      setGameFinished(false);
      setIsGameRunning(false);
      setLiveQuestion(null);
      setLiveAnswerCount(null);
      setLiveLeaderboard([]);
      setLiveBoard([]);
      setLastBoardClaim("");
      setSecondsLeft(0);
      setRealtimeError("");
      setIsSocketConnected(true);
      emitWithAck(socket, "room:open", { sesiId: activeGameSession.id })
        .then((lobbyData) => {
          if (!active) return;
          setLobbyParticipants(Array.isArray(lobbyData?.peserta) ? lobbyData.peserta : []);
          setIsGameRunning(Boolean(lobbyData?.isRunning));
          setRealtimeError("");
        })
        .catch(showError);
    });
    socket.on("disconnect", () => {
      if (active) setIsSocketConnected(false);
    });
    socket.on("connect_error", showError);
    socket.on("game:error", (error) => {
      if (active) setRealtimeError(error.pesan || "Operasi realtime gagal.");
    });
    socket.on("room:player-joined", (response) => {
      if (!active || !response?.data) return;
      playTapSound(soundEnabledRef.current);
      setLobbyParticipants((prev) => {
        if (prev.some((p) => Number(p.siswaId) === Number(response.data.siswaId))) return prev;
        return [...prev, response.data];
      });
    });
    socket.on("game:start", () => {
      if (!active) return;
      setIsGameRunning(true);
      setGameFinished(false);
      setRealtimeError("");
    });
    socket.on("question:show", (response) => {
      if (!active) return;
      setIsGameRunning(true);
      setLiveQuestion(response.data);
      setQIndex(Math.max(0, response.data.nomor - 1));
      setSecondsLeft(response.data.durasiSisaDetik ?? response.data.durasiDetik ?? 20);
      setIsAnswerRevealed(false);
      setSelectedOption(null);
    });
    socket.on("answer:count", (response) => {
      if (active) setLiveAnswerCount(response.data);
    });
    socket.on("answer:revealed", () => {
      if (active) setIsAnswerRevealed(true);
    });
    socket.on("leaderboard:update", (response) => {
      if (active) setLiveLeaderboard(response.data);
    });
    socket.on("sawah:update", (response) => {
      if (!active) return;
      const data = response.data;
      setLiveBoard(Array.isArray(data) ? data : data.papan || []);
      if (data?.petak?.timPemilik) {
        playClaimSound(soundEnabledRef.current);
        setLastBoardClaim(
          `Tim ${data.petak.timPemilik} merebut petak (${data.petak.baris},${data.petak.kolom}) +${data.petak.nilai} poin!`
        );
      }
    });
    socket.on("game:end", () => {
      if (active) {
        setGameFinished(true);
        setIsGameRunning(false);
        setRealtimeError("");
        playVictorySound(soundEnabledRef.current);
      }
    });

    return () => {
      active = false;
      socket.disconnect();
      realtimeSocketRef.current = null;
    };
  }, [activeGameSession, realtimeToken]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await (shellRef.current || document.documentElement).requestFullscreen();
      }
    } catch {
      // Abaikan jika browser memblokir fullscreen
    }
  };

  const hostQuestions = useMemo(() => {
    if (!Array.isArray(questions) || questions.length === 0) {
      return DEFAULT_HOST_QUESTIONS;
    }
    return questions.slice(0, 5).map((q, i) => ({
      id: q.id || `q-${i}`,
      prompt: q.question || q.prompt || DEFAULT_HOST_QUESTIONS[i % 3].prompt,
      options:
        Array.isArray(q.options) && q.options.length >= 2
          ? q.options.slice(0, 4).map((opt, idx) => ({
              key: ["A", "B", "C", "D"][idx],
              text: typeof opt === "string" ? opt : opt.text || String(opt),
              tone: ["blue", "orange", "teal", "indigo"][idx],
            }))
          : DEFAULT_HOST_QUESTIONS[i % 3].options,
      answered: 14 + ((i * 2) % 10),
    }));
  }, [questions]);

  const currentQuestion = liveQuestion
    ? {
        id: liveQuestion.soalId,
        prompt: liveQuestion.teks,
        options: liveQuestion.opsi.map((option, index) => ({
          key: option.huruf,
          text: option.teks,
          tone: ["blue", "orange", "teal", "indigo"][index % 4],
        })),
        answered: liveAnswerCount?.sudah ?? 0,
      }
    : hostQuestions[qIndex % hostQuestions.length] || DEFAULT_HOST_QUESTIONS[2];
  const displaySession = activeGameSession
      ? {
          title: activeGameSession.template || activeGameSession.nama || "Sesi Game",
        }
      : activeSession;
  const visibleStage = activeGameSession ? "host" : stage;

  useEffect(() => {
    if (activeGameSession) {
      if (!isGameRunning || !liveQuestion || isAnswerRevealed || gameFinished) return undefined;
      const timer = setInterval(() => {
        setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(timer);
    }
    if (stage !== "host" || !isTimerRunning) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 20));
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, activeGameSession, isGameRunning, liveQuestion, isAnswerRevealed, gameFinished, isTimerRunning]);

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    setStage("home");
  };

  const handleOpenScreen = (ses) => {
    setActiveSession(ses);
    setQIndex(2);
    setSecondsLeft(20);
    setIsTimerRunning(false);
    setSelectedOption(null);
    setStage("host");
  };

  const startRealtimeGame = async () => {
    if (!realtimeSocketRef.current || !activeGameSession) return;
    setIsStartingGame(true);
    setRealtimeError("");
    try {
      await emitWithAck(realtimeSocketRef.current, "game:start", { sesiId: activeGameSession.id });
      setIsGameRunning(true);
      setGameFinished(false);
    } catch (error) {
      setRealtimeError(error.message || "Tidak dapat memulai sesi.");
    } finally {
      setIsStartingGame(false);
    }
  };

  const advanceRealtimeQuestion = async () => {
    try {
      await emitWithAck(realtimeSocketRef.current, "question:next", { sesiId: activeGameSession.id });
      setIsAnswerRevealed(false);
    } catch (error) {
      setRealtimeError(error.message);
    }
  };

  const revealRealtimeAnswer = async () => {
    try {
      await emitWithAck(realtimeSocketRef.current, "answer:reveal", {
        sesiId: activeGameSession.id,
        soalId: liveQuestion?.soalId,
      });
    } catch (error) {
      setRealtimeError(error.message);
    }
  };

  const teacherLabel = currentUser?.name || "[Nama Guru]";
  const subjectLabel = currentUser?.subject || "Matematika";

  const recentHistory =
    Array.isArray(history) && history.length > 0
      ? history.slice(0, 3)
      : [
          { id: "h-1", title: "Speed Clash · Bab 2", time: "Kemarin" },
          { id: "h-2", title: "Speed Clash · Bab 1", time: "Senin" },
          { id: "h-3", title: "Territory Grid · Bab 1", time: "Minggu lalu" },
        ];

  if (visibleStage === "login") {
    return (
      <section
        className="dolan-sb-shell"
        aria-label="Login smartboard"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          padding: isMobile ? "14px" : "20px",
          marginTop: "12px",
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          borderRadius: "18px",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <header
          className="dolan-sb-topbar"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            padding: "14px 16px",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "14px",
          }}
        >
          <div
            className="dolan-sb-brand"
            style={{ display: "flex", alignItems: "center", gap: "10px" }}
          >
            <span
              className="dolan-sb-logo-badge"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "#2563eb",
                color: "#ffffff",
                fontWeight: 700,
              }}
            >
              GE
            </span>
            <strong>GameEdu</strong>
          </div>
          <div
            className="dolan-sb-top-actions"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
              width: isMobile ? "100%" : "auto",
              justifyContent: isMobile ? "space-between" : "flex-end",
            }}
          >
            <span className="dolan-sb-top-meta" style={{ fontSize: "13px" }}>
              Smartboard · [{className}]
            </span>
            <button
              type="button"
              className="dolan-sb-ghost-btn"
              style={{
                padding: "7px 12px",
                border: "1px solid #cbd5e1",
                borderRadius: "10px",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 600,
                fontSize: "12.5px",
                cursor: "pointer",
              }}
              onClick={() => setSoundEnabled((prev) => !prev)}
            >
              {soundEnabled ? "🔊 Suara" : "🔇 Bisu"}
            </button>
            <button
              type="button"
              className="dolan-sb-ghost-btn"
              style={{
                padding: "8px 12px",
                border: "1px solid #cbd5e1",
                borderRadius: "10px",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
              onClick={() => {
                if (activeGameSession && typeof onCloseGame === "function") {
                  onCloseGame();
                  return;
                }
                setStage("home");
              }}
            >
              Ke Beranda layar →
            </button>
          </div>
        </header>

        <h2
          className="dolan-sb-hero-title"
          style={{
            margin: 0,
            fontSize: isMobile ? "21px" : "24px",
            fontWeight: 800,
            color: "#0f172a",
          }}
        >
          Masuk sebagai guru
        </h2>

        <div
          className="dolan-sb-login-grid"
          style={{
            display: "grid",
            gridTemplateColumns: isMobile
              ? "1fr"
              : "minmax(0, 1.2fr) minmax(260px, 1fr)",
            gap: "16px",
            alignItems: "start",
          }}
        >
          <div
            className="dolan-sb-qr-card"
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              gap: "16px",
              alignItems: isMobile ? "flex-start" : "center",
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "16px",
              padding: "18px",
              minWidth: 0,
            }}
          >
            <div
              className="dolan-sb-qr-box"
              aria-hidden="true"
              style={{
                position: "relative",
                width: "104px",
                height: "104px",
                minWidth: "104px",
                border: "2px solid #0f172a",
                borderRadius: "12px",
                background: "#f8fafc",
              }}
            >
              <div className="qr-corner tl" />
              <div className="qr-corner tr" />
              <div className="qr-corner bl" />
              <div className="qr-dots" />
            </div>

            <div
              className="dolan-sb-qr-copy"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                minWidth: 0,
              }}
            >
              <span className="dolan-sb-pill">Disarankan</span>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                Pindai dari HP atau laptop
              </h3>
              <p style={{ margin: 0, fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
                Buka dashboard guru, pilih <strong>Hubungkan smartboard</strong>,
                lalu pindai kode ini. Kata sandi tidak perlu diketik di layar kelas.
              </p>
              <div className="dolan-sb-code-line">
                <span>Atau masukkan kode </span>
                <strong>K7Q-29D</strong>
              </div>
              <small style={{ color: "#64748b", fontSize: "12px" }}>
                Kode berganti setiap 60 detik.
              </small>
            </div>
          </div>

          <form
            className="dolan-sb-login-form"
            onSubmit={handleLoginSubmit}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "16px",
              padding: "18px",
              minWidth: 0,
            }}
          >
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
              Masuk dengan akun
            </h3>
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              <span>Email guru</span>
              <input
                type="email"
                value={emailInput}
                placeholder="nama@sekolah.sch.id"
                onChange={(e) => setEmailInput(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "10px",
                  background: "#ffffff",
                }}
              />
            </label>
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              <span>Kata sandi</span>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "10px",
                  background: "#ffffff",
                }}
              />
            </label>
            <label
              className="dolan-sb-check"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13px",
              }}
            >
              <input
                type="checkbox"
                checked={autoLogoutChecked}
                onChange={(e) => setAutoLogoutChecked(e.target.checked)}
              />
              <span>Keluar otomatis setelah 30 menit tidak aktif</span>
            </label>

            <button
              type="submit"
              className="dolan-sb-btn-orange full"
              style={{
                width: "100%",
                padding: "10px 16px",
                border: "none",
                borderRadius: "10px",
                background: "#ea580c",
                color: "#ffffff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Masuk
            </button>
          </form>
        </div>
      </section>
    );
  }

  if (visibleStage === "host") {
    const totalQuestions = liveQuestion?.total || Math.max(10, hostQuestions.length);
    const currentNum = (qIndex % totalQuestions) + 1;
    const progressPct = Math.min(100, Math.max(0, (secondsLeft / (liveQuestion?.durasiDetik || 20)) * 100));
    const bgMap = {
      blue: "#2563eb",
      orange: "#ea580c",
      teal: "#0d9488",
      indigo: "#4f46e5",
    };

    return (
      <section
        ref={shellRef}
        className="dolan-sb-shell"
        aria-label="Host view smartboard"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          padding: isMobile ? "14px" : "20px",
          marginTop: isFullscreen ? "0" : "12px",
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          borderRadius: isFullscreen ? "0" : "18px",
          maxWidth: "100%",
          minHeight: isFullscreen ? "100vh" : "auto",
          boxSizing: "border-box",
          overflowY: isFullscreen ? "auto" : "visible",
        }}
      >
        <header
          className="dolan-sb-host-head"
          style={{
            display: "flex",
            alignItems: isMobile ? "stretch" : "center",
            justifyContent: "space-between",
            flexDirection: isMobile ? "column" : "row",
            gap: "12px",
            padding: "14px 16px",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "14px",
          }}
        >
          <div
            className="dolan-sb-host-left"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
              minWidth: 0,
            }}
          >
            <button
              type="button"
              className="dolan-sb-back-btn"
              style={{
                padding: "8px 14px",
                border: "1px solid #cbd5e1",
                borderRadius: "10px",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 600,
                cursor: "pointer",
              }}
              onClick={() => {
                if (activeGameSession && typeof onCloseGame === "function") {
                  onCloseGame();
                  return;
                }
                setStage("home");
              }}
            >
              {activeGameSession ? "← Kembali ke sesi" : "← Beranda layar"}
            </button>
            <span
              className="dolan-sb-host-title"
              style={{ fontSize: "13.5px", color: "#334155" }}
            >
              <strong>GameEdu</strong> · {displaySession.title} · {subjectLabel} · {activeGameSession?.chapter || "Bab 3"}
            </span>
          </div>

          <div
            className="dolan-sb-host-right"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: isMobile ? "space-between" : "flex-end",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <span
              className="dolan-sb-q-counter"
              style={{
                fontSize: "12.5px",
                fontWeight: 700,
                background: "#f1f5f9",
                padding: "6px 12px",
                borderRadius: "999px",
              }}
            >
              Soal {currentNum} / {totalQuestions}
            </span>
            <div
              className="dolan-sb-room-box"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                padding: "6px 12px",
                borderRadius: "10px",
                fontSize: "12.5px",
              }}
            >
              <span>Kode room</span>
              <strong style={{ fontSize: "14px", color: "#1d4ed8" }}>
                {activeGameSession?.kodeRoom || "482 913"}
              </strong>
              {liveQuestion?.percobaanKe && (
                <span>Percobaan ke-{liveQuestion.percobaanKe}</span>
              )}
            </div>
            <button
              type="button"
              className="dolan-sb-ghost-btn"
              style={{
                padding: "7px 12px",
                border: "1px solid #cbd5e1",
                borderRadius: "10px",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 600,
                fontSize: "12.5px",
                cursor: "pointer",
              }}
              onClick={() => setSoundEnabled((prev) => !prev)}
            >
              {soundEnabled ? "🔊 Suara" : "🔇 Bisu"}
            </button>
            <button
              type="button"
              className="dolan-sb-ghost-btn"
              style={{
                padding: "7px 12px",
                border: "1px solid #cbd5e1",
                borderRadius: "10px",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 600,
                fontSize: "12.5px",
                cursor: "pointer",
              }}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            </button>
          </div>
        </header>

        {realtimeError && <div className="alert error" role="alert">{realtimeError}</div>}
        {gameFinished && (
          <div
            className="alert success"
            role="status"
            style={{
              background: "linear-gradient(135deg, #dcfce7 0%, #fef9c3 100%)",
              border: "1px solid #86efac",
              padding: "16px",
              borderRadius: "14px",
            }}
          >
            <strong style={{ display: "block", fontSize: "16px", marginBottom: "8px", color: "#065f46" }}>
              🏆 Permainan Selesai! Podium Pemenang
            </strong>
            {liveLeaderboard.length > 0 ? (
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "8px" }}>
                {liveLeaderboard.slice(0, 3).map((entry, idx) => (
                  <div
                    key={entry.siswaId || idx}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #bbf7d0",
                      borderRadius: "12px",
                      padding: "8px 14px",
                      fontWeight: 700,
                      fontSize: "13.5px",
                      color: "#0f172a",
                    }}
                  >
                    {idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉"} {entry.nama} · Tim {entry.tim} ({entry.poin} poin)
                  </div>
                ))}
              </div>
            ) : null}
            <span style={{ fontSize: "13px" }}>
              Guru dapat memulai percobaan berikutnya pada sesi yang sama.
            </span>
          </div>
        )}
        {apiMode && activeGameSession && (
          <div className="alert info" role="status">
            {isSocketConnected ? "Smartboard tersambung realtime." : "Menghubungkan smartboard ke sesi..."}
            {activeGameSession.kodeRoom ? ` Kode room: ${activeGameSession.kodeRoom}` : ""}
            {!isGameRunning && !gameFinished ? " · Timer menunggu guru menekan tombol Mulai." : ""}
          </div>
        )}
        {(activeGameSession?.template === "Territory Grid" || activeGameSession?.template === "rebut_sawah") && liveBoard.length > 0 && (
          <div
            className="dolan-sb-prompt-card"
            aria-label="Papan Territory Grid realtime"
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "16px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <strong style={{ fontSize: "15px", color: "#0f172a" }}>Papan Territory Grid (5×5)</strong>
                <span style={{ display: "block", fontSize: "12.5px", color: "#64748b" }}>
                  {lastBoardClaim || "Siswa yang menjawab benar dapat memilih petak kosong dari perangkatnya."}
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {[
                  { code: "A", bg: "#dbeafe", border: "#3b82f6", text: "#1e40af" },
                  { code: "B", bg: "#ffedd5", border: "#f97316", text: "#9a3412" },
                  { code: "C", bg: "#d1fae5", border: "#10b981", text: "#065f46" },
                  { code: "D", bg: "#ffe4e6", border: "#f43f5e", text: "#9f1239" },
                ].map((team) => {
                  const count = liveBoard.filter((plot) => plot.timPemilik === team.code).length;
                  return (
                    <span
                      key={team.code}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        background: team.bg,
                        border: `1px solid ${team.border}`,
                        color: team.text,
                        fontSize: "12px",
                        fontWeight: 700,
                      }}
                    >
                      Tim {team.code}: {count}
                    </span>
                  );
                })}
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(44px, 1fr))",
                gap: "8px",
              }}
            >
              {liveBoard.map((plot) => {
                const teamColors = {
                  A: { bg: "#dbeafe", border: "#3b82f6", text: "#1e40af" },
                  B: { bg: "#ffedd5", border: "#f97316", text: "#9a3412" },
                  C: { bg: "#d1fae5", border: "#10b981", text: "#065f46" },
                  D: { bg: "#ffe4e6", border: "#f43f5e", text: "#9f1239" },
                };
                const styleColor = plot.timPemilik ? teamColors[plot.timPemilik] : null;
                const isCenter = plot.baris === 3 && plot.kolom === 3;
                return (
                  <div
                    key={`${plot.baris}-${plot.kolom}`}
                    style={{
                      padding: "10px 6px",
                      textAlign: "center",
                      borderRadius: "10px",
                      border: `1.5px solid ${styleColor ? styleColor.border : isCenter ? "#f59e0b" : "#cbd5e1"}`,
                      background: styleColor ? styleColor.bg : isCenter ? "#fef3c7" : "#f8fafc",
                      color: styleColor ? styleColor.text : "#0f172a",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    <div>{plot.timPemilik ? `Tim ${plot.timPemilik}` : plot.nilai}</div>
                    <small style={{ fontSize: "10.5px", fontWeight: 600, opacity: 0.78 }}>
                      {plot.timPemilik ? `+${plot.nilai}` : isCenter ? "Lumbung" : `${plot.baris},${plot.kolom}`}
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div
          className="dolan-sb-host-grid"
          style={{
            display: "grid",
            gridTemplateColumns: isMobile
              ? "1fr"
              : "minmax(0, 1.7fr) minmax(240px, 1fr)",
            gap: "16px",
            alignItems: "start",
          }}
        >
          <div
            className="dolan-sb-host-main"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              minWidth: 0,
            }}
          >
            {activeGameSession && !isGameRunning && !gameFinished ? (
              <div
                className="dolan-sb-prompt-card"
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "16px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", color: "#2563eb" }}>
                      Ruang Tunggu Sesi Game
                    </span>
                    <h2 style={{ margin: "4px 0 0", fontSize: isMobile ? "19px" : "22px", color: "#0f172a" }}>
                      Menunggu siswa bergabung sebelum timer dimulai
                    </h2>
                  </div>
                  <div
                    style={{
                      background: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      borderRadius: "12px",
                      padding: "10px 16px",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>KODE ROOM</div>
                    <strong style={{ fontSize: "24px", color: "#1d4ed8", letterSpacing: "0.08em" }}>
                      {activeGameSession.kodeRoom}
                    </strong>
                  </div>
                </div>

                <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.5 }}>
                  Minta siswa buka <strong style={{ wordBreak: "break-all" }}>{getAppShareUrl("siswa")}</strong> dari HP dan masukkan kode room di atas. Timer soal <strong>belum berjalan</strong> sampai Anda menekan tombol <strong>Mulai</strong>.
                </p>

                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "8px" }}>
                    Siswa bergabung ({lobbyParticipants.length})
                  </div>
                  {lobbyParticipants.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                      Belum ada siswa yang masuk ke room.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      {lobbyParticipants.map((p) => (
                        <span
                          key={p.siswaId}
                          style={{
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            borderRadius: "999px",
                            padding: "5px 12px",
                            fontSize: "13px",
                            fontWeight: 600,
                            color: "#0f172a",
                          }}
                        >
                          {p.nama} · Tim {p.tim}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="dolan-sb-btn-orange"
                    style={{
                      padding: "12px 22px",
                      border: "none",
                      borderRadius: "12px",
                      background: "#2563eb",
                      color: "#ffffff",
                      fontSize: "15px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                    disabled={!isSocketConnected || isStartingGame}
                    onClick={startRealtimeGame}
                  >
                    {isStartingGame ? "Memulai sesi..." : "Mulai Permainan"}
                  </button>
                </div>
              </div>
            ) : (
              <>
            <div
              className="dolan-sb-prompt-card"
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
                padding: "18px",
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontSize: isMobile ? "17px" : "20px",
                  lineHeight: 1.45,
                  color: "#0f172a",
                }}
              >
                {currentQuestion.prompt}
              </h2>
            </div>

            <div
              className="dolan-sb-options-grid"
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: "12px",
              }}
            >
              {currentQuestion.options.map((opt) => {
                const picked = selectedOption === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`dolan-sb-opt tone-${opt.tone} ${
                      picked ? "is-picked" : ""
                    }`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      textAlign: "left",
                      padding: "14px 16px",
                      borderRadius: "14px",
                      border: picked
                        ? "2px solid #0f172a"
                        : "2px solid transparent",
                      background: bgMap[opt.tone] || "#2563eb",
                      color: "#ffffff",
                      fontSize: "14.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                      minWidth: 0,
                    }}
                    disabled={Boolean(activeGameSession)}
                    onClick={() => setSelectedOption(opt.key)}
                  >
                    <span
                      className="dolan-sb-opt-key"
                      style={{
                        width: "28px",
                        height: "28px",
                        minWidth: "28px",
                        borderRadius: "8px",
                        background: "rgba(255, 255, 255, 0.22)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                      }}
                    >
                      {opt.key}
                    </span>
                    <span className="dolan-sb-opt-text">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="dolan-sb-host-controls"
              style={{
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                justifyContent: "space-between",
                gap: "10px",
              }}
            >
              {!activeGameSession && (
                <button
                  type="button"
                  className="dolan-sb-ghost-btn"
                  style={{
                    padding: "9px 14px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "10px",
                    background: isTimerRunning ? "#fef2f2" : "#2563eb",
                    color: isTimerRunning ? "#b91c1c" : "#ffffff",
                    fontWeight: 700,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                  }}
                  onClick={() => setIsTimerRunning((prev) => !prev)}
                >
                  {isTimerRunning ? "Jeda timer" : "Mulai timer"}
                </button>
              )}
              {!activeGameSession && (
                <button
                  type="button"
                  className="dolan-sb-ghost-btn"
                  style={{
                    padding: "9px 14px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "10px",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontWeight: 600,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                  }}
                  onClick={() =>
                    setQIndex(
                      (prev) => (prev - 1 + hostQuestions.length) % hostQuestions.length
                    )
                  }
                >
                  Soal sebelumnya
                </button>
              )}
              {activeGameSession && gameFinished ? (
                <button
                  type="button"
                  className="dolan-sb-btn-orange"
                  style={{
                    padding: "9px 16px",
                    border: "none",
                    borderRadius: "10px",
                    background: "#2563eb",
                    color: "#ffffff",
                    fontWeight: 600,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                  }}
                  disabled={!isSocketConnected || isStartingGame}
                  onClick={startRealtimeGame}
                >
                  {isStartingGame ? "Memulai..." : "Mulai percobaan baru"}
                </button>
              ) : (
                <button
                  type="button"
                  className="dolan-sb-btn-orange"
                  style={{
                    padding: "9px 16px",
                    border: "none",
                    borderRadius: "10px",
                    background: "#ea580c",
                    color: "#ffffff",
                    fontWeight: 600,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                  }}
                  disabled={Boolean(activeGameSession && gameFinished)}
                  onClick={activeGameSession ? advanceRealtimeQuestion : () => {
                    setQIndex((prev) => (prev + 1) % hostQuestions.length);
                    setSecondsLeft(20);
                    setIsTimerRunning(false);
                    setSelectedOption(null);
                  }}
                >
                  Soal berikutnya →
                </button>
              )}
              {activeGameSession && (
                <button
                  type="button"
                  className="dolan-sb-ghost-btn"
                  style={{
                    padding: "9px 14px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "10px",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontWeight: 600,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                  }}
                  disabled={!liveQuestion || isAnswerRevealed || gameFinished}
                  onClick={revealRealtimeAnswer}
                >
                  {isAnswerRevealed ? "Jawaban sudah dibuka" : "Buka kunci jawaban"}
                </button>
              )}
            </div>
              </>
            )}
          </div>

          <aside
            className="dolan-sb-host-side"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              minWidth: 0,
            }}
          >
            <div
              className="dolan-sb-timer-card"
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
                padding: "18px",
              }}
            >
              <span
                className="dolan-sb-side-label"
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "#64748b",
                }}
              >
                Sisa waktu
              </span>
              <div
                className="dolan-sb-timer-num"
                style={{
                  fontSize: "36px",
                  fontWeight: 800,
                  color: "#0f172a",
                  lineHeight: 1.1,
                  marginTop: "6px",
                }}
              >
                {activeGameSession && !isGameRunning && !gameFinished ? "—" : secondsLeft}
              </div>
              <span
                className="dolan-sb-timer-unit"
                style={{ fontSize: "13px", color: "#64748b" }}
              >
                {activeGameSession && !isGameRunning && !gameFinished
                  ? "menunggu mulai"
                  : !activeGameSession && !isTimerRunning
                    ? "detik (siap mulai)"
                    : "detik"}
              </span>
              <div
                className="dolan-sb-timer-bar"
                style={{
                  height: "8px",
                  borderRadius: "999px",
                  background: "#e2e8f0",
                  overflow: "hidden",
                  margin: "10px 0 8px",
                }}
              >
                <div
                  className="dolan-sb-timer-fill"
                  style={{
                    width: `${progressPct}%`,
                    height: "100%",
                    background: secondsLeft <= 5
                      ? "linear-gradient(90deg, #ef4444, #dc2626)"
                      : secondsLeft <= 10
                        ? "linear-gradient(90deg, #f59e0b, #f97316)"
                        : "linear-gradient(90deg, #2563eb, #0ea5e9)",
                    transition: "width 0.35s linear, background 0.25s ease",
                  }}
                />
              </div>
              <small style={{ color: "#475569", fontSize: "12px" }}>
                {currentQuestion.answered} dari {liveAnswerCount?.total ?? studentCount} siswa sudah menjawab
              </small>
            </div>

            <div
              className="dolan-sb-lb-card"
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
                padding: "18px",
              }}
            >
              <h3 style={{ margin: "0 0 10px", fontSize: "15px", fontWeight: 700 }}>
                Papan peringkat
              </h3>
              <ol
                className="dolan-sb-lb-list"
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {(activeGameSession ? liveLeaderboard.map((entry, index) => ({
                  rank: index + 1,
                  name: entry.nama,
                  score: entry.poin,
                })) : LEADERBOARD_ROWS).map((row) => (
                  <li
                    key={row.rank}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "8px 10px",
                      borderRadius: "10px",
                      background: "#f8fafc",
                      fontSize: "13px",
                    }}
                  >
                    <span
                      className="lb-rank"
                      style={{
                        width: "22px",
                        height: "22px",
                        borderRadius: "999px",
                        background: "#e2e8f0",
                        fontSize: "12px",
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {row.rank}
                    </span>
                    <span className="lb-name" style={{ flex: 1, fontWeight: 600 }}>
                      {row.name}
                    </span>
                    <strong className="lb-score" style={{ color: "#1d4ed8" }}>
                      {row.score}
                    </strong>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section
      className="dolan-sb-shell"
      aria-label="Beranda smartboard"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        padding: isMobile ? "14px" : "20px",
        marginTop: "12px",
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: "18px",
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <header
        className="dolan-sb-topbar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
          padding: "14px 16px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "14px",
        }}
      >
        <div
          className="dolan-sb-brand"
          style={{ display: "flex", alignItems: "center", gap: "10px" }}
        >
          <span
            className="dolan-sb-logo-badge"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              background: "#2563eb",
              color: "#ffffff",
              fontWeight: 700,
            }}
          >
            GE
          </span>
          <strong>GameEdu</strong>
        </div>
        <div
          className="dolan-sb-top-actions"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
            width: isMobile ? "100%" : "auto",
            justifyContent: isMobile ? "space-between" : "flex-end",
          }}
        >
          <span className="dolan-sb-top-meta" style={{ fontSize: "13px" }}>
            {teacherLabel} · {subjectLabel}
          </span>
          <button
            type="button"
            className="dolan-sb-ghost-btn"
            style={{
              padding: "8px 14px",
              border: "1px solid #cbd5e1",
              borderRadius: "10px",
              background: "#ffffff",
              color: "#0f172a",
              fontWeight: 600,
              cursor: "pointer",
            }}
            onClick={() => setStage("login")}
          >
            Keluar
          </button>
        </div>
      </header>

      <div
        className="dolan-sb-home-grid"
        style={{
          display: "grid",
          gridTemplateColumns: isMobile
            ? "1fr"
            : "minmax(0, 1.6fr) minmax(240px, 1fr)",
          gap: "16px",
          alignItems: "start",
        }}
      >
        <div
          className="dolan-sb-home-main"
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: isMobile ? "16px" : "20px",
            minWidth: 0,
          }}
        >
          <h2
            className="dolan-sb-hero-title"
            style={{
              margin: 0,
              fontSize: isMobile ? "21px" : "24px",
              fontWeight: 800,
              color: "#0f172a",
            }}
          >
            Selamat datang, siap main?
          </h2>
          <p
            className="dolan-sb-hero-sub"
            style={{ margin: "4px 0 0", fontSize: "14px", color: "#64748b" }}
          >
            Sesi yang dibuat di dashboard guru muncul di sini.
          </p>

          <h3
            className="dolan-sb-subhead"
            style={{
              margin: "18px 0 12px",
              fontSize: "15px",
              fontWeight: 700,
              color: "#1e293b",
            }}
          >
            Sesi siap dimainkan
          </h3>

          <div
            className="dolan-sb-session-list"
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            {SMARTBOARD_SESSIONS.map((ses) => (
              <div
                key={ses.id}
                className="dolan-sb-session-card"
                style={{
                  display: "flex",
                  flexDirection: isMobile ? "column" : "row",
                  alignItems: isMobile ? "stretch" : "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "14px 16px",
                  border: "1px solid #e2e8f0",
                  borderRadius: "14px",
                  background: "#f8fafc",
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  <span
                    className={`dolan-sb-ses-badge tone-${ses.tone}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "42px",
                      height: "42px",
                      minWidth: "42px",
                      borderRadius: "12px",
                      background: ses.tone === "blue" ? "#2563eb" : "#d97706",
                      color: "#ffffff",
                      fontWeight: 800,
                    }}
                  >
                    {ses.code}
                  </span>
                  <div
                    className="dolan-sb-ses-info"
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      gap: "3px",
                      minWidth: 0,
                    }}
                  >
                    <strong style={{ color: "#0f172a", fontSize: "15px" }}>
                      {ses.title}
                    </strong>
                    <span
                      style={{
                        color: "#64748b",
                        fontSize: "12.5px",
                        lineHeight: 1.4,
                      }}
                    >
                      {ses.meta}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="dolan-sb-btn-orange"
                  style={{
                    padding: "10px 16px",
                    border: "none",
                    borderRadius: "10px",
                    background: "#ea580c",
                    color: "#ffffff",
                    fontWeight: 600,
                    cursor: "pointer",
                    width: isMobile ? "100%" : "auto",
                    whiteSpace: isMobile ? "normal" : "nowrap",
                  }}
                  onClick={() => handleOpenScreen(ses)}
                >
                  Buka di layar
                </button>
              </div>
            ))}
          </div>
        </div>

        <aside
          className="dolan-sb-home-side"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "14px",
            minWidth: 0,
          }}
        >
          <div
            className="dolan-sb-dark-card"
            style={{
              background: "#0f172a",
              color: "#f8fafc",
              borderRadius: "16px",
              padding: "18px",
            }}
          >
            <span
              className="dolan-sb-dark-label"
              style={{
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#94a3b8",
              }}
            >
              Kelas aktif
            </span>
            <strong
              className="dolan-sb-dark-class"
              style={{
                display: "block",
                marginTop: "6px",
                fontSize: "20px",
                fontWeight: 800,
                color: "#ffffff",
              }}
            >
              {className}
            </strong>
            <p
              className="dolan-sb-dark-students"
              style={{ margin: "4px 0 12px", fontSize: "13px", color: "#cbd5e1" }}
            >
              {studentCount} siswa terdaftar
            </p>

            <button
              type="button"
              className="dolan-sb-dark-outline-btn"
              style={{
                width: "100%",
                padding: "9px 14px",
                borderRadius: "10px",
                border: "1px solid rgba(248, 250, 252, 0.24)",
                background: "rgba(255, 255, 255, 0.08)",
                color: "#ffffff",
                fontWeight: 600,
                cursor: "pointer",
              }}
              onClick={() => setShowClassPicker((prev) => !prev)}
            >
              Ganti kelas
            </button>

            {showClassPicker && (
              <div
                className="dolan-sb-picker-menu"
                style={{
                  marginTop: "10px",
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "8px",
                }}
              >
                {CLASS_CHOICES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={
                      c === className ? "picker-item is-active" : "picker-item"
                    }
                    style={{
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid #334155",
                      background: c === className ? "#2563eb" : "#1e293b",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                    onClick={() => {
                      setClassName(c);
                      setStudentCount(c === "XI IPA 2" ? 32 : 30);
                      setShowClassPicker(false);
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className="dolan-sb-dark-card"
            style={{
              background: "#0f172a",
              color: "#f8fafc",
              borderRadius: "16px",
              padding: "18px",
            }}
          >
            <h3
              className="dolan-sb-history-title"
              style={{
                margin: "0 0 10px",
                fontSize: "15px",
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              Riwayat sesi
            </h3>
            <ul
              className="dolan-sb-history-list"
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {recentHistory.map((item) => (
                <li
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    fontSize: "13px",
                  }}
                >
                  <span>{item.title}</span>
                  <small style={{ color: "#94a3b8" }}>{item.time}</small>
                </li>
              ))}
            </ul>
            {typeof onOpenGame === "function" && (
              <button
                type="button"
                className="dolan-sb-dark-outline-btn"
                style={{
                  width: "100%",
                  marginTop: "12px",
                  padding: "9px 14px",
                  borderRadius: "10px",
                  border: "1px solid rgba(248, 250, 252, 0.24)",
                  background: "rgba(255, 255, 255, 0.08)",
                  color: "#ffffff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                onClick={onOpenGame}
              >
                Buka Territory Grid
              </button>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}