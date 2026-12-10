import { useState } from "react";

export default function Sidebar({
  activeMenu,
  onSelectMenu,
  activeClass,
  history = [],
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const menus = [
    { id: "dashboard", label: "Beranda", icon: "home" },
    { id: "bank-soal", label: "Bank soal", icon: "bank" },
    { id: "sesi-game", label: "Sesi game", icon: "gamepad" },
    { id: "kelas-siswa", label: "Kelas & siswa", icon: "users" },
    { id: "laporan", label: "Laporan", icon: "chart" },
    { id: "pengaturan", label: "Pengaturan", icon: "gear" },
  ];

  const renderIcon = (icon) => {
    switch (icon) {
      case "home":
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 10.5L12 3l9 7.5" />
            <path d="M5 9.5V20h14V9.5" />
          </svg>
        );
      case "bank":
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="16" y2="12" />
            <line x1="4" y1="18" x2="18" y2="18" />
          </svg>
        );
      case "gamepad":
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="7" width="20" height="11" rx="5" />
            <path d="M8 12.5h4M10 10.5v4" />
            <circle cx="15.5" cy="11.5" r="1" fill="currentColor" />
            <circle cx="17.5" cy="13.5" r="1" fill="currentColor" />
          </svg>
        );
      case "users":
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="3.5" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a3.5 3.5 0 0 1 0 6.74" />
          </svg>
        );
      case "chart":
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="5" y1="20" x2="5" y2="11" />
            <line x1="12" y1="20" x2="12" y2="5" />
            <line x1="19" y1="20" x2="19" y2="14" />
          </svg>
        );
      case "gear":
      default:
        return (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        );
    }
  };

  const handleChooseMenu = (id) => {
    onSelectMenu(id);
    setMenuOpen(false);
  };

  return (
    <aside className="sidebar" aria-label="Navigasi Panel Pengajar">
      <div className="sidebar-top">
        <div className="brand">
          <span className="brand-logo" aria-hidden="true">
            GE
          </span>
          <div>
            <strong>GameEdu</strong>
            <small>Studio · Panel Pengajar</small>
          </div>
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? "✕" : "="}
        </button>
      </div>

      <div className={`sidebar-drawer ${menuOpen ? "open" : ""}`}>
        <nav className="nav-list" aria-label="Menu utama">
          {menus.map((menu) => {
            const isActive =
              activeMenu === menu.id ||
              (menu.id === "bank-soal" && activeMenu === "tambah-soal") ||
              (menu.id === "sesi-game" &&
                ["smartboard", "territory-grid", "mobile"].includes(activeMenu));

            return (
              <button
                key={menu.id}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => handleChooseMenu(menu.id)}
              >
                <span className="nav-icon" aria-hidden="true">
                  {renderIcon(menu.icon)}
                </span>
                <span>{menu.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="panel-soft">
          <span className="panel-label">Kelas aktif</span>
          <strong className="panel-title">{activeClass.name}</strong>
          <small className="panel-sub">{activeClass.students} siswa terdaftar</small>
          <button
            type="button"
            className="btn-outline"
            onClick={() => handleChooseMenu("kelas-siswa")}
          >
            Ganti kelas
          </button>
        </div>

        <div className="panel-soft">
          <span className="panel-label">Riwayat sesi</span>
          <ul className="history-list">
            {history.map((item) => (
              <li key={item.id}>
                <span>{item.title}</span>
                <small>{item.time}</small>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}