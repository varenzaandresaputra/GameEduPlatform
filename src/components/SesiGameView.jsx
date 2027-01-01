import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../services/api";
import "./SesiGameView.css";

const SESSION_STORAGE_KEY = "gameedu_sesi_game_v1";

const INITIAL_SESSIONS = [
  {
    id: "sesi-1",
    title: "Pemanasan Bab 3",
    subtitle: "Bab 3 · Barisan dan deret · mode Latihan",
    chapter: "Bab 3 · Barisan dan deret",
    questionCount: 10,
    template: "Speed Clash",
    gameMode: "Latihan · semua siswa main sampai akhir",
    grade: "XI IPA 2",
    schedule: "Hari ini, 07.30",
    status: "Berlangsung",
  },
  {
    id: "sesi-2",
    title: "Turnamen fungsi",
    subtitle: "Bab 2 · Fungsi · mode Arena (tim)",
    chapter: "Bab 2 · Fungsi",
    questionCount: 12,
    template: "Territory Grid",
    gameMode: "Arena · eliminasi + revival",
    grade: "X IPA 1",
    schedule: "Kamis, 3 Des · 09.00",
    status: "Terjadwal",
  },
  {
    id: "sesi-3",
    title: "Latihan Matriks & Transformasi",
    subtitle: "Bab 4 · Matriks dan Transformasi · mode Latihan",
    chapter: "Bab 4 · Matriks dan Transformasi",
    questionCount: 10,
    template: "Speed Clash",
    gameMode: "Latihan · semua siswa main sampai akhir",
    grade: "XII MIPA 1",
    schedule: "Jumat, 4 Des · 08.00",
    status: "Terjadwal",
  },
  {
    id: "sesi-4",
    title: "Ulangan Harian Sistem Gerak",
    subtitle: "Sistem gerak manusia · mode Latihan",
    chapter: "Sistem gerak manusia",
    questionCount: 18,
    template: "Territory Grid",
    gameMode: "Latihan · semua siswa main sampai akhir",
    grade: "XI MIPA 1",
    schedule: "Senin lalu",
    status: "Selesai",
  },
  {
    id: "sesi-5",
    title: "Draf Evaluasi Pergerakan Nasional",
    subtitle: "Pergerakan nasional · mode Arena (tim)",
    chapter: "Pergerakan nasional",
    questionCount: 15,
    template: "Coin Wager",
    gameMode: "Arena · eliminasi + revival",
    grade: "XI IPS 1",
    schedule: "Belum dijadwalkan",
    status: "Draf",
  },
];

const STATUS_FILTERS = ["Semua", "Berlangsung", "Terjadwal", "Selesai", "Draf"];

const GRADE_OPTIONS = ["XI IPA 2", "XII MIPA 1", "X IPA 1", "XI IPS 1"];

const CHAPTER_OPTIONS = [
  "Bab 3 · Barisan dan deret",
  "Bab 2 · Fungsi",
  "Bab 1 · Eksponen dan logaritma",
  "Sistem gerak manusia",
  "Pergerakan nasional",
];

const GAME_TEMPLATES = [
  {
    name: "Speed Clash",
    badge: "MVP",
    badgeTone: "amber",
    desc: "Tercepat menjawab benar dapat poin terbanyak. Buzzer di HP siswa.",
    meta: "C1–C2 · individu",
  },
  {
    name: "Territory Grid",
    badge: "Bonus",
    badgeTone: "mint",
    desc: "Tim merebut petak papan di smartboard. Petak sulit bernilai lebih tinggi.",
    meta: "C2–C3 · tim",
  },
  {
    name: "Coin Wager",
    badge: "Semester depan",
    badgeTone: "peach",
    desc: "Siswa mempertaruhkan koin sesuai keyakinan sebelum jawaban dibuka.",
    meta: "C4–C5 · metakognisi",
  },
];

const GAME_MODES = [
  "Latihan · semua siswa main sampai akhir",
  "Arena · eliminasi + revival",
];

function getTemplateTone(templateName) {
  if (templateName === "Territory Grid") return "mint";
  if (templateName === "Coin Wager") return "peach";
  return "amber";
}

function shortModeLabel(modeStr) {
  return modeStr.startsWith("Arena") ? "mode Arena" : "mode Latihan";
}

function fromApiSession(session) {
  const statusLabels = {
    draf: "Draf",
    terjadwal: "Terjadwal",
    berlangsung: "Berlangsung",
    selesai: "Selesai",
  };
  const isTerritory = session.template === "rebut_sawah" || session.template === "Territory Grid";
  return {
    id: session.id,
    kuisId: session.kuis_id,
    kelasId: session.kelas_id,
    kodeRoom: session.kode_room,
    title: session.nama,
    subtitle: `${session.judul_kuis || "Kuis"} · ${isTerritory ? "Territory Grid" : "Speed Clash"} · ${session.jumlah_peserta || 0} peserta`,
    chapter: session.judul_kuis || "",
    questionCount: 0,
    template: isTerritory ? "Territory Grid" : "Speed Clash",
    gameMode: session.mode === "arena" ? "Arena · eliminasi + revival" : "Latihan · semua siswa main sampai akhir",
    grade: session.nama_kelas,
    schedule: session.jadwal ? new Date(session.jadwal).toLocaleString("id-ID") : "Belum dijadwalkan",
    status: statusLabels[session.status] || session.status,
    attemptCount: Number(session.jumlah_percobaan) || 0,
    isApi: true,
  };
}

export default function SesiGameView({
  defaultGrade = "XII MIPA 1",
  initialBuilderRequest = null,
  onOpenSmartboard,
  onBackToBankSoal,
  apiMode = false,
  apiClasses = [],
  apiQuizzes = [],
  onSaveSession,
}) {
  const [sessions, setSessions] = useState(() => {
    if (apiMode) return [];
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!saved) return INITIAL_SESSIONS;
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SESSIONS;
    } catch {
      return INITIAL_SESSIONS;
    }
  });

  const [statusFilter, setStatusFilter] = useState("Semua");
  const [isBuilderOpen, setIsBuilderOpen] = useState(() => Boolean(initialBuilderRequest?.template));
  const [editingId, setEditingId] = useState(null);
  const [activeSmartboardId, setActiveSmartboardId] = useState(null);
  const [historySession, setHistorySession] = useState(null);
  const [attemptHistory, setAttemptHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // State builder "Buat sesi game" ala DOLAN
  const [grade, setGrade] = useState(defaultGrade);
  const [chapter, setChapter] = useState(
    apiMode && apiQuizzes[0]
      ? [apiQuizzes[0].bab, apiQuizzes[0].judul].filter(Boolean).join(" ")
      : "Bab 3 · Barisan dan deret",
  );
  const [questionCount, setQuestionCount] = useState(10);
  const [template, setTemplate] = useState(() => initialBuilderRequest?.template || "Speed Clash");
  const [gameMode, setGameMode] = useState("Latihan · semua siswa main sampai akhir");
  const [sessionTitle, setSessionTitle] = useState("");
  const [schedule, setSchedule] = useState("Hari ini, 13.30");
  const [status, setStatus] = useState("Berlangsung");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (!apiMode) return undefined;
    let active = true;
    apiRequest("/sesi")
      .then((rows) => {
        if (active) setSessions(rows.map(fromApiSession));
      })
      .catch((error) => {
        if (active) setSaveError(error.message);
      });
    return () => {
      active = false;
    };
  }, [apiMode]);

  useEffect(() => {
    if (apiMode) return undefined;
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // Abaikan jika penyimpanan dibatasi
    }
  }, [sessions, apiMode]);

  const counts = useMemo(
    () => ({
      Semua: sessions.length,
      Berlangsung: sessions.filter((s) => s.status === "Berlangsung").length,
      Terjadwal: sessions.filter((s) => s.status === "Terjadwal").length,
      Selesai: sessions.filter((s) => s.status === "Selesai").length,
      Draf: sessions.filter((s) => s.status === "Draf").length,
    }),
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    if (statusFilter === "Semua") return sessions;
    return sessions.filter((s) => s.status === statusFilter);
  }, [sessions, statusFilter]);

  const openBuilderCreate = () => {
    setEditingId(null);
    setGrade(defaultGrade);
    setChapter(
      apiMode && apiQuizzes[0]
        ? [apiQuizzes[0].bab, apiQuizzes[0].judul].filter(Boolean).join(" ")
        : "Bab 3 · Barisan dan deret",
    );
    setQuestionCount(10);
    setTemplate("Speed Clash");
    setGameMode("Latihan · semua siswa main sampai akhir");
    setSessionTitle("");
    setSchedule("Hari ini, 13.30");
    setStatus("Berlangsung");
    setIsBuilderOpen(true);
  };

  const openBuilderEdit = (item) => {
    setEditingId(item.id);
    setGrade(item.grade || defaultGrade);
    setChapter(item.chapter || "Bab 3 · Barisan dan deret");
    setQuestionCount(item.questionCount || 10);
    setTemplate(item.template || "Speed Clash");
    setGameMode(item.gameMode || "Latihan · semua siswa main sampai akhir");
    setSessionTitle(item.title || "");
    setSchedule(item.schedule || "Hari ini, 13.30");
    setStatus(item.status || "Terjadwal");
    setIsBuilderOpen(true);
  };

  const buildSessionPayload = (nextStatus) => {
    const cleanCount = Math.max(1, Number(questionCount) || 10);
    const cleanTitle =
      sessionTitle.trim() || `${template} · ${chapter}`;
    const cleanSubtitle = `${chapter} · ${shortModeLabel(gameMode)} · ${cleanCount} soal`;

    return {
      id: editingId || `sesi-${Date.now()}`,
      title: cleanTitle,
      subtitle: cleanSubtitle,
      chapter,
      questionCount: cleanCount,
      template,
      gameMode,
      grade: grade.trim() || defaultGrade,
      schedule: schedule.trim() || "Hari ini, sekarang",
      status: nextStatus || status,
    };
  };

  const handleLaunchSmartboardFromBuilder = async () => {
    setSaveError("");
    const payload = buildSessionPayload("Berlangsung");
    try {
      const saved = apiMode && typeof onSaveSession === "function"
        ? await onSaveSession(payload)
        : payload;
      const session = apiMode ? fromApiSession(saved) : saved;
      setSessions((prev) => [session, ...prev.filter((item) => item.id !== session.id)]);
      setActiveSmartboardId(session.id);
      setIsBuilderOpen(false);
      if (typeof onOpenSmartboard === "function") {
        onOpenSmartboard(session);
      }
    } catch (error) {
      setSaveError(error.message || "Sesi gagal disimpan.");
    }
  };

  const handleDuplicate = (item) => {
    const copyItem = {
      ...item,
      id: `sesi-${Date.now()}`,
      title: `${item.title} (Salinan)`,
      status: "Draf",
    };
    setSessions((prev) => [copyItem, ...prev]);
  };

  const handleDelete = async (id) => {
    if (apiMode && typeof id === "number") {
      try {
        await apiRequest(`/sesi/${id}`, { method: "DELETE" });
      } catch (error) {
        setSaveError(error.message);
        return;
      }
    }
    setSessions((prev) => prev.filter((item) => item.id !== id));
    if (activeSmartboardId === id) setActiveSmartboardId(null);
  };

  const handlePrimarySessionAction = async (item) => {
    if (item.status === "Terjadwal") {
      if (apiMode && typeof item.id === "number") {
        try {
          await apiRequest(`/sesi/${item.id}`, {
            method: "PUT",
            body: { status: "terjadwal" },
          });
        } catch (error) {
          setSaveError(error.message);
          return;
        }
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, status: "Berlangsung" } : s))
      );
    }
    setActiveSmartboardId(item.id);
    if (typeof onOpenSmartboard === "function") {
      onOpenSmartboard(item);
    }
  };

  const handleShowHistory = async (item) => {
    if (historySession?.id === item.id) {
      setHistorySession(null);
      setAttemptHistory([]);
      setHistoryError("");
      return;
    }
    setHistorySession(item);
    setAttemptHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const attempts = await apiRequest(`/sesi/${item.id}/percobaan`);
      setAttemptHistory(attempts);
    } catch (error) {
      setHistoryError(error.message || "Riwayat percobaan tidak dapat dimuat.");
    } finally {
      setHistoryLoading(false);
    }
  };

  if (isBuilderOpen) {
    const cleanCount = Math.max(1, Number(questionCount) || 10);
    return (
      <section className="dolan-sesi-wrap" aria-labelledby="buat-sesi-heading">
        {saveError && <div className="alert error" role="alert">{saveError}</div>}
        <div className="dolan-builder-top">
          <button
            type="button"
            className="dolan-back-link"
            onClick={() => {
              setIsBuilderOpen(false);
              if (typeof onBackToBankSoal === "function") {
                onBackToBankSoal();
              }
            }}
          >
            ← Kembali ke bank soal
          </button>

          <button
            type="button"
            className="dolan-btn-mini"
            onClick={() => setIsBuilderOpen(false)}
          >
            Kembali ke daftar sesi
          </button>
        </div>

        <h2 id="buat-sesi-heading" className="dolan-sesi-title dolan-builder-title">
          {editingId ? "Edit sesi game" : "Buat sesi game"}
        </h2>

        <div className="dolan-builder-card">
          <div className="dolan-step-label">1 · Pilih materi</div>
          <div className="dolan-step-grid-3">
            <label className="dolan-builder-field">
              <span>Kelas</span>
              <select value={grade} onChange={(e) => setGrade(e.target.value)}>
                {[...new Set([
                  ...(apiMode ? apiClasses.map((item) => item.nama) : GRADE_OPTIONS),
                  grade,
                ])].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="dolan-builder-field">
              <span>Bab</span>
              <select
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
              >
                {[...new Set([
                  ...(apiMode
                    ? apiQuizzes.map((item) => [item.bab, item.judul].filter(Boolean).join(" "))
                    : CHAPTER_OPTIONS),
                  chapter,
                ])].map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </label>

            <label className="dolan-builder-field">
              <span>Jumlah soal</span>
              <input
                type="number"
                min={1}
                max={100}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="dolan-builder-card">
          <div className="dolan-step-label">2 · Pilih template game</div>
          <div className="dolan-tpl-grid">
            {GAME_TEMPLATES
              .filter((tpl) => !apiMode || tpl.name !== "Coin Wager")
              .map((tpl) => {
              const selected = template === tpl.name;
              return (
                <button
                  key={tpl.name}
                  type="button"
                  className={
                    selected ? "dolan-tpl-card is-selected" : "dolan-tpl-card"
                  }
                  onClick={() => setTemplate(tpl.name)}
                >
                  <div className="dolan-tpl-card-head">
                    <strong>{tpl.name}</strong>
                    <span className={`dolan-tpl-tag tone-${tpl.badgeTone}`}>
                      {tpl.badge}
                    </span>
                  </div>
                  <p className="dolan-tpl-desc">{tpl.desc}</p>
                  <span className="dolan-tpl-meta">{tpl.meta}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="dolan-builder-card">
          <div className="dolan-step-label">3 · Mode permainan</div>
          <div className="dolan-mode-pills">
            {GAME_MODES.map((m) => {
              const active = gameMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  className={
                    active ? "dolan-mode-pill is-active" : "dolan-mode-pill"
                  }
                  onClick={() => setGameMode(m)}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        <div className="dolan-launch-bar">
          <div className="dolan-launch-summary">
            Siap: <strong>{template}</strong> · <strong>{shortModeLabel(gameMode)}</strong>{" "}
            · <strong>{cleanCount} soal {chapter}</strong>
          </div>

          <button
            type="button"
            className="dolan-btn-smartboard-cta"
            disabled={apiMode && (!apiQuizzes.length || !apiClasses.length)}
            onClick={handleLaunchSmartboardFromBuilder}
          >
            Tampilkan di smartboard
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="dolan-sesi-wrap" aria-labelledby="sesi-game-heading">
      {saveError && <div className="alert error" role="alert">{saveError}</div>}
      <div className="dolan-sesi-header">
        <div>
          <h2 id="sesi-game-heading" className="dolan-sesi-title">
            Sesi game
          </h2>
          <p className="dolan-sesi-subtitle">
            Sesi = kuis + template game + kelas + jadwal. Buka sesi di smartboard saat pelajaran dimulai.
          </p>
        </div>

        <button
          type="button"
          className="dolan-sesi-btn-primary"
          onClick={openBuilderCreate}
        >
          + Buat sesi
        </button>
      </div>

      <div className="dolan-kpi-grid">
        <div
          className="dolan-kpi-card"
          onClick={() => setStatusFilter("Berlangsung")}
        >
          <span className="dolan-kpi-num is-mint">{counts.Berlangsung}</span>
          <div className="dolan-kpi-copy">
            <strong>Berlangsung</strong>
            <small>Sedang dimainkan</small>
          </div>
        </div>

        <div
          className="dolan-kpi-card"
          onClick={() => setStatusFilter("Terjadwal")}
        >
          <span className="dolan-kpi-num is-indigo">{counts.Terjadwal}</span>
          <div className="dolan-kpi-copy">
            <strong>Terjadwal</strong>
            <small>Minggu ini</small>
          </div>
        </div>

        <div
          className="dolan-kpi-card"
          onClick={() => setStatusFilter("Draf")}
        >
          <span className="dolan-kpi-num is-amber">{counts.Draf}</span>
          <div className="dolan-kpi-copy">
            <strong>Draf</strong>
            <small>Belum lengkap</small>
          </div>
        </div>
      </div>

      <div className="dolan-sesi-pills" role="tablist" aria-label="Filter Status Sesi">
        {STATUS_FILTERS.map((st) => {
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={active}
              className={active ? "dolan-sesi-pill is-active" : "dolan-sesi-pill"}
              onClick={() => setStatusFilter(st)}
            >
              {st} ({counts[st] ?? 0})
            </button>
          );
        })}
      </div>

      {activeSmartboardId && (
        <div className="dolan-smartboard-banner" role="status">
          <span>
            Smartboard aktif untuk sesi:{" "}
            <strong>
              {sessions.find((s) => s.id === activeSmartboardId)?.title || "Sesi Game"}
            </strong>
          </span>
          <button
            type="button"
            className="dolan-banner-close"
            onClick={() => setActiveSmartboardId(null)}
          >
            Tutup banner
          </button>
        </div>
      )}

      {historySession && (
        <section className="dolan-attempt-history" aria-live="polite">
          <div className="dolan-attempt-history-header">
            <div>
              <h3>Riwayat percobaan</h3>
              <p>{historySession.title}</p>
            </div>
            <button type="button" className="dolan-btn-mini" onClick={() => setHistorySession(null)}>
              Tutup
            </button>
          </div>
          {historyLoading && <p role="status">Memuat riwayat...</p>}
          {historyError && <div className="alert error" role="alert">{historyError}</div>}
          {!historyLoading && !historyError && attemptHistory.length === 0 && (
            <p>Belum ada percobaan. Percobaan pertama tercatat saat sesi dimulai.</p>
          )}
          {attemptHistory.map((attempt) => (
            <article className="dolan-attempt-card" key={attempt.id}>
              <div className="dolan-attempt-card-header">
                <strong>Percobaan ke-{attempt.nomor}</strong>
                <span>{attempt.status === "selesai" ? "Selesai" : "Berlangsung"}</span>
                <time>{new Date(attempt.mulai_at).toLocaleString("id-ID")}</time>
              </div>
              {attempt.peserta.length > 0 ? (
                <ol>
                  {attempt.peserta.map((participant) => (
                    <li key={participant.siswaId}>
                      <span>{participant.nama} · Tim {participant.tim}</span>
                      <strong>{participant.poin} poin</strong>
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Belum ada siswa yang bergabung pada percobaan ini.</p>
              )}
            </article>
          ))}
        </section>
      )}

      <div className="dolan-table-card">
        <div className="dolan-table-scroll">
          <table className="dolan-sesi-table">
            <thead>
              <tr>
                <th>Sesi</th>
                <th>Template</th>
                <th>Kelas</th>
                <th>Jadwal</th>
                <th>Status</th>
                <th className="col-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="dolan-table-empty">
                    Belum ada sesi pada status <strong>{statusFilter}</strong>.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((item) => {
                  const isLive = item.status === "Berlangsung";
                  const isScheduled = item.status === "Terjadwal";
                  const isFinished = item.status === "Selesai";
                  const tone = getTemplateTone(item.template);

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="dolan-sesi-name">{item.title}</div>
                        <div className="dolan-sesi-sub">{item.subtitle}</div>
                      </td>

                      <td>
                        <span className={`dolan-tpl-badge tone-${tone}`}>
                          {item.template}
                        </span>
                      </td>

                      <td className="dolan-td-nowrap">{item.grade}</td>

                      <td className="dolan-td-nowrap">{item.schedule}</td>

                      <td>
                        <span
                          className={`dolan-state-badge status-${item.status
                            .toLowerCase()
                            .replace(/\s+/g, "-")}`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="col-right">
                        <div className="dolan-row-actions">
                          <button
                            type="button"
                            className={
                              isLive
                                ? "dolan-btn-launch is-live"
                                : "dolan-btn-launch is-queue"
                            }
                            onClick={() => handlePrimarySessionAction(item)}
                          >
                            {isLive
                              ? "Buka di smartboard"
                              : isScheduled
                              ? "Mulai sekarang"
                              : isFinished
                              ? "Mulai percobaan baru"
                              : "Buka di smartboard"}
                          </button>

                          {apiMode && typeof item.id === "number" && (
                            <button
                              type="button"
                              className="dolan-btn-mini"
                              onClick={() => handleShowHistory(item)}
                            >
                              Riwayat ({item.attemptCount || 0})
                            </button>
                          )}

                          <button
                            type="button"
                            className="dolan-btn-mini"
                            onClick={() => openBuilderEdit(item)}
                          >
                            Edit
                          </button>

                          {!apiMode && <button
                            type="button"
                            className="dolan-btn-mini"
                            onClick={() => handleDuplicate(item)}
                          >
                            Duplikat
                          </button>}

                          <button
                            type="button"
                            className="dolan-btn-mini is-danger"
                            onClick={() => handleDelete(item.id)}
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}