import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../services/api";
import "./KelasSiswaView.css";

const CLASS_STORAGE_KEY = "gameedu_kelas_siswa_v1";

const TEAM_OPTIONS = ["Komering", "Ogan", "Lematang", "Musirawas"];

const TEAM_TONES = {
  Komering: "indigo",
  Ogan: "amber",
  Lematang: "mint",
  Musirawas: "rose",
};

const INITIAL_CLASSES = [
  {
    id: "cls-1",
    name: "XI IPA 2",
    subject: "Matematika",
    joinCode: "KLS-7Q2",
    totalStudentsLabel: "32 siswa",
    students: [
      { id: "s-1", name: "Rara Anggraini", nis: "20261040", team: "Komering", status: "Aktif" },
      { id: "s-2", name: "Dimas Saputra", nis: "20261041", team: "Ogan", status: "Aktif" },
      { id: "s-3", name: "Salsabila Putri", nis: "20261042", team: "Lematang", status: "Aktif" },
      { id: "s-4", name: "Varenza Andre Saputra", nis: "2455202073", team: "Komering", status: "Aktif" },
      { id: "s-5", name: "Ilham Alfiando", nis: "2455202032", team: "Ogan", status: "Aktif" },
      { id: "s-6", name: "Dendi Perdiansah", nis: "2455202020", team: "Lematang", status: "Aktif" },
      { id: "s-7", name: "Apri Yansyah", nis: "2455202010", team: "Musirawas", status: "Aktif" },
      { id: "s-8", name: "Nadia Kusuma", nis: "20261047", team: "Komering", status: "Aktif" },
    ],
  },
  {
    id: "cls-2",
    name: "X IPA 1",
    subject: "Matematika",
    joinCode: "KLS-4M8",
    totalStudentsLabel: "30 siswa",
    students: [
      { id: "s-201", name: "Aldi Pratama", nis: "20262001", team: "Komering", status: "Aktif" },
      { id: "s-202", name: "Citra Lestari", nis: "20262002", team: "Ogan", status: "Aktif" },
      { id: "s-203", name: "Fajar Ramadhan", nis: "20262003", team: "Lematang", status: "Aktif" },
    ],
  },
  {
    id: "cls-3",
    name: "XI IPA 1",
    subject: "Biologi",
    joinCode: "KLS-9T5",
    totalStudentsLabel: "31 siswa",
    students: [
      { id: "s-301", name: "Aulia Rahma", nis: "20263001", team: "Lematang", status: "Aktif" },
      { id: "s-302", name: "Bagus Wijaya", nis: "20263002", team: "Komering", status: "Aktif" },
    ],
  },
];

function generateJoinCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 3; i += 1) {
    part1 += chars[Math.floor(Math.random() * chars.length)];
    part2 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${part1}-${part2}`;
}

const TEAM_NAMES = { A: "Komering", B: "Ogan", C: "Lematang", D: "Musirawas" };
const TEAM_CODES = Object.fromEntries(Object.entries(TEAM_NAMES).map(([code, name]) => [name, code]));

function fromApiClass(row, students = [], defaultSubject = "Umum") {
  return {
    id: row.id,
    name: row.nama,
    subject: defaultSubject || "Umum",
    year: row.tahun_ajaran,
    joinCode: row.kode_gabung,
    totalStudentsLabel: `${students.length || row.jumlah_siswa || 0} siswa`,
    students: students.map((student) => ({
      id: student.id,
      name: student.nama,
      nis: student.nis,
      team: TEAM_NAMES[student.tim_default] || "Komering",
      status: "Aktif",
    })),
  };
}

export default function KelasSiswaView({
  defaultClassName = "XI IPA 2",
  defaultSubject = "Matematika",
  apiMode = false,
  apiClasses = [],
  onClassesChanged,
}) {
  const [classes, setClasses] = useState(() => {
    if (apiMode) return [];
    try {
      const saved = localStorage.getItem(CLASS_STORAGE_KEY);
      if (!saved) return INITIAL_CLASSES;
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_CLASSES;
    } catch {
      return INITIAL_CLASSES;
    }
  });

  const [activeClassId, setActiveClassId] = useState(() => {
    const matched = INITIAL_CLASSES.find((c) => c.name === defaultClassName);
    return matched ? matched.id : INITIAL_CLASSES[0].id;
  });

  const [modalMode, setModalMode] = useState(null);
  // null | "add-class" | "edit-class" | "add-student" | "edit-student"

  // State form kelas
  const [classNameInput, setClassNameInput] = useState("");
  const [classSubjectInput, setClassSubjectInput] = useState("Matematika");
  const [classCodeInput, setClassCodeInput] = useState("");

  // State form siswa
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [studentNameInput, setStudentNameInput] = useState("");
  const [studentNisInput, setStudentNisInput] = useState("");
  const [studentTeamInput, setStudentTeamInput] = useState("Komering");
  const [studentStatusInput, setStudentStatusInput] = useState("Aktif");
  const [apiError, setApiError] = useState("");

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (apiMode) return undefined;
    try {
      localStorage.setItem(CLASS_STORAGE_KEY, JSON.stringify(classes));
    } catch {
      // Abaikan jika penyimpanan dibatasi
    }
  }, [classes, apiMode]);

  useEffect(() => {
    if (!apiMode) return undefined;
    let active = true;
    Promise.all(apiClasses.map(async (row) => {
      const students = await apiRequest(`/kelas/${row.id}/siswa`);
      return fromApiClass(row, students, defaultSubject);
    }))
      .then((loaded) => {
        if (!active) return;
        setClasses(loaded);
        const selected = loaded.find((item) => item.name === defaultClassName) || loaded[0];
        if (selected) setActiveClassId(selected.id);
      })
      .catch((error) => {
        if (active) setApiError(error.message);
      });
    return () => {
      active = false;
    };
  }, [apiMode, apiClasses, defaultClassName, defaultSubject]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) || classes[0],
    [classes, activeClassId]
  );

  const openAddClass = () => {
    setClassNameInput("");
    setClassSubjectInput(defaultSubject || "Umum");
    setClassCodeInput(generateJoinCode());
    setModalMode("add-class");
  };

  const openEditClass = () => {
    if (!activeClass) return;
    setClassNameInput(activeClass.name);
    setClassSubjectInput(activeClass.subject || "Matematika");
    setClassCodeInput(activeClass.joinCode || "KLS-7Q2");
    setModalMode("edit-class");
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    const cleanName = classNameInput.trim();
    if (!cleanName) return;

    try {
    if (modalMode === "edit-class" && activeClass) {
      if (apiMode) {
        const saved = await apiRequest(`/kelas/${activeClass.id}`, {
          method: "PUT",
          body: {
            nama: cleanName,
            tahunAjaran: activeClass.year || "2026/2027",
            kodeGabung: classCodeInput.trim().toUpperCase() || activeClass.joinCode,
          },
        });
        setClasses((prev) => prev.map((cls) =>
          cls.id === activeClass.id ? fromApiClass(saved, cls.students, defaultSubject) : cls
        ));
        onClassesChanged?.([saved]);
      } else {
      setClasses((prev) =>
        prev.map((cls) =>
          cls.id === activeClass.id
            ? {
                ...cls,
                name: cleanName,
                subject: classSubjectInput.trim() || "Matematika",
                joinCode: classCodeInput.trim().toUpperCase() || cls.joinCode,
              }
            : cls
        )
      );
      }
    } else {
      if (apiMode) {
        const saved = await apiRequest("/kelas", {
          method: "POST",
          body: {
            nama: cleanName,
            tahunAjaran: "2026/2027",
            kodeGabung: classCodeInput.trim().toUpperCase() || undefined,
          },
        });
        const created = fromApiClass(saved, [], defaultSubject);
        setClasses((prev) => [created, ...prev]);
        setActiveClassId(created.id);
        onClassesChanged?.([saved]);
        setModalMode(null);
        return;
      }
      const created = {
        id: `cls-${Date.now()}`,
        name: cleanName,
        subject: classSubjectInput.trim() || "Matematika",
        joinCode: classCodeInput.trim().toUpperCase() || generateJoinCode(),
        totalStudentsLabel: "0 siswa",
        students: [],
      };
      setClasses((prev) => [created, ...prev]);
      setActiveClassId(created.id);
    }

    setModalMode(null);
    } catch (error) {
      setApiError(error.message || "Kelas gagal disimpan.");
    }
  };

  const openAddStudent = () => {
    setEditingStudentId(null);
    setStudentNameInput("");
    setStudentNisInput("");
    setStudentTeamInput("Komering");
    setStudentStatusInput("Aktif");
    setModalMode("add-student");
  };

  const openEditStudent = (student) => {
    setEditingStudentId(student.id);
    setStudentNameInput(student.name);
    setStudentNisInput(student.nis);
    setStudentTeamInput(student.team || "Komering");
    setStudentStatusInput(student.status || "Aktif");
    setModalMode("edit-student");
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    const cleanName = studentNameInput.trim();
    if (!cleanName || !activeClass) return;

    try {
    if (apiMode) {
      const body = {
        nama: cleanName,
        nis: studentNisInput.trim() || `${Date.now().toString().slice(-8)}`,
        timDefault: TEAM_CODES[studentTeamInput] || "A",
      };
      const saved = modalMode === "edit-student"
        ? await apiRequest(`/kelas/${activeClass.id}/siswa/${editingStudentId}`, {
            method: "PUT",
            body,
          })
        : await apiRequest(`/kelas/${activeClass.id}/siswa`, {
            method: "POST",
            body,
          });
      setClasses((prev) => prev.map((cls) => cls.id !== activeClass.id ? cls : {
        ...cls,
        students: modalMode === "edit-student"
          ? cls.students.map((student) => student.id === editingStudentId ? {
              ...student,
              name: saved.nama,
              nis: saved.nis,
              team: TEAM_NAMES[saved.tim_default] || "Komering",
            } : student)
          : [...cls.students, {
              id: saved.id,
              name: saved.nama,
              nis: saved.nis,
              team: TEAM_NAMES[saved.tim_default] || "Komering",
              status: "Aktif",
            }],
      }));
      setModalMode(null);
      return;
    }
    setClasses((prev) =>
      prev.map((cls) => {
        if (cls.id !== activeClass.id) return cls;
        if (modalMode === "edit-student" && editingStudentId) {
          return {
            ...cls,
            students: cls.students.map((st) =>
              st.id === editingStudentId
                ? {
                    ...st,
                    name: cleanName,
                    nis: studentNisInput.trim() || st.nis,
                    team: studentTeamInput,
                    status: studentStatusInput,
                  }
                : st
            ),
          };
        }

        const newStudent = {
          id: `stu-${Date.now()}`,
          name: cleanName,
          nis: studentNisInput.trim() || `${Date.now().toString().slice(-8)}`,
          team: studentTeamInput,
          status: studentStatusInput,
        };
        return {
          ...cls,
          students: [...cls.students, newStudent],
        };
      })
    );

    setModalMode(null);
    } catch (error) {
      setApiError(error.message || "Data siswa gagal disimpan.");
    }
  };

  const handleDeleteStudent = async (studentId) => {
    if (!activeClass) return;
    if (apiMode) {
      try {
        await apiRequest(`/kelas/${activeClass.id}/siswa/${studentId}`, { method: "DELETE" });
      } catch (error) {
        setApiError(error.message);
        return;
      }
    }
    setClasses((prev) =>
      prev.map((cls) =>
        cls.id === activeClass.id
          ? {
              ...cls,
              students: cls.students.filter((st) => st.id !== studentId),
            }
          : cls
      )
    );
  };

  const handleShuffleTeams = async () => {
    if (!activeClass || activeClass.students.length === 0) return;
    const shuffled = activeClass.students.map((student, index) => ({
      ...student,
      team: TEAM_OPTIONS[(index + Math.floor(Math.random() * 3)) % TEAM_OPTIONS.length],
    }));
    if (apiMode) {
      try {
        await Promise.all(shuffled.map((student) => apiRequest(
          `/kelas/${activeClass.id}/siswa/${student.id}`,
          { method: "PUT", body: { timDefault: TEAM_CODES[student.team] || "A" } },
        )));
      } catch (error) {
        setApiError(error.message);
        return;
      }
    }
    setClasses((prev) =>
      prev.map((cls) => {
        if (cls.id !== activeClass.id) return cls;
        return { ...cls, students: shuffled };
      })
    );
  };

  const handleCsvImport = (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeClass) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || "");
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const imported = [];
      lines.forEach((line, idx) => {
        const cols = line.split(/[,;]/).map((c) => c.trim());
        const nameCol = cols[0];
        if (!nameCol || nameCol.toLowerCase() === "nama") return;
        imported.push({
          id: `csv-${Date.now()}-${idx}`,
          name: nameCol,
          nis: cols[1] || `2026${1100 + idx}`,
          team: TEAM_OPTIONS.includes(cols[2])
            ? cols[2]
            : TEAM_OPTIONS[idx % TEAM_OPTIONS.length],
          status: cols[3] || "Aktif",
        });
      });

      if (imported.length > 0 && apiMode) {
        Promise.all(imported.map((student) => apiRequest(`/kelas/${activeClass.id}/siswa`, {
          method: "POST",
          body: { nama: student.name, nis: student.nis, timDefault: TEAM_CODES[student.team] || "A" },
        })))
          .then((created) => {
            const mapped = created.map((student) => ({
              id: student.id,
              name: student.nama,
              nis: student.nis,
              team: TEAM_NAMES[student.tim_default] || "Komering",
              status: "Aktif",
            }));
            setClasses((prev) => prev.map((cls) => cls.id === activeClass.id
              ? { ...cls, students: [...cls.students, ...mapped] }
              : cls));
          })
          .catch((error) => setApiError(error.message));
      } else if (imported.length > 0) {
        setClasses((prev) =>
          prev.map((cls) =>
            cls.id === activeClass.id
              ? { ...cls, students: [...cls.students, ...imported] }
              : cls
          )
        );
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const displayedCount = activeClass?.students?.length ?? 0;
  const totalEnrolledLabel =
    activeClass?.totalStudentsLabel || `${displayedCount} siswa`;

  return (
    <section className="dolan-kls-wrap" aria-labelledby="kelas-siswa-heading">
      {apiError && <div className="alert error" role="alert">{apiError}</div>}
      <div className="dolan-kls-header">
        <h2 id="kelas-siswa-heading" className="dolan-kls-title">
          Kelas &amp; siswa
        </h2>
        <p className="dolan-kls-subtitle">
          Siswa bergabung ke kelas dengan kode kelas. Tim default dipakai otomatis di Rebut Sawah.
        </p>
      </div>

      <div className="dolan-kls-layout">
        <aside className="dolan-kls-sidebar">
          <div className="dolan-kls-side-top">
            <h3>Kelas saya</h3>
            <button
              type="button"
              className="dolan-kls-btn-primary"
              onClick={openAddClass}
            >
              + Kelas
            </button>
          </div>

          <div className="dolan-kls-list">
            {classes.map((cls) => {
              const isActive = activeClass?.id === cls.id;
              const countText =
                cls.totalStudentsLabel || `${cls.students?.length || 0} siswa`;
              return (
                <button
                  key={cls.id}
                  type="button"
                  className={isActive ? "dolan-kls-item is-active" : "dolan-kls-item"}
                  onClick={() => setActiveClassId(cls.id)}
                >
                  <div className="dolan-kls-item-top">
                    <strong>{cls.name}</strong>
                    <span>{countText}</span>
                  </div>
                  <small>Kode bergabung: {cls.joinCode}</small>
                </button>
              );
            })}
          </div>
        </aside>

        {activeClass ? (
          <div className="dolan-kls-detail">
            <div className="dolan-kls-detail-head">
              <div>
                <h3>{activeClass.name}</h3>
                <p>
                  {activeClass.subject} · {totalEnrolledLabel} · kode bergabung{" "}
                  <strong>{activeClass.joinCode}</strong> (ditampilkan {displayedCount}{" "}
                  siswa)
                </p>
              </div>

              <div className="dolan-kls-toolbar">
                <button
                  type="button"
                  className="dolan-kls-btn-outline"
                  onClick={openEditClass}
                >
                  Edit kelas
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: "none" }}
                  onChange={handleCsvImport}
                />
                <button
                  type="button"
                  className="dolan-kls-btn-outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Impor CSV
                </button>

                <button
                  type="button"
                  className="dolan-kls-btn-outline"
                  onClick={handleShuffleTeams}
                >
                  Bagi tim acak
                </button>

                <button
                  type="button"
                  className="dolan-kls-btn-primary"
                  onClick={openAddStudent}
                >
                  + Tambah siswa
                </button>
              </div>
            </div>

            <div className="dolan-kls-table-wrap">
              <table className="dolan-kls-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Nama</th>
                    <th>NIS</th>
                    <th>Tim default</th>
                    <th>Akun</th>
                    <th className="col-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClass.students.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="dolan-kls-empty">
                        Belum ada siswa di kelas ini. Klik <strong>+ Tambah siswa</strong>{" "}
                        atau <strong>Impor CSV</strong>.
                      </td>
                    </tr>
                  ) : (
                    activeClass.students.map((st, idx) => {
                      const tone = TEAM_TONES[st.team] || "indigo";
                      return (
                        <tr key={st.id}>
                          <td>{idx + 1}</td>
                          <td className="dolan-kls-student-name">{st.name}</td>
                          <td className="dolan-kls-nis">{st.nis}</td>
                          <td>
                            <span className={`dolan-team-badge tone-${tone}`}>
                              {st.team}
                            </span>
                          </td>
                          <td>
                            <span className="dolan-account-active">{st.status}</span>
                          </td>
                          <td className="col-right">
                            <div className="dolan-kls-row-btns">
                              <button
                                type="button"
                                className="dolan-kls-btn-edit"
                                onClick={() => openEditStudent(st)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="dolan-kls-btn-del"
                                onClick={() => handleDeleteStudent(st.id)}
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
        ) : (
          <div className="dolan-kls-detail">
            <div className="dolan-kls-detail-head">
              <div>
                <h3>Belum ada kelas</h3>
                <p>Klik tombol <strong>+ Kelas</strong> di sebelah kiri untuk membuat kelas pertama Anda.</p>
              </div>
              <button type="button" className="dolan-kls-btn-primary" onClick={openAddClass}>
                + Buat kelas pertama
              </button>
            </div>
          </div>
        )}
      </div>

      {(modalMode === "add-class" || modalMode === "edit-class") && (
        <div className="dolan-kls-modal-bg" onClick={() => setModalMode(null)}>
          <div className="dolan-kls-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-kls-modal-head">
              <h3>{modalMode === "edit-class" ? "Edit Kelas" : "Tambah Kelas Baru"}</h3>
              <button
                type="button"
                className="dolan-kls-x"
                onClick={() => setModalMode(null)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="dolan-kls-form">
              <label>
                Nama Kelas
                <input
                  type="text"
                  required
                  placeholder="Contoh: XI IPA 2"
                  value={classNameInput}
                  onChange={(e) => setClassNameInput(e.target.value)}
                />
              </label>
              <label>
                Mata Pelajaran
                <input
                  type="text"
                  value={classSubjectInput}
                  onChange={(e) => setClassSubjectInput(e.target.value)}
                />
              </label>
              <label>
                Kode Bergabung
                <input
                  type="text"
                  value={classCodeInput}
                  onChange={(e) => setClassCodeInput(e.target.value)}
                />
              </label>
              <div className="dolan-kls-modal-foot">
                <button
                  type="button"
                  className="dolan-kls-btn-outline"
                  onClick={() => setModalMode(null)}
                >
                  Batal
                </button>
                <button type="submit" className="dolan-kls-btn-primary">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(modalMode === "add-student" || modalMode === "edit-student") && (
        <div className="dolan-kls-modal-bg" onClick={() => setModalMode(null)}>
          <div className="dolan-kls-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dolan-kls-modal-head">
              <h3>
                {modalMode === "edit-student" ? "Edit Data Siswa" : "Tambah Siswa"}
              </h3>
              <button
                type="button"
                className="dolan-kls-x"
                onClick={() => setModalMode(null)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="dolan-kls-form">
              <label>
                Nama Lengkap
                <input
                  type="text"
                  required
                  placeholder="Contoh: Rara Anggraini"
                  value={studentNameInput}
                  onChange={(e) => setStudentNameInput(e.target.value)}
                />
              </label>
              <label>
                NIS
                <input
                  type="text"
                  placeholder="Contoh: 20261040"
                  value={studentNisInput}
                  onChange={(e) => setStudentNisInput(e.target.value)}
                />
              </label>
              <div className="dolan-kls-row-2">
                <label>
                  Tim Default
                  <select
                    value={studentTeamInput}
                    onChange={(e) => setStudentTeamInput(e.target.value)}
                  >
                    {TEAM_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Status Akun
                  <select
                    value={studentStatusInput}
                    onChange={(e) => setStudentStatusInput(e.target.value)}
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </label>
              </div>
              <div className="dolan-kls-modal-foot">
                <button
                  type="button"
                  className="dolan-kls-btn-outline"
                  onClick={() => setModalMode(null)}
                >
                  Batal
                </button>
                <button type="submit" className="dolan-kls-btn-primary">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}