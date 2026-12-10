import { useEffect, useRef, useState } from "react";
import "./PengaturanView.css";

const SETTINGS_STORAGE_KEY = "gameedu_pengaturan_lengkap_v1";

function getInitials(name = "") {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "VA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const INITIAL_SETTINGS = {
  name: "Varenza Andre Saputra",
  email: "guru@sekolah.sch.id",
  subject: "Matematika",
  school: "SMA Negeri 1 Belitang",
  avatarUrl: "",
  smartboards: [
    {
      id: "sb-1",
      title: "Smartboard ruang XI IPA 2",
      statusText: "Aktif sekarang · terhubung 07.31",
      isLive: true,
    },
    {
      id: "sb-2",
      title: "Smartboard laboratorium",
      statusText: "Terakhir dipakai Jumat 28 Nov",
      isLive: false,
    },
  ],
  defaultDuration: "30 detik",
  defaultMode: "Latihan (semua main sampai akhir)",
  showExplanation: true,
  soundEffects: true,
  shuffleOptions: true,
  autoLogout: "30 menit tidak aktif",
  sessionReminder: true,
  weeklySummary: false,
  autoPurgeYearly: true,
};

export default function PengaturanView({ currentUser, onUpdateProfile }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...INITIAL_SETTINGS,
          ...parsed,
          name: parsed.name || currentUser?.name || INITIAL_SETTINGS.name,
          email: parsed.email || currentUser?.email || INITIAL_SETTINGS.email,
          smartboards: Array.isArray(parsed.smartboards)
            ? parsed.smartboards
            : INITIAL_SETTINGS.smartboards,
        };
      }
    } catch {
      // Abaikan jika penyimpanan browser dibatasi
    }

    return {
      ...INITIAL_SETTINGS,
      name: currentUser?.name || INITIAL_SETTINGS.name,
      email: currentUser?.email || INITIAL_SETTINGS.email,
    };
  });

  const [notice, setNotice] = useState("");
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");

  const photoInputRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Abaikan jika penyimpanan browser dibatasi
    }
  }, [settings]);

  const triggerNotice = (msg) => {
    setNotice(msg);
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = String(ev.target?.result || "");
      setSettings((prev) => ({ ...prev, avatarUrl: url }));
      triggerNotice("Foto profil dipilih. Klik Simpan profil untuk menyimpan.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const cleanedName = settings.name.trim() || "Varenza Andre Saputra";
    const cleanedEmail = settings.email.trim() || "guru@sekolah.sch.id";
    const cleanedSchool = settings.school.trim() || "SMA Negeri 1 Belitang";

    setSettings((prev) => ({
      ...prev,
      name: cleanedName,
      email: cleanedEmail,
      school: cleanedSchool,
    }));

    triggerNotice("Profil guru berhasil disimpan.");
    if (typeof onUpdateProfile === "function") {
      onUpdateProfile({
        name: cleanedName,
        email: cleanedEmail,
        subject: settings.subject,
        school: cleanedSchool,
      });
    }
  };

  const handleDisconnectSmartboard = (id) => {
    setSettings((prev) => ({
      ...prev,
      smartboards: prev.smartboards.filter((sb) => sb.id !== id),
    }));
    triggerNotice("Smartboard terputus dari daftar perangkat.");
  };

  const handleConnectSmartboard = (e) => {
    e.preventDefault();
    const cleanTitle = newBoardName.trim();
    if (!cleanTitle) return;

    const added = {
      id: `sb-${Date.now()}`,
      title: cleanTitle,
      statusText: "Aktif sekarang · baru terhubung",
      isLive: true,
    };

    setSettings((prev) => ({
      ...prev,
      smartboards: [added, ...prev.smartboards],
    }));
    setNewBoardName("");
    setShowConnectModal(false);
    triggerNotice(`${cleanTitle} berhasil dihubungkan.`);
  };

  const toggleFlag = (key) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSavePassword = (e) => {
    e.preventDefault();
    if (!newPassword.trim()) return;
    setNewPassword("");
    setShowPasswordModal(false);
    triggerNotice("Kata sandi akun berhasil diperbarui.");
  };

  const handleExportClassData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: {
        name: settings.name,
        email: settings.email,
        subject: settings.subject,
        school: settings.school,
      },
      preferences: {
        defaultDuration: settings.defaultDuration,
        defaultMode: settings.defaultMode,
        autoLogout: settings.autoLogout,
        autoPurgeYearly: settings.autoPurgeYearly,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "gameedu-data-kelas.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    triggerNotice("Data kelas berhasil diekspor ke JSON.");
  };

  const handleResetSettings = () => {
    setSettings(INITIAL_SETTINGS);
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Abaikan jika penyimpanan browser dibatasi
    }
    triggerNotice("Seluruh pengaturan dikembalikan ke nilai bawaan.");
  };

  const initials = getInitials(settings.name);

  return (
    <section className="dolan-set-wrap" aria-labelledby="pengaturan-heading">
      <h2 id="pengaturan-heading" className="dolan-set-title">
        Pengaturan
      </h2>

      {notice && (
        <div className="dolan-set-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")}>
            Tutup
          </button>
        </div>
      )}

      {/* 1. Profil guru */}
      <div className="dolan-set-card">
        <h3 className="dolan-set-section-title">Profil guru</h3>

        <form onSubmit={handleSaveProfile} className="dolan-set-form">
          <div className="dolan-set-avatar-row">
            <div className="dolan-set-avatar">
              {settings.avatarUrl ? (
                <img src={settings.avatarUrl} alt={settings.name} />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={handlePhotoChange}
            />

            <button
              type="button"
              className="dolan-set-btn-photo"
              onClick={() => photoInputRef.current?.click()}
            >
              Ganti foto
            </button>
          </div>

          <div className="dolan-set-grid-2">
            <label className="dolan-set-field">
              <span>Nama lengkap</span>
              <input
                type="text"
                value={settings.name}
                placeholder="[Nama Guru]"
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </label>

            <label className="dolan-set-field">
              <span>Email</span>
              <input
                type="email"
                value={settings.email}
                placeholder="guru@sekolah.sch.id"
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, email: e.target.value }))
                }
              />
            </label>
          </div>

          <div className="dolan-set-grid-2">
            <label className="dolan-set-field">
              <span>Mapel utama</span>
              <select
                value={settings.subject}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, subject: e.target.value }))
                }
              >
                <option value="Matematika">Matematika</option>
                <option value="Biologi">Biologi</option>
                <option value="Sejarah">Sejarah</option>
                <option value="Informatika">Informatika</option>
              </select>
            </label>

            <label className="dolan-set-field">
              <span>Sekolah</span>
              <input
                type="text"
                value={settings.school}
                placeholder="SMA [Nama Sekolah]"
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, school: e.target.value }))
                }
              />
            </label>
          </div>

          <div className="dolan-set-footer">
            <button type="submit" className="dolan-set-btn-save">
              Simpan profil
            </button>
          </div>
        </form>
      </div>

      {/* 2. Smartboard terhubung */}
      <div className="dolan-set-card">
        <div className="dolan-set-head-flex">
          <h3 className="dolan-set-section-title" style={{ marginBottom: 0 }}>
            Smartboard terhubung
          </h3>
          <button
            type="button"
            className="dolan-set-btn-teal"
            onClick={() => setShowConnectModal(true)}
          >
            Hubungkan smartboard
          </button>
        </div>

        <div className="dolan-sb-list">
          {settings.smartboards.length === 0 ? (
            <p className="dolan-set-empty-text">
              Belum ada smartboard terhubung. Klik <strong>Hubungkan smartboard</strong>{" "}
              untuk menambahkan perangkat layar kelas.
            </p>
          ) : (
            settings.smartboards.map((sb) => (
              <div key={sb.id} className="dolan-sb-item">
                <span className="dolan-sb-icon" aria-hidden="true">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <path d="M8 21h8" />
                    <path d="M12 17v4" />
                  </svg>
                </span>
                <div className="dolan-sb-meta">
                  <strong>{sb.title}</strong>
                  <span className={sb.isLive ? "is-live-text" : "is-idle-text"}>
                    {sb.statusText}
                  </span>
                </div>
                <button
                  type="button"
                  className="dolan-set-btn-disconnect"
                  onClick={() => handleDisconnectSmartboard(sb.id)}
                >
                  Putuskan
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3. Preferensi game */}
      <div className="dolan-set-card">
        <h3 className="dolan-set-section-title">Preferensi game</h3>

        <div className="dolan-set-grid-2" style={{ marginBottom: "18px" }}>
          <label className="dolan-set-field">
            <span>Durasi default per soal</span>
            <select
              value={settings.defaultDuration}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  defaultDuration: e.target.value,
                }))
              }
            >
              <option value="20 detik">20 detik</option>
              <option value="30 detik">30 detik</option>
              <option value="45 detik">45 detik</option>
              <option value="60 detik">60 detik</option>
            </select>
          </label>

          <label className="dolan-set-field">
            <span>Mode default</span>
            <select
              value={settings.defaultMode}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, defaultMode: e.target.value }))
              }
            >
              <option value="Latihan (semua main sampai akhir)">
                Latihan (semua main sampai akhir)
              </option>
              <option value="Arena (eliminasi + revival)">
                Arena (eliminasi + revival)
              </option>
            </select>
          </label>
        </div>

        <div className="dolan-switch-list">
          <div className="dolan-switch-row">
            <div>
              <strong>Tampilkan pembahasan</strong>
              <p>Pembahasan muncul di HP siswa setelah jawaban dibuka</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showExplanation}
              className={
                settings.showExplanation ? "dolan-switch is-on" : "dolan-switch"
              }
              onClick={() => toggleFlag("showExplanation")}
            >
              <span className="dolan-switch-thumb" />
            </button>
          </div>

          <div className="dolan-switch-row">
            <div>
              <strong>Efek suara di smartboard</strong>
              <p>Bunyi saat timer habis dan saat petak direbut</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEffects}
              className={settings.soundEffects ? "dolan-switch is-on" : "dolan-switch"}
              onClick={() => toggleFlag("soundEffects")}
            >
              <span className="dolan-switch-thumb" />
            </button>
          </div>

          <div className="dolan-switch-row">
            <div>
              <strong>Acak urutan opsi jawaban</strong>
              <p>Mengurangi siswa saling menyontek pilihan huruf</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.shuffleOptions}
              className={
                settings.shuffleOptions ? "dolan-switch is-on" : "dolan-switch"
              }
              onClick={() => toggleFlag("shuffleOptions")}
            >
              <span className="dolan-switch-thumb" />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Keamanan dan notifikasi */}
      <div className="dolan-set-card">
        <h3 className="dolan-set-section-title">Keamanan dan notifikasi</h3>

        <div className="dolan-security-top">
          <label className="dolan-set-field" style={{ flex: 1 }}>
            <span>Keluar otomatis di smartboard</span>
            <select
              value={settings.autoLogout}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, autoLogout: e.target.value }))
              }
            >
              <option value="15 menit tidak aktif">15 menit tidak aktif</option>
              <option value="30 menit tidak aktif">30 menit tidak aktif</option>
              <option value="60 menit tidak aktif">60 menit tidak aktif</option>
              <option value="Jangan keluar otomatis">Jangan keluar otomatis</option>
            </select>
          </label>

          <button
            type="button"
            className="dolan-set-btn-photo dolan-sec-pass-btn"
            onClick={() => setShowPasswordModal(true)}
          >
            Ganti kata sandi
          </button>
        </div>

        <div className="dolan-switch-list" style={{ marginTop: "18px" }}>
          <div className="dolan-switch-row">
            <div>
              <strong>Pengingat sebelum sesi terjadwal</strong>
              <p>Notifikasi 10 menit sebelum sesi dimulai</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.sessionReminder}
              className={
                settings.sessionReminder ? "dolan-switch is-on" : "dolan-switch"
              }
              onClick={() => toggleFlag("sessionReminder")}
            >
              <span className="dolan-switch-thumb" />
            </button>
          </div>

          <div className="dolan-switch-row">
            <div>
              <strong>Ringkasan mingguan lewat email</strong>
              <p>Rekap capaian kelas setiap Senin pagi</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.weeklySummary}
              className={settings.weeklySummary ? "dolan-switch is-on" : "dolan-switch"}
              onClick={() => toggleFlag("weeklySummary")}
            >
              <span className="dolan-switch-thumb" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Data dan privasi */}
      <div className="dolan-set-card is-privacy">
        <h3 className="dolan-set-section-title">Data dan privasi</h3>
        <p className="dolan-privacy-desc">
          Data siswa adalah data anak di bawah umur. Simpan seperlunya, sesuai UU
          Pelindungan Data Pribadi.
        </p>

        <div className="dolan-switch-row" style={{ marginBottom: "18px" }}>
          <div>
            <strong>Hapus data siswa di akhir tahun ajaran</strong>
            <p>Nama dan jawaban siswa dihapus; rekap kelas anonim tetap disimpan</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoPurgeYearly}
            className={
              settings.autoPurgeYearly ? "dolan-switch is-on" : "dolan-switch"
            }
            onClick={() => toggleFlag("autoPurgeYearly")}
          >
            <span className="dolan-switch-thumb" />
          </button>
        </div>

        <div className="dolan-privacy-actions">
          <button
            type="button"
            className="dolan-set-btn-photo"
            onClick={handleExportClassData}
          >
            Ekspor data kelas
          </button>
          <button
            type="button"
            className="dolan-set-btn-reset"
            onClick={handleResetSettings}
          >
            Reset pengaturan
          </button>
        </div>
      </div>

      {showConnectModal && (
        <div
          className="dolan-set-modal-bg"
          onClick={() => setShowConnectModal(false)}
        >
          <div className="dolan-set-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-set-modal-head">
              <h3>Hubungkan Smartboard</h3>
              <button
                type="button"
                className="dolan-set-x"
                onClick={() => setShowConnectModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleConnectSmartboard} className="dolan-set-modal-form">
              <label>
                Nama Perangkat / Ruang
                <input
                  type="text"
                  required
                  placeholder="Contoh: Smartboard ruang XII MIPA 1"
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                />
              </label>
              <div className="dolan-set-modal-foot">
                <button
                  type="button"
                  className="dolan-set-btn-photo"
                  onClick={() => setShowConnectModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="dolan-set-btn-teal">
                  Hubungkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPasswordModal && (
        <div
          className="dolan-set-modal-bg"
          onClick={() => setShowPasswordModal(false)}
        >
          <div className="dolan-set-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-set-modal-head">
              <h3>Ganti Kata Sandi</h3>
              <button
                type="button"
                className="dolan-set-x"
                onClick={() => setShowPasswordModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSavePassword} className="dolan-set-modal-form">
              <label>
                Kata Sandi Baru
                <input
                  type="password"
                  required
                  placeholder="Masukkan kata sandi baru"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <div className="dolan-set-modal-foot">
                <button
                  type="button"
                  className="dolan-set-btn-photo"
                  onClick={() => setShowPasswordModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="dolan-set-btn-save">
                  Simpan sandi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}