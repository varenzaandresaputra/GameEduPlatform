import { useEffect, useState } from "react";
import {
  confirmSmartboardPairing,
  fetchSmartboardSessions,
  isApiConfigured,
} from "../services/api";
import SmartboardView from "./SmartboardView";

const SMARTBOARD_STORAGE_KEY = "gameedu_smartboard_session_v1";

function loadSavedSmartboard() {
  try {
    const raw = sessionStorage.getItem(SMARTBOARD_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function SmartboardStandaloneView({ onBackToRoleSelection }) {
  const apiMode = isApiConfigured();
  const [paired, setPaired] = useState(() => (apiMode ? loadSavedSmartboard() : null));
  const [pairingCode, setPairingCode] = useState("");
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(apiMode && loadSavedSmartboard()?.token));
  const [error, setError] = useState("");

  const refreshSessions = async (token) => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchSmartboardSessions(token);
      setSessions(Array.isArray(rows) ? rows : []);
    } catch (loadError) {
      setError(loadError.message || "Daftar sesi smartboard gagal dimuat.");
      if (loadError.status === 401 || loadError.status === 403) {
        sessionStorage.removeItem(SMARTBOARD_STORAGE_KEY);
        setPaired(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!apiMode || !paired?.token) return undefined;
    let active = true;
    fetchSmartboardSessions(paired.token)
      .then((rows) => {
        if (active) setSessions(Array.isArray(rows) ? rows : []);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message || "Daftar sesi smartboard gagal dimuat.");
        if (loadError.status === 401 || loadError.status === 403) {
          sessionStorage.removeItem(SMARTBOARD_STORAGE_KEY);
          setPaired(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiMode, paired?.token]);

  const handlePairSubmit = async (e) => {
    e.preventDefault();
    const cleanCode = pairingCode.replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("Kode pairing harus 6 angka dari menu Pengaturan guru.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await confirmSmartboardPairing(cleanCode);
      const nextPaired = { token: result.token, smartboard: result.smartboard };
      sessionStorage.setItem(SMARTBOARD_STORAGE_KEY, JSON.stringify(nextPaired));
      setPaired(nextPaired);
      setPairingCode("");
    } catch (pairError) {
      setError(pairError.message || "Kode pairing tidak valid.");
      setLoading(false);
    }
  };

  const handleUnpair = () => {
    sessionStorage.removeItem(SMARTBOARD_STORAGE_KEY);
    setPaired(null);
    setSessions([]);
    setSelectedSession(null);
    setError("");
  };

  if (!apiMode) {
    return (
      <main style={{ minHeight: "100vh", padding: "16px", background: "#f1f5f9" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ marginBottom: "10px" }}>
            <button type="button" className="auth-secondary-btn" style={{ width: "auto", padding: "0 14px" }} onClick={onBackToRoleSelection}>
              ← Ganti jenis akun
            </button>
          </div>
          <SmartboardView apiMode={false} onCloseGame={onBackToRoleSelection} />
        </div>
      </main>
    );
  }

  if (selectedSession && paired?.token) {
    return (
      <main style={{ minHeight: "100vh", padding: "12px", background: "#f1f5f9" }}>
        <div style={{ maxWidth: "1280px", margin: "0 auto" }}>
          <SmartboardView
            key={selectedSession.id}
            activeGameSession={selectedSession}
            realtimeToken={paired.token}
            apiMode
            currentUser={{ name: paired.smartboard?.nama || "Smartboard Kelas", subject: selectedSession.judul_kuis || "GameEdu" }}
            onCloseGame={() => {
              setSelectedSession(null);
              refreshSessions(paired.token);
            }}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="student-game-page">
      <section className="student-game-shell" style={{ width: "min(100%, 760px)" }}>
        <header className="student-game-heading">
          <strong>GameEdu · Smartboard</strong>
          <span>Layar Kelas</span>
          {onBackToRoleSelection && (
            <button type="button" className="student-game-link" onClick={onBackToRoleSelection}>
              Ganti jenis akun
            </button>
          )}
        </header>

        {error && <div className="student-game-error" role="alert">{error}</div>}

        {!paired ? (
          <form
            className="student-game-card"
            style={{
              background: "#ffffff",
              border: "1px solid #dbe3ee",
              borderRadius: "18px",
              padding: "24px",
              boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)",
            }}
            onSubmit={handlePairSubmit}
          >
            <h1>Pasangkan Smartboard</h1>
            <p>
              Di laptop/HP guru, buka menu <strong>Pengaturan → Smartboard terhubung → Hubungkan smartboard</strong>, lalu masukkan 6 digit kode pairing di sini.
            </p>
            <label>
              Kode Pairing Smartboard (6 angka)
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                pattern="[0-9]{6}"
                required
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value.replace(/\D/g, ""))}
                placeholder="Contoh: 482913"
              />
            </label>
            <button type="submit" disabled={loading}>
              {loading ? "Menghubungkan..." : "Hubungkan Smartboard"}
            </button>
          </form>
        ) : (
          <section
            className="student-game-card"
            style={{
              background: "#ffffff",
              border: "1px solid #dbe3ee",
              borderRadius: "18px",
              padding: "24px",
              boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "14px" }}>
              <div>
                <h1 style={{ margin: 0 }}>{paired.smartboard?.nama || "Smartboard Terhubung"}</h1>
                <p style={{ margin: "4px 0 0", color: "#64748b" }}>
                  Pilih sesi game yang dibuat guru untuk ditampilkan di layar ini.
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="dolan-btn-mini"
                  disabled={loading}
                  onClick={() => refreshSessions(paired.token)}
                >
                  {loading ? "Memuat..." : "Segarkan sesi"}
                </button>
                <button type="button" className="dolan-btn-mini is-danger" onClick={handleUnpair}>
                  Putuskan
                </button>
              </div>
            </div>

            {sessions.length === 0 ? (
              <p style={{ color: "#64748b", margin: "12px 0 0" }}>
                Belum ada sesi game dari guru. Buat sesi terlebih dahulu dari dashboard guru lalu klik <strong>Segarkan sesi</strong>.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "10px" }}>
                {sessions.map((item) => {
                  const isTerritory = item.template === "rebut_sawah";
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                        padding: "14px",
                        border: "1px solid #e2e8f0",
                        borderRadius: "12px",
                        background: "#f8fafc",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                        <strong style={{ display: "block", fontSize: "15px", color: "#0f172a" }}>
                          {item.nama}
                        </strong>
                        <small style={{ color: "#475569" }}>
                          {item.judul_kuis} · {item.nama_kelas} · {isTerritory ? "Territory Grid" : "Speed Clash"} · Room {item.kode_room}
                        </small>
                      </div>
                      <button
                        type="button"
                        style={{
                          width: "auto",
                          padding: "10px 16px",
                          borderRadius: "10px",
                          border: "none",
                          background: "#2563eb",
                          color: "#ffffff",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                        onClick={() =>
                          setSelectedSession({
                            id: item.id,
                            kuisId: item.kuis_id,
                            kelasId: item.kelas_id,
                            kodeRoom: item.kode_room,
                            title: item.nama,
                            chapter: item.judul_kuis,
                            template: isTerritory ? "Territory Grid" : "Speed Clash",
                            grade: item.nama_kelas,
                          })
                        }
                      >
                        Tampilkan di Layar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
