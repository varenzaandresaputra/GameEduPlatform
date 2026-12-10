import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../services/api";
import "./LaporanView.css";

const REPORT_DATASETS = {
  "XI IPA 2": {
    "November 2026": {
      sessionsPlayed: 12,
      sessionsNote: "4 sesi per minggu",
      avgScore: 71,
      scoreDelta: "+6 dari Oktober",
      participation: "94%",
      participationNote: "30 dari 32 siswa aktif",
      hotsAccuracy: "44%",
      hotsWarning: "Di bawah target 60%",
      bloomColumns: [
        { level: "C1", pct: 88, tone: "blue" },
        { level: "C2", pct: 79, tone: "blue" },
        { level: "C3", pct: 64, tone: "blue" },
        { level: "C4", pct: 48, tone: "orange" },
        { level: "C5", pct: 35, tone: "orange" },
      ],
      suggestion:
        "Saran: tambah 2–3 soal C4 per sesi, dan pakai Rebut Sawah supaya soal analisis dikerjakan berdiskusi.",
      needsAttention: [
        {
          id: "att-1",
          initials: "BP",
          name: "Bagas Pratama",
          reason: "Akurasi C3 rendah, sering menjawab di 2 detik pertama",
          scoreText: "48",
        },
        {
          id: "att-2",
          initials: "IP",
          name: "Intan Permata",
          reason: "Tidak ikut 3 sesi terakhir",
          scoreText: "—",
        },
        {
          id: "att-3",
          initials: "FR",
          name: "Fajar Ramadhan",
          reason: "Skor turun 15 poin dalam 2 minggu",
          scoreText: "55",
        },
      ],
      hardestQuestions: [
        {
          id: "hq-1",
          question:
            "Tabungan naik Rp5.000 per minggu dari Rp20.000. Kapan mencapai Rp100.000?",
          bloom: "C4",
          correctPct: "31%",
          topDistractor: "Jawaban 20 minggu (lupa nilai awal)",
        },
        {
          id: "hq-2",
          question:
            "Model mana yang cocok untuk pertumbuhan bakteri: aritmetika atau geometri?",
          bloom: "C5",
          correctPct: "35%",
          topDistractor: "Aritmetika",
        },
        {
          id: "hq-3",
          question: "Jumlah 10 suku pertama deret 2 + 4 + 6 + ... adalah?",
          bloom: "C3",
          correctPct: "52%",
          topDistractor: "100 (lupa suku pertama)",
        },
      ],
    },
    "Oktober 2026": {
      sessionsPlayed: 10,
      sessionsNote: "2,5 sesi per minggu",
      avgScore: 65,
      scoreDelta: "Baseline awal",
      participation: "91%",
      participationNote: "29 dari 32 siswa aktif",
      hotsAccuracy: "41%",
      hotsWarning: "Di bawah target 60%",
      bloomColumns: [
        { level: "C1", pct: 82, tone: "blue" },
        { level: "C2", pct: 72, tone: "blue" },
        { level: "C3", pct: 59, tone: "blue" },
        { level: "C4", pct: 41, tone: "orange" },
        { level: "C5", pct: 29, tone: "orange" },
      ],
      suggestion:
        "Saran: perkuat pemahaman konsep dasar sebelum masuk ke sesi kompetitif.",
      needsAttention: [
        {
          id: "att-okt-1",
          initials: "BP",
          name: "Bagas Pratama",
          reason: "Akurasi C2–C3 masih di bawah rata-rata kelas",
          scoreText: "44",
        },
        {
          id: "att-okt-2",
          initials: "FR",
          name: "Fajar Ramadhan",
          reason: "Perlu latihan konsistensi ketelitian hitung",
          scoreText: "60",
        },
      ],
      hardestQuestions: [
        {
          id: "hq-okt-1",
          question: "Suku ke-n barisan aritmetika dengan a = 15 dan b = -3 adalah?",
          bloom: "C3",
          correctPct: "45%",
          topDistractor: "18 - 3n (salah tanda beda)",
        },
        {
          id: "hq-okt-2",
          question: "Manakah pernyataan yang paling tepat tentang deret tak hingga konvergen?",
          bloom: "C4",
          correctPct: "36%",
          topDistractor: "Rasio lebih besar dari 1",
        },
      ],
    },
    "Desember 2026": {
      sessionsPlayed: 4,
      sessionsNote: "Minggu berjalan",
      avgScore: 76,
      scoreDelta: "+5 dari November",
      participation: "97%",
      participationNote: "31 dari 32 siswa aktif",
      hotsAccuracy: "52%",
      hotsWarning: "Mendekati target 60%",
      bloomColumns: [
        { level: "C1", pct: 91, tone: "blue" },
        { level: "C2", pct: 82, tone: "blue" },
        { level: "C3", pct: 70, tone: "blue" },
        { level: "C4", pct: 52, tone: "orange" },
        { level: "C5", pct: 41, tone: "orange" },
      ],
      suggestion:
        "Saran: pertahankan ritme diskusi kelompok pada soal C4–C5.",
      needsAttention: [
        {
          id: "att-des-1",
          initials: "BP",
          name: "Bagas Pratama",
          reason: "Mulai membaik, masih perlu jeda sebelum menjawab",
          scoreText: "54",
        },
      ],
      hardestQuestions: [
        {
          id: "hq-des-1",
          question:
            "Tabungan naik Rp5.000 per minggu dari Rp20.000. Kapan mencapai Rp100.000?",
          bloom: "C4",
          correctPct: "42%",
          topDistractor: "Jawaban 20 minggu (lupa nilai awal)",
        },
      ],
    },
  },
};

const CLASS_LIST = ["XI IPA 2", "XII MIPA 1", "X IPA 1"];
const QUIZ_LIST = [
  "Semua kuis",
  "Bab 3 · Barisan dan deret",
  "Bab 2 · Fungsi",
  "Bab 1 · Eksponen dan logaritma",
  "Sistem gerak manusia",
];
const PERIOD_LIST = ["November 2026", "Desember 2026", "Oktober 2026"];

export default function LaporanView({
  defaultClass = "XII MIPA 1",
  apiMode = false,
  apiClasses = [],
}) {
  const [selectedClass, setSelectedClass] = useState(defaultClass);
  const [selectedQuiz, setSelectedQuiz] = useState("Semua kuis");
  const [selectedPeriod, setSelectedPeriod] = useState(apiMode ? "Semua waktu" : "November 2026");
  const [exportNotice, setExportNotice] = useState("");
  const [inspectedQuestion, setInspectedQuestion] = useState(null);
  const [apiReport, setApiReport] = useState(null);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    if (!apiMode) return undefined;
    const kelas = apiClasses.find((item) => item.nama === selectedClass) || apiClasses[0];
    if (!kelas) return undefined;
    let active = true;
    apiRequest(`/laporan/kelas/${kelas.id}`)
      .then((report) => {
        if (active) {
          setApiReport(report);
          setApiError("");
        }
      })
      .catch((error) => {
        if (active) setApiError(error.message);
      });
    return () => {
      active = false;
    };
  }, [apiMode, apiClasses, selectedClass]);

  const reportData = useMemo(() => {
    if (apiMode) {
      if (!apiReport) {
        return {
          sessionsPlayed: 0,
          sessionsNote: "Memuat laporan dari server",
          avgScore: 0,
          scoreDelta: "Data kumulatif",
          participation: "0%",
          participationNote: "Belum ada aktivitas tercatat",
          hotsAccuracy: "0%",
          hotsWarning: "Belum ada jawaban HOTS",
          bloomColumns: [],
          suggestion: "Laporan akan terisi setelah siswa menjawab soal.",
          needsAttention: [],
          hardestQuestions: [],
        };
      }
      const { ringkasan, perBloom, siswa, hardestQuestions } = apiReport;
      const participation = ringkasan.jumlah_siswa
        ? Math.round((ringkasan.siswa_aktif / ringkasan.jumlah_siswa) * 100)
        : 0;
      const weakestBloom = [...perBloom].sort((a, b) => a.persen_benar - b.persen_benar)[0];
      return {
        sessionsPlayed: ringkasan.sesi_selesai,
        sessionsNote: "Sesi permainan selesai",
        avgScore: ringkasan.rata_rata_skor,
        scoreDelta: "Skor tersimpan di GameEdu",
        participation: `${participation}%`,
        participationNote: `${ringkasan.siswa_aktif} dari ${ringkasan.jumlah_siswa} siswa aktif`,
        hotsAccuracy: `${ringkasan.akurasi_hots}%`,
        hotsWarning: ringkasan.akurasi_hots >= 60 ? "Target 60% tercapai" : "Di bawah target 60%",
        bloomColumns: perBloom.map((item) => ({
          level: item.bloom,
          pct: item.persen_benar,
          tone: item.persen_benar >= 60 ? "blue" : "orange",
        })),
        suggestion: weakestBloom
          ? `Perkuat latihan pada level ${weakestBloom.bloom}; akurasi saat ini ${weakestBloom.persen_benar}%.`
          : "Belum ada jawaban untuk dihitung.",
        needsAttention: siswa
          .filter((student) => student.jumlah_jawaban && student.akurasi < 60)
          .slice(0, 5)
          .map((student) => ({
            id: student.id,
            initials: student.nama.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
            name: student.nama,
            reason: `Akurasi jawaban ${student.akurasi}%`,
            scoreText: `${student.akurasi}%`,
          })),
        hardestQuestions: hardestQuestions.map((question) => ({
          id: question.soal_id,
          question: question.teks,
          bloom: question.bloom,
          correctPct: `${question.persen_benar}%`,
          topDistractor: question.pengecoh || "—",
        })),
      };
    }
    const classMap = REPORT_DATASETS[selectedClass] || REPORT_DATASETS["XI IPA 2"];
    const base = classMap[selectedPeriod] || classMap["November 2026"];

    if (selectedQuiz === "Semua kuis") return base;

    const delta = selectedQuiz.length % 2 === 0 ? 3 : -3;
    return {
      ...base,
      sessionsPlayed: Math.max(1, Math.round(base.sessionsPlayed / 3)),
      sessionsNote: `Fokus: ${selectedQuiz}`,
      avgScore: Math.max(40, Math.min(98, base.avgScore + delta)),
      bloomColumns: base.bloomColumns.map((col, idx) => ({
        ...col,
        pct: Math.max(20, Math.min(96, col.pct + (idx >= 3 ? delta : 1))),
      })),
    };
  }, [selectedClass, selectedQuiz, selectedPeriod, apiMode, apiReport]);

  const handleExportExcel = () => {
    const rows = [
      [
        "Kelas",
        "Kuis",
        "Periode",
        "Sesi Dimainkan",
        "Rata-rata Skor",
        "Partisipasi",
        "Akurasi HOTS",
      ],
      [
        selectedClass,
        selectedQuiz,
        selectedPeriod,
        reportData.sessionsPlayed,
        reportData.avgScore,
        reportData.participation,
        reportData.hotsAccuracy,
      ],
      [],
      ["Soal", "Bloom", "Benar", "Pengecoh Terbanyak"],
      ...reportData.hardestQuestions.map((hq) => [
        hq.question,
        hq.bloom,
        hq.correctPct,
        hq.topDistractor,
      ]),
    ];

    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-${selectedClass.replace(/\s+/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportNotice("Laporan Excel (CSV) berhasil diunduh.");
  };

  const handleExportPdf = () => {
    setExportNotice("Membuka jendela cetak / simpan PDF...");
    window.print();
  };

  return (
    <section className="dolan-lap-wrap" aria-labelledby="laporan-heading">
      <div className="dolan-lap-header">
        <div>
          <h2 id="laporan-heading" className="dolan-lap-title">
            Laporan
          </h2>
          <p className="dolan-lap-subtitle">
            Capaian kelas per level Bloom, dari semua sesi yang sudah selesai.
          </p>
        </div>

        <div className="dolan-lap-actions">
          <button
            type="button"
            className="dolan-lap-btn-outline"
            onClick={handleExportExcel}
          >
            Ekspor Excel
          </button>
          <button
            type="button"
            className="dolan-lap-btn-primary"
            onClick={handleExportPdf}
          >
            Ekspor PDF
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="dolan-lap-notice" role="status">
          <span>{exportNotice}</span>
          <button type="button" onClick={() => setExportNotice("")}>
            Tutup
          </button>
        </div>
      )}
      {apiError && <div className="alert error" role="alert">{apiError}</div>}

      <div className="dolan-lap-filter-card">
        <label className="dolan-lap-field">
          <span>Kelas</span>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
          >
            {(apiMode ? apiClasses.map((item) => item.nama) : CLASS_LIST).map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </label>

        <label className="dolan-lap-field">
          <span>Kuis</span>
          <select
            value={selectedQuiz}
            onChange={(e) => setSelectedQuiz(e.target.value)}
          >
            {(apiMode ? ["Semua kuis"] : QUIZ_LIST).map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </label>

        <label className="dolan-lap-field">
          <span>Periode</span>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
          >
            {(apiMode ? ["Semua waktu"] : PERIOD_LIST).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="dolan-lap-kpi-grid">
        <div className="dolan-lap-kpi-card">
          <div className="dolan-lap-kpi-label">Sesi dimainkan</div>
          <div className="dolan-lap-kpi-value">{reportData.sessionsPlayed}</div>
          <div className="dolan-lap-kpi-sub is-muted">{reportData.sessionsNote}</div>
        </div>

        <div className="dolan-lap-kpi-card">
          <div className="dolan-lap-kpi-label">Rata-rata skor</div>
          <div className="dolan-lap-kpi-value">{reportData.avgScore}</div>
          <div className="dolan-lap-kpi-sub is-positive">{reportData.scoreDelta}</div>
        </div>

        <div className="dolan-lap-kpi-card">
          <div className="dolan-lap-kpi-label">Partisipasi</div>
          <div className="dolan-lap-kpi-value">{reportData.participation}</div>
          <div className="dolan-lap-kpi-sub is-muted">
            {reportData.participationNote}
          </div>
        </div>

        <div className="dolan-lap-kpi-card">
          <div className="dolan-lap-kpi-label">Akurasi soal HOTS</div>
          <div className="dolan-lap-kpi-value">{reportData.hotsAccuracy}</div>
          <div className="dolan-lap-kpi-sub is-warning">{reportData.hotsWarning}</div>
        </div>
      </div>

      <div className="dolan-lap-bottom-grid">
        <div className="dolan-lap-panel">
          <div className="dolan-lap-panel-head">
            <h3>Akurasi turun tajam mulai level C4</h3>
            <p>
              Persentase jawaban benar per level Bloom, {selectedClass}, {selectedPeriod}
            </p>
          </div>

          <div className="dolan-col-chart">
            {reportData.bloomColumns.map((col) => (
              <div key={col.level} className="dolan-col-item">
                <span className="dolan-col-pct">{col.pct}%</span>
                <div className="dolan-col-track">
                  <div
                    className={`dolan-col-bar tone-${col.tone}`}
                    style={{ height: `${col.pct}%` }}
                  />
                </div>
                <span className="dolan-col-axis">{col.level}</span>
              </div>
            ))}
          </div>

          <div className="dolan-suggestion-box">{reportData.suggestion}</div>
        </div>

        <div className="dolan-lap-panel">
          <div className="dolan-lap-panel-head">
            <h3>Siswa perlu perhatian</h3>
          </div>

          <div className="dolan-att-rows">
            {reportData.needsAttention.map((stu) => (
              <div key={stu.id} className="dolan-att-item">
                <span className="dolan-att-avatar">{stu.initials}</span>
                <div className="dolan-att-info">
                  <strong>{stu.name}</strong>
                  <p>{stu.reason}</p>
                </div>
                <span className="dolan-att-score">{stu.scoreText}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="dolan-lap-panel dolan-hard-panel">
        <div className="dolan-lap-panel-head">
          <h3>Soal paling sulit</h3>
        </div>

        <div className="dolan-hard-table-wrap">
          <table className="dolan-hard-table">
            <thead>
              <tr>
                <th>Soal</th>
                <th>Bloom</th>
                <th>Benar</th>
                <th>Pengecoh terbanyak</th>
                <th className="col-right"></th>
              </tr>
            </thead>
            <tbody>
              {reportData.hardestQuestions.map((hq) => (
                <tr key={hq.id}>
                  <td className="dolan-hard-q">{hq.question}</td>
                  <td className="dolan-td-nowrap">{hq.bloom}</td>
                  <td className="dolan-hard-pct">{hq.correctPct}</td>
                  <td>{hq.topDistractor}</td>
                  <td className="col-right dolan-td-nowrap">
                    <button
                      type="button"
                      className="dolan-review-link"
                      onClick={() => setInspectedQuestion(hq)}
                    >
                      Tinjau soal
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {inspectedQuestion && (
        <div
          className="dolan-lap-modal-bg"
          onClick={() => setInspectedQuestion(null)}
        >
          <div className="dolan-lap-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-lap-modal-head">
              <h3>Tinjau Butir Soal ({inspectedQuestion.bloom})</h3>
              <button
                type="button"
                className="dolan-lap-modal-x"
                onClick={() => setInspectedQuestion(null)}
              >
                ×
              </button>
            </div>
            <p className="dolan-modal-question">{inspectedQuestion.question}</p>
            <div className="dolan-modal-stats">
              <span>
                Tingkat benar: <strong>{inspectedQuestion.correctPct}</strong>
              </span>
              <span>
                Pengecoh terbanyak: <strong>{inspectedQuestion.topDistractor}</strong>
              </span>
            </div>
            <div className="dolan-lap-modal-foot">
              <button
                type="button"
                className="dolan-lap-btn-primary"
                onClick={() => setInspectedQuestion(null)}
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