import { useEffect, useMemo, useState } from "react";
import "./BankSoalView.css";

const QUIZ_META_KEY = "gameedu_quiz_meta_v1";

const DEFAULT_QUIZ_CARDS = [
  {
    id: "preset-b3",
    code: "B3",
    accent: "amber",
    title: "Bab 3 · Barisan dan deret",
    subject: "Matematika",
    grade: "Kelas XI",
    status: "Siap",
    baseCount: 24,
  },
  {
    id: "preset-b2",
    code: "B2",
    accent: "indigo",
    title: "Bab 2 · Fungsi",
    subject: "Matematika",
    grade: "Kelas X",
    status: "Siap",
    baseCount: 30,
  },
  {
    id: "preset-b1",
    code: "B1",
    accent: "teal",
    title: "Bab 1 · Eksponen dan logaritma",
    subject: "Matematika",
    grade: "Kelas X",
    status: "Draf",
    baseCount: 12,
  },
  {
    id: "preset-bio",
    code: "BIO",
    accent: "rose",
    title: "Sistem gerak manusia",
    subject: "Biologi",
    grade: "Kelas XI",
    status: "Siap",
    baseCount: 18,
  },
  {
    id: "preset-sej",
    code: "SEJ",
    accent: "gold",
    title: "Pergerakan nasional",
    subject: "Sejarah",
    grade: "Kelas XI",
    status: "Draf",
    baseCount: 15,
  },
];

function makeCodeFromTitle(title = "") {
  const clean = title.trim();
  if (!clean) return "KZS";
  const babMatch = clean.match(/bab\s*(\d+)/i);
  if (babMatch) return `B${babMatch[1]}`;
  const initials = clean
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (initials || "KZS").slice(0, 3);
}

const SUBJECT_CHOICES = [
  "Matematika",
  "Biologi",
  "Fisika",
  "Kimia",
  "Sejarah",
  "Bahasa Indonesia",
  "Bahasa Inggris",
  "Informatika",
];

export default function BankSoalView({
  questions = [],
  onGoTambahSoal,
  onDeleteQuestion,
  onResetDefault,
  apiMode = false,
  apiQuizzes = [],
  defaultSubject = "Matematika",
  onSaveQuiz,
  onDeleteQuiz,
}) {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("Semua");
  const [selectedQuizId, setSelectedQuizId] = useState("");

  const [customQuizzes, setCustomQuizzes] = useState(() => {
    try {
      const saved = localStorage.getItem(QUIZ_META_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [hiddenQuizIds, setHiddenQuizIds] = useState([]);
  const [activeModal, setActiveModal] = useState(null); // null | "quiz-form" | "preview"
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [previewQuizId, setPreviewQuizId] = useState(null);
  const [quizError, setQuizError] = useState("");
  const [isSavingQuiz, setIsSavingQuiz] = useState(false);

  // State form tambah/edit kuis
  const [formTitle, setFormTitle] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formSubject, setFormSubject] = useState(defaultSubject || "Matematika");
  const [formGrade, setFormGrade] = useState("Kelas XI");
  const [formStatus, setFormStatus] = useState("Siap");
  const [formAccent, setFormAccent] = useState("indigo");

  useEffect(() => {
    try {
      localStorage.setItem(QUIZ_META_KEY, JSON.stringify(customQuizzes));
    } catch {
      // Abaikan jika penyimpanan dibatasi
    }
  }, [customQuizzes]);

  // Gabungkan kuis bawaan + kuis dari props `questions` + kuis buatan user
  const quizCards = useMemo(() => {
    if (apiMode) {
      const accents = ["amber", "indigo", "teal", "rose", "gold"];
      return (apiQuizzes || []).map((quiz, index) => {
        const matchedQuestions = (questions || []).filter(
          (q) => Number(q.kuisId) === Number(quiz.id),
        );
        const title = [quiz.bab, quiz.judul].filter(Boolean).join(" · ") || quiz.judul;
        return {
          id: `api-${quiz.id}`,
          apiId: quiz.id,
          rawTitle: quiz.judul,
          rawBab: quiz.bab || "",
          code: makeCodeFromTitle(quiz.bab || quiz.judul),
          accent: accents[index % accents.length],
          title,
          subject: quiz.mapel || defaultSubject || "Umum",
          grade: quiz.kelas_sasaran || "Semua kelas",
          status: quiz.status === "siap" ? "Siap" : "Draf",
          matchedQuestions,
          totalSoal: matchedQuestions.length || Number(quiz.jumlah_soal) || 0,
        };
      });
    }

    const map = new Map();

    DEFAULT_QUIZ_CARDS.forEach((item) => {
      if (!hiddenQuizIds.includes(item.id)) {
        map.set(item.title.toLowerCase(), {
          ...item,
          matchedQuestions: [],
        });
      }
    });

    // Kelompokkan soal nyata dari props `questions` berdasarkan chapter
    (questions || []).forEach((q) => {
      const chapterTitle = (q.chapter || "Bab Umum").trim();
      const key = chapterTitle.toLowerCase();
      if (hiddenQuizIds.includes(`q-${key}`)) return;

      if (!map.has(key)) {
        map.set(key, {
          id: `q-${key}`,
          code: makeCodeFromTitle(chapterTitle),
          accent: "indigo",
          title: chapterTitle,
          subject: q.subject || "Umum",
          grade: q.grade || "Kelas XI",
          status: "Siap",
          baseCount: 0,
          matchedQuestions: [],
        });
      }

      const current = map.get(key);
      map.set(key, {
        ...current,
        subject: q.subject || current.subject,
        matchedQuestions: [...current.matchedQuestions, q],
      });
    });

    // Terapkan kuis custom atau hasil edit user
    customQuizzes.forEach((cq) => {
      const key = cq.title.toLowerCase();
      const existing = map.get(key);
      map.set(key, {
        ...(existing || {
          baseCount: 0,
          matchedQuestions: [],
        }),
        ...cq,
        matchedQuestions: existing ? existing.matchedQuestions : [],
      });
    });

    return Array.from(map.values()).map((card) => {
      const totalSoal =
        card.matchedQuestions.length > 0
          ? card.matchedQuestions.length
          : card.baseCount ?? 0;

      return {
        ...card,
        totalSoal,
      };
    });
  }, [questions, customQuizzes, hiddenQuizIds, apiMode, apiQuizzes, defaultSubject]);

  const subjectTabs = useMemo(() => {
    const base = apiMode ? ["Semua"] : ["Semua", "Matematika", "Biologi", "Sejarah"];
    const extra = quizCards
      .map((c) => c.subject)
      .filter((s) => s && !base.includes(s));
    return [...base, ...new Set(extra)];
  }, [quizCards, apiMode]);

  const filteredCards = useMemo(() => {
    const query = search.trim().toLowerCase();
    return quizCards.filter((card) => {
      const matchSubject =
        selectedSubject === "Semua" || card.subject === selectedSubject;
      const matchSearch =
        !query ||
        card.title.toLowerCase().includes(query) ||
        card.subject.toLowerCase().includes(query) ||
        card.code.toLowerCase().includes(query);
      return matchSubject && matchSearch;
    });
  }, [quizCards, search, selectedSubject]);

  const previewCard = useMemo(
    () => quizCards.find((c) => c.id === previewQuizId) || null,
    [quizCards, previewQuizId]
  );

  const openNewQuiz = () => {
    setEditingQuiz(null);
    setQuizError("");
    setFormTitle("");
    setFormCode("");
    setFormSubject(defaultSubject || "Matematika");
    setFormGrade("Kelas XI");
    setFormStatus("Siap");
    setFormAccent("indigo");
    setActiveModal("quiz-form");
  };

  const openEditQuiz = (card) => {
    setEditingQuiz(card);
    setQuizError("");
    setFormTitle(card.rawTitle || card.title);
    setFormCode(card.rawBab || card.code);
    setFormSubject(card.subject || defaultSubject || "Matematika");
    setFormGrade(card.grade || "Kelas XI");
    setFormStatus(card.status || "Siap");
    setFormAccent(card.accent || "indigo");
    setActiveModal("quiz-form");
  };

  const handleSaveQuizForm = async (e) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) return;

    if (apiMode && typeof onSaveQuiz === "function") {
      setQuizError("");
      setIsSavingQuiz(true);
      try {
        const saved = await onSaveQuiz({
          id: editingQuiz?.apiId,
          judul: cleanTitle,
          mapel: formSubject.trim() || defaultSubject || "Umum",
          bab: formCode.trim() || null,
          kelasSasaran: formGrade.trim() || null,
          status: formStatus === "Siap" ? "siap" : "draf",
        });
        setSelectedQuizId(`api-${saved.id}`);
        setActiveModal(null);
      } catch (error) {
        setQuizError(error.message || "Kuis gagal disimpan.");
      } finally {
        setIsSavingQuiz(false);
      }
      return;
    }

    const payload = {
      id: editingQuiz ? editingQuiz.id : `custom-${Date.now()}`,
      title: cleanTitle,
      code: (formCode.trim() || makeCodeFromTitle(cleanTitle)).toUpperCase().slice(0, 4),
      subject: formSubject.trim() || "Matematika",
      grade: formGrade.trim() || "Kelas XI",
      status: formStatus,
      accent: formAccent,
      baseCount: editingQuiz ? editingQuiz.baseCount ?? 0 : 0,
    };

    setCustomQuizzes((prev) => {
      const idx = prev.findIndex((item) => item.id === payload.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = payload;
        return copy;
      }
      return [payload, ...prev];
    });

    setSelectedQuizId(payload.id);
    setActiveModal(null);
  };

  const handleDeleteQuizCard = async (card) => {
    if (apiMode && typeof onDeleteQuiz === "function" && card.apiId) {
      setQuizError("");
      try {
        await onDeleteQuiz(card.apiId);
      } catch (error) {
        setQuizError(error.message || "Kuis tidak dapat dihapus (pastikan tidak dipakai di sesi aktif).");
        return;
      }
    } else {
      setCustomQuizzes((prev) => prev.filter((item) => item.id !== card.id));
      setHiddenQuizIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    }
    if (selectedQuizId === card.id) setSelectedQuizId("");
    if (previewQuizId === card.id) {
      setPreviewQuizId(null);
      setActiveModal(null);
    }
  };

  const handleResetAll = () => {
    setCustomQuizzes([]);
    setHiddenQuizIds([]);
    setSearch("");
    setSelectedSubject("Semua");
    try {
      localStorage.removeItem(QUIZ_META_KEY);
    } catch {
      // Abaikan jika penyimpanan dibatasi
    }
    if (typeof onResetDefault === "function") {
      onResetDefault();
    }
  };

  return (
    <section className="dolan-wrap" aria-labelledby="bank-soal-heading">
      <div className="dolan-top-bar">
        <div>
          <h2 id="bank-soal-heading" className="dolan-heading">
            Bank soal
          </h2>
          <p className="dolan-desc">
            Kuis adalah kumpulan soal per bab. Satu kuis bisa dipakai di banyak sesi game.
          </p>
        </div>

        <div className="dolan-top-actions">
          {typeof onResetDefault === "function" && (
            <button
              type="button"
              className="dolan-btn-ghost"
              onClick={handleResetAll}
            >
              Reset contoh
            </button>
          )}
          <button
            type="button"
            className="dolan-btn-secondary"
            onClick={onGoTambahSoal}
          >
            + Tambah soal
          </button>
          <button
            type="button"
            className="dolan-btn-primary"
            onClick={openNewQuiz}
          >
            + Kuis baru
          </button>
        </div>
      </div>

      {quizError && <div className="alert error" role="alert">{quizError}</div>}

      <div className="dolan-controls">
        <div className="dolan-search">
          <input
            type="text"
            placeholder="Cari kuis atau bab..."
            aria-label="Cari kuis atau bab"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="dolan-pills" role="tablist" aria-label="Filter Mata Pelajaran">
          {subjectTabs.map((subj) => {
            const isActive = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={isActive ? "dolan-pill is-active" : "dolan-pill"}
                onClick={() => setSelectedSubject(subj)}
              >
                {subj}
              </button>
            );
          })}
        </div>
      </div>

      {filteredCards.length === 0 ? (
        <div className="dolan-empty">
          <p>Belum ada kuis yang cocok dengan pencarian atau filter saat ini.</p>
          <button
            type="button"
            className="dolan-btn-primary"
            onClick={openNewQuiz}
          >
            + Kuis baru
          </button>
        </div>
      ) : (
        <div className="dolan-grid">
          {filteredCards.map((card) => {
            const active = selectedQuizId === card.id;
            return (
              <article
                key={card.id}
                className={active ? "dolan-card is-active" : "dolan-card"}
                onClick={() => setSelectedQuizId(card.id)}
              >
                <div className="dolan-card-header">
                  <span className={`dolan-badge tone-${card.accent || "indigo"}`}>
                    {card.code}
                  </span>
                  <div className="dolan-card-titles">
                    <h3>{card.title}</h3>
                    <p>
                      {card.subject} · {card.grade}
                    </p>
                  </div>
                </div>

                <div className="dolan-card-info">
                  <span className="dolan-count">{card.totalSoal} soal</span>
                  <span
                    className={
                      card.status === "Siap"
                        ? "dolan-status is-ready"
                        : "dolan-status is-draft"
                    }
                  >
                    {card.status}
                  </span>
                </div>

                <div className="dolan-bar" aria-hidden="true">
                  <span className="b-amber" />
                  <span className="b-mint" />
                  <span className="b-sky" />
                </div>

                <div
                  className="dolan-card-footer"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="dolan-btn-view"
                    onClick={() => {
                      setSelectedQuizId(card.id);
                      setPreviewQuizId(card.id);
                      setActiveModal("preview");
                    }}
                  >
                    Lihat soal
                  </button>
                  <button
                    type="button"
                    className="dolan-btn-edit"
                    onClick={() => openEditQuiz(card)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="dolan-btn-trash"
                    aria-label={`Hapus ${card.title}`}
                    onClick={() => handleDeleteQuizCard(card)}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="M19 6l-1 14H6L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                    </svg>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeModal === "quiz-form" && (
        <div className="dolan-modal-bg" onClick={() => setActiveModal(null)}>
          <div className="dolan-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-modal-top">
              <h3>{editingQuiz ? "Edit Kuis" : "Buat Kuis Baru"}</h3>
              <button
                type="button"
                className="dolan-modal-x"
                onClick={() => setActiveModal(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveQuizForm} className="dolan-form">
              <label>
                Judul Bab / Kuis
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bab 4 · Matriks"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                />
              </label>

              <div className="dolan-row-2">
                <label>
                  {apiMode ? "Bab (Opsional)" : "Kode Badge"}
                  <input
                    type="text"
                    maxLength={apiMode ? 60 : 4}
                    placeholder={apiMode ? "Contoh: Bab 1" : "Contoh: B4"}
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                  />
                </label>
                <label>
                  Mata Pelajaran
                  <select
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                  >
                    {[...new Set([
                      ...SUBJECT_CHOICES,
                      ...(defaultSubject ? [defaultSubject] : []),
                      ...(formSubject ? [formSubject] : []),
                    ])].map((subj) => (
                      <option key={subj} value={subj}>{subj}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="dolan-row-3">
                <label>
                  Kelas
                  <input
                    type="text"
                    value={formGrade}
                    onChange={(e) => setFormGrade(e.target.value)}
                  />
                </label>
                <label>
                  Status
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                  >
                    <option value="Siap">Siap</option>
                    <option value="Draf">Draf</option>
                  </select>
                </label>
                <label>
                  Warna Badge
                  <select
                    value={formAccent}
                    onChange={(e) => setFormAccent(e.target.value)}
                  >
                    <option value="amber">Krem</option>
                    <option value="indigo">Biru</option>
                    <option value="teal">Toska</option>
                    <option value="rose">Rose</option>
                    <option value="gold">Kuning</option>
                  </select>
                </label>
              </div>

              <div className="dolan-modal-foot">
                <button
                  type="button"
                  className="dolan-btn-secondary"
                  onClick={() => setActiveModal(null)}
                >
                  Batal
                </button>
                <button type="submit" className="dolan-btn-primary" disabled={isSavingQuiz}>
                  {isSavingQuiz ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === "preview" && previewCard && (
        <div className="dolan-modal-bg" onClick={() => setActiveModal(null)}>
          <div className="dolan-modal is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-modal-top">
              <div>
                <h3>{previewCard.title}</h3>
                <p className="dolan-modal-meta">
                  {previewCard.subject} · {previewCard.grade} · {previewCard.totalSoal} soal
                </p>
              </div>
              <button
                type="button"
                className="dolan-modal-x"
                onClick={() => setActiveModal(null)}
              >
                ×
              </button>
            </div>

            {previewCard.matchedQuestions.length === 0 ? (
              <div className="dolan-empty-modal">
                <p>
                  Kuis ini memiliki <strong>{previewCard.totalSoal} soal</strong> terdaftar.
                  Untuk menambah butir soal baru ke bank soal, klik tombol di bawah.
                </p>
              </div>
            ) : (
              <div className="dolan-q-list">
                {previewCard.matchedQuestions.map((q, i) => (
                  <div key={q.id} className="dolan-q-box">
                    <div className="dolan-q-head">
                      <span>
                        #{i + 1} · {q.bloom} · {q.duration} dtk · Kunci:{" "}
                        <strong>{q.answer}</strong>
                      </span>
                      {typeof onDeleteQuestion === "function" && (
                        <button
                          type="button"
                          className="dolan-q-del"
                          onClick={() => onDeleteQuestion(q.id)}
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                    <p className="dolan-q-text">{q.question}</p>
                    <div className="dolan-q-opts">
                      {Object.entries(q.options || {}).map(([k, v]) => (
                        <span
                          key={k}
                          className={
                            q.answer === k ? "dolan-q-opt is-ans" : "dolan-q-opt"
                          }
                        >
                          <strong>{k}.</strong> {v}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="dolan-modal-foot">
              <button
                type="button"
                className="dolan-btn-secondary"
                onClick={() => {
                  setActiveModal(null);
                  if (typeof onGoTambahSoal === "function") {
                    onGoTambahSoal();
                  }
                }}
              >
                + Tambah soal
              </button>
              <button
                type="button"
                className="dolan-btn-primary"
                onClick={() => setActiveModal(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}