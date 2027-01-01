import "./RoleSelectionView.css";

export default function RoleSelectionView({ onSelectRole }) {
  return (
    <main className="role-select-page">
      <section className="role-select-card" aria-labelledby="role-select-title">
        <header className="role-select-brand">
          <span className="role-select-logo">GE</span>
          <div>
            <strong>GameEdu</strong>
            <small>Platform Pembelajaran &amp; Game Edukasi</small>
          </div>
        </header>

        <div className="role-select-intro">
          <h1 id="role-select-title">Selamat datang di GameEdu</h1>
          <p>Pilih jenis akun untuk melanjutkan.</p>
        </div>

        <div className="role-select-options">
          <button type="button" className="role-select-option" onClick={() => onSelectRole("guru")}>
            <span className="role-select-icon" aria-hidden="true">G</span>
            <span>
              <strong>Masuk sebagai Guru</strong>
              <small>Kelola kelas, soal, dan sesi permainan.</small>
            </span>
            <span className="role-select-arrow" aria-hidden="true">→</span>
          </button>
          <button type="button" className="role-select-option" onClick={() => onSelectRole("siswa")}>
            <span className="role-select-icon student" aria-hidden="true">S</span>
            <span>
              <strong>Masuk sebagai Siswa</strong>
              <small>Gunakan kode kelas dan NIS untuk bermain dari HP.</small>
            </span>
            <span className="role-select-arrow" aria-hidden="true">→</span>
          </button>
          <button type="button" className="role-select-option" onClick={() => onSelectRole("smartboard")}>
            <span className="role-select-icon smartboard" aria-hidden="true">SB</span>
            <span>
              <strong>Buka sebagai Smartboard</strong>
              <small>Pasangkan layar kelas dengan kode 6 digit tanpa login password guru.</small>
            </span>
            <span className="role-select-arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </main>
  );
}
