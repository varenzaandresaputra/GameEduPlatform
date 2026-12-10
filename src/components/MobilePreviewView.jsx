import { useEffect, useState } from "react";
import "./MobilePreviewView.css";

const PRACTICE_ITEMS = [
  {
    id: "prac-1",
    code: "Bab 3",
    tone: "blue",
    title: "Barisan dan deret",
    meta: "Matematika · 10 soal · lanjutkan 6/10",
    cta: "Main",
  },
  {
    id: "prac-2",
    code: "Bab 2",
    tone: "amber",
    title: "Sistem gerak manusia",
    meta: "Biologi · 12 soal · baru",
    cta: "Main",
  },
];

const SAMPLE_MOBILE_QUESTIONS = [
  {
    id: "mq-1",
    prompt: "Jumlah 10 suku pertama deret 2 + 4 + 6 + ... adalah?",
    options: ["100", "110", "90", "120"],
    correctIndex: 1,
  },
  {
    id: "mq-2",
    prompt: "Jika suku ke-1 = 5 dan beda = 3, berapakah suku ke-4?",
    options: ["11", "14", "17", "20"],
    correctIndex: 1,
  },
];

export default function MobilePreviewView({ questions = [] }) {
  // "splash" | "home" | "room" | "quiz"
  const [screen, setScreen] = useState("splash");
  const [roomCode, setRoomCode] = useState("");
  const [activeTopic, setActiveTopic] = useState("Speed Clash · Bab 3");
  const [qIdx, setQIdx] = useState(0);
  const [pickedIdx, setPickedIdx] = useState(null);
  const [points, setPoints] = useState(940);
  const [alertOpen, setAlertOpen] = useState(false);

  const mobileQuestions =
    Array.isArray(questions) && questions.length > 0
      ? questions.slice(0, 4).map((q, idx) => ({
          id: q.id || `mq-${idx}`,
          prompt:
            q.question ||
            q.prompt ||
            SAMPLE_MOBILE_QUESTIONS[idx % SAMPLE_MOBILE_QUESTIONS.length].prompt,
          options:
            Array.isArray(q.options) && q.options.length >= 2
              ? q.options.slice(0, 4)
              : SAMPLE_MOBILE_QUESTIONS[idx % SAMPLE_MOBILE_QUESTIONS.length].options,
          correctIndex: 0,
        }))
      : SAMPLE_MOBILE_QUESTIONS;

  useEffect(() => {
    if (screen !== "splash") return;
    const t = setTimeout(() => {
      setScreen("home");
    }, 1800);
    return () => clearTimeout(t);
  }, [screen]);

  const startPractice = (label) => {
    setActiveTopic(label);
    setQIdx(0);
    setPickedIdx(null);
    setScreen("quiz");
  };

  const handlePickAnswer = (idx) => {
    if (pickedIdx !== null) return;
    setPickedIdx(idx);
    const currentQ = mobileQuestions[qIdx % mobileQuestions.length];
    if (idx === currentQ.correctIndex) {
      setPoints((prev) => prev + 50);
    }
  };

  const handleNextMobileQ = () => {
    setPickedIdx(null);
    setQIdx((prev) => (prev + 1) % mobileQuestions.length);
  };

  return (
    <section className="dolan-mob-outer" aria-label="Tampilan HP GameEdu">
      <div className="dolan-mob-toolbar">
        <div className="dolan-mob-tabs">
          <button
            type="button"
            className={screen === "splash" ? "mob-tab is-active" : "mob-tab"}
            onClick={() => setScreen("splash")}
          >
            Splash screen
          </button>
          <button
            type="button"
            className={screen === "home" ? "mob-tab is-active" : "mob-tab"}
            onClick={() => setScreen("home")}
          >
            Beranda siswa
          </button>
          <button
            type="button"
            className={screen === "room" ? "mob-tab is-active" : "mob-tab"}
            onClick={() => setScreen("room")}
          >
            Kode room
          </button>
          <button
            type="button"
            className={screen === "quiz" ? "mob-tab is-active" : "mob-tab"}
            onClick={() => setScreen("quiz")}
          >
            Buzzer soal
          </button>
        </div>
      </div>

      <div className="dolan-mob-phone">
        {screen === "splash" && (
          <div
            className="dolan-mob-splash"
            onClick={() => setScreen("home")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") setScreen("home");
            }}
          >
            <div className="mob-splash-shapes" aria-hidden="true">
              <span className="shape s1" />
              <span className="shape s2" />
              <span className="shape s3" />
              <span className="shape s4" />
            </div>

            <div className="mob-splash-center">
              <div className="mob-splash-icon" aria-hidden="true">
                <span className="ic-q1" />
                <span className="ic-q2">★</span>
                <span className="ic-q3" />
                <span className="ic-q4" />
              </div>

              <h1 className="mob-splash-brand">GameEdu</h1>
              <p className="mob-splash-tagline">
                Digital Olah Logika
                <br />
                Ajar Nusantara
              </p>
              <span className="mob-splash-chip">Main sambil mikir</span>
            </div>

            <div className="mob-splash-bottom">
              <div className="mob-splash-loader">
                <span className="mob-splash-loader-bar" />
              </div>
              <div className="mob-univ-badge">GE · UNUHA</div>
              <small>Dikembangkan untuk pembelajaran interaktif</small>
            </div>
          </div>
        )}

        {screen === "home" && (
          <div className="dolan-mob-home">
            <div className="mob-home-top">
              <div className="mob-user-row">
                <button
                  type="button"
                  className="mob-avatar-btn"
                  onClick={() => setScreen("splash")}
                  title="Lihat Splash Screen"
                >
                  RA
                </button>
                <div>
                  <span className="mob-class-sub">XI IPA 2 · SMA Negeri 1</span>
                  <h2 className="mob-greeting">Hai, Rara</h2>
                </div>
              </div>

              <button
                type="button"
                className="mob-bell-btn"
                aria-label="Notifikasi"
                onClick={() => setAlertOpen((prev) => !prev)}
              >
                🔔
              </button>
            </div>

            {alertOpen && (
              <div className="mob-notif-pop">
                Sesi <strong>Speed Clash · Bab 3</strong> sedang terbuka di smartboard.
              </div>
            )}

            <div className="mob-live-card">
              <span className="mob-live-pill">● Sedang berlangsung di kelasmu</span>
              <h3>Speed Clash</h3>
              <p className="mob-live-sub">Matematika · Bab 3</p>
              <p className="mob-live-meta">
                Varenza Andre Saputra · 18 siswa sudah bergabung
              </p>

              <button
                type="button"
                className="mob-join-btn"
                onClick={() => startPractice("Speed Clash · Bab 3")}
              >
                <span>Gabung sekarang</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            <button
              type="button"
              className="mob-room-card"
              onClick={() => setScreen("room")}
            >
              <span className="mob-room-icon" aria-hidden="true">
                ▦
              </span>
              <div className="mob-room-copy">
                <strong>Punya kode room?</strong>
                <span>Ketik kode atau pindai QR di smartboard</span>
              </div>
              <span className="mob-room-arrow" aria-hidden="true">
                →
              </span>
            </button>

            <div className="mob-stats-grid">
              <div className="mob-stat-box">
                <span className="mob-stat-label">Poin minggu ini</span>
                <strong className="mob-stat-num">{points}</strong>
                <span className="mob-stat-foot is-green">+20%</span>
                <div className="mob-stat-bar">
                  <span style={{ width: "78%", background: "#f59e0b" }} />
                </div>
              </div>

              <div className="mob-stat-box">
                <span className="mob-stat-label">Peringkat kelas</span>
                <strong className="mob-stat-num">#2</strong>
                <span className="mob-stat-foot is-muted">dari 32</span>
                <div className="mob-stat-bar">
                  <span style={{ width: "88%", background: "#10b981" }} />
                </div>
              </div>

              <div className="mob-stat-box">
                <span className="mob-stat-label">Akurasi</span>
                <strong className="mob-stat-num">78%</strong>
                <span className="mob-stat-foot is-blue">4 hari beruntun</span>
                <div className="mob-stat-bar">
                  <span style={{ width: "78%", background: "#2563eb" }} />
                </div>
              </div>
            </div>

            <div className="mob-practice-head">
              <h3>Latihan mandiri</h3>
              <button
                type="button"
                className="mob-link-btn"
                onClick={() => startPractice("Latihan Mandiri")}
              >
                Semua
              </button>
            </div>

            <div className="mob-practice-list">
              {PRACTICE_ITEMS.map((item) => (
                <div key={item.id} className="mob-practice-item">
                  <span className={`mob-chap-badge tone-${item.tone}`}>
                    {item.code}
                  </span>
                  <div className="mob-prac-info">
                    <strong>{item.title}</strong>
                    <span>{item.meta}</span>
                  </div>
                  <button
                    type="button"
                    className="mob-play-btn"
                    onClick={() => startPractice(item.title)}
                  >
                    {item.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {screen === "room" && (
          <div className="dolan-mob-subscreen">
            <button
              type="button"
              className="mob-back-link"
              onClick={() => setScreen("home")}
            >
              ← Kembali ke beranda siswa
            </button>
            <h3>Masukkan kode room</h3>
            <p className="mob-sub-desc">
              Lihat kode 6 digit yang tampil di layar smartboard guru.
            </p>
            <input
              type="text"
              maxLength={8}
              placeholder="Contoh: 482 913"
              className="mob-code-input"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            />
            <button
              type="button"
              className="mob-primary-full"
              onClick={() => startPractice(`Room ${roomCode || "482 913"}`)}
            >
              Masuk ke permainan
            </button>
          </div>
        )}

        {screen === "quiz" && (
          <div className="dolan-mob-subscreen">
            <div className="mob-quiz-top">
              <button
                type="button"
                className="mob-back-link"
                onClick={() => setScreen("home")}
              >
                ← Keluar
              </button>
              <span className="mob-quiz-pts">{points} poin</span>
            </div>

            <span className="mob-quiz-topic">{activeTopic}</span>
            <h3 className="mob-quiz-prompt">
              {mobileQuestions[qIdx % mobileQuestions.length].prompt}
            </h3>

            <div className="mob-quiz-choices">
              {mobileQuestions[qIdx % mobileQuestions.length].options.map(
                (opt, idx) => {
                  const chosen = pickedIdx === idx;
                  const isCorrect =
                    idx === mobileQuestions[qIdx % mobileQuestions.length].correctIndex;
                  let cls = "mob-choice-card";
                  if (pickedIdx !== null) {
                    if (isCorrect) cls += " is-correct";
                    else if (chosen) cls += " is-wrong";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={cls}
                      onClick={() => handlePickAnswer(idx)}
                    >
                      <span className="mob-choice-letter">
                        {["A", "B", "C", "D"][idx]}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                }
              )}
            </div>

            {pickedIdx !== null && (
              <button
                type="button"
                className="mob-primary-full"
                style={{ marginTop: "14px" }}
                onClick={handleNextMobileQ}
              >
                Soal berikutnya →
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}