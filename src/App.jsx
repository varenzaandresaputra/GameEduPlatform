import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import AuthView from "./components/AuthView";
import DashboardView from "./components/DashboardView";
import BankSoalView from "./components/BankSoalView";
import SesiGameView from "./components/SesiGameView";
import KelasSiswaView from "./components/KelasSiswaView";
import LaporanView from "./components/LaporanView";
import PengaturanView from "./components/PengaturanView";
import TambahSoalForm from "./components/TambahSoalForm";
import SmartboardView from "./components/SmartboardView";
import SmartboardStandaloneView from "./components/SmartboardStandaloneView";
import StudentGameView from "./components/StudentGameView";
import RoleSelectionView from "./components/RoleSelectionView";
import TerritoryGridView from "./components/TerritoryGridView";
import MobilePreviewView from "./components/MobilePreviewView";
import {
  initialQuestions,
  initialSessions,
  sessionHistory,
} from "./data/initialData";
import {
  apiRequest,
  clearApiToken,
  isApiConfigured,
  loadTeacherWorkspace,
  loginGuru,
  registerGuru,
  saveApiToken,
  toApiQuestion,
  toFrontendQuestion,
} from "./services/api";
import "./index.css";
import "./App.css";

const STORAGE_KEY = "eduquest_gameedu_v1";
const PROFILE_KEY = "gameedu_api_profile";
const API_MODE = isApiConfigured();

function getSavedProfile() {
  if (!API_MODE) return null;
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    return saved && localStorage.getItem("gameedu_api_token")
      ? JSON.parse(saved)
      : null;
  } catch {
    return null;
  }
}

export default function App() {
  const modeParam = new URLSearchParams(window.location.search).get("mode");
  const [loginRole, setLoginRole] = useState(() => (
    modeParam === "siswa"
      ? "siswa"
      : modeParam === "smartboard"
        ? "smartboard"
        : getSavedProfile()
          ? "guru"
          : null
  ));

  if (!loginRole) return <RoleSelectionView onSelectRole={setLoginRole} />;
  if (loginRole === "siswa") {
    return <StudentGameView onBackToRoleSelection={() => setLoginRole(null)} />;
  }
  if (loginRole === "smartboard") {
    return <SmartboardStandaloneView onBackToRoleSelection={() => setLoginRole(null)} />;
  }
  return <TeacherApp onBackToRoleSelection={() => setLoginRole(null)} />;
}

function TeacherApp({ onBackToRoleSelection }) {
  const [currentUser, setCurrentUser] = useState(getSavedProfile);
  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [sesiBuilderRequest, setSesiBuilderRequest] = useState(null);
  const [sessions] = useState(initialSessions);
  const [apiClasses, setApiClasses] = useState([]);
  const [apiQuizzes, setApiQuizzes] = useState([]);
  const [apiLoading, setApiLoading] = useState(
    () => API_MODE && Boolean(getSavedProfile()),
  );
  const [activeApiSession, setActiveApiSession] = useState(null);
  const [questions, setQuestions] = useState(() => {
    if (API_MODE) return [];
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : initialQuestions;
    } catch {
      return initialQuestions;
    }
  });
  const [notice, setNotice] = useState("");

  const resolvedClassName = API_MODE
    ? (apiClasses.find((item) => item.nama === currentUser?.className)?.nama
      || apiClasses[0]?.nama
      || "Belum ada kelas")
    : (currentUser?.className || "XII MIPA 1");
  const activeClass = {
    name: resolvedClassName,
    students: API_MODE
      ? (apiClasses.find((item) => item.nama === resolvedClassName)?.jumlah_siswa || 0)
      : (apiClasses.find((item) => item.nama === currentUser?.className)?.jumlah_siswa || 30),
  };

  useEffect(() => {
    try {
      if (!API_MODE) localStorage.setItem(STORAGE_KEY, JSON.stringify(questions));
    } catch {
      // Abaikan jika penyimpanan browser diblokir
    }
  }, [questions]);

  useEffect(() => {
    if (!API_MODE || !currentUser) return undefined;
    let active = true;
    loadTeacherWorkspace()
      .then(({ quizzes, classes, questions: loadedQuestions }) => {
        if (!active) return;
        setApiQuizzes(quizzes);
        setApiClasses(classes);
        setQuestions(loadedQuestions);
        if (classes.length && !classes.some((item) => item.nama === currentUser.className)) {
          setCurrentUser((prev) => (prev ? { ...prev, className: classes[0].nama } : prev));
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401 || error.status === 403) {
          clearApiToken();
          localStorage.removeItem(PROFILE_KEY);
          setCurrentUser(null);
        }
        setNotice(error.message);
      })
      .finally(() => {
        if (active) setApiLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser]);

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? "" : prev));
    }, 3000);
  };

  const applySignedInTeacher = (result, rememberSession) => {
    saveApiToken(result.token, rememberSession);
    const signedInProfile = {
      id: result.guru.id,
      name: result.guru.nama,
      email: result.guru.email,
      subject: result.guru.mapel || "",
      school: result.guru.sekolah || "",
      role: result.guru.mapel ? `Guru ${result.guru.mapel}` : "Pendidik / Tutor",
      className: "",
    };
    setCurrentUser(signedInProfile);
    if (rememberSession) {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(signedInProfile));
    } else {
      localStorage.removeItem(PROFILE_KEY);
    }
    setActiveMenu("dashboard");
    showNotice(`Selamat datang, ${signedInProfile.name}.`);
  };

  const handleLoginSuccess = async (profile) => {
    if (API_MODE) {
      setApiLoading(true);
      let result;
      try {
        result = await loginGuru(profile.email, profile.password);
      } catch (error) {
        setApiLoading(false);
        throw error;
      }
      applySignedInTeacher(result, profile.rememberSession);
      return;
    }
    setCurrentUser(profile);
    setActiveMenu("dashboard");
    showNotice(`Selamat datang, ${profile.name} (${profile.role}).`);
  };

  const handleRegisterSuccess = async (profile) => {
    setApiLoading(true);
    let result;
    try {
      result = await registerGuru({
        nama: profile.name,
        email: profile.email,
        password: profile.password,
        mapel: profile.subject,
        sekolah: profile.school,
      });
    } catch (error) {
      setApiLoading(false);
      throw error;
    }
    applySignedInTeacher(result, profile.rememberSession);
  };

  const handleLogout = () => {
    if (API_MODE) {
      clearApiToken();
      localStorage.removeItem(PROFILE_KEY);
      setApiClasses([]);
      setApiQuizzes([]);
      setQuestions([]);
      setActiveApiSession(null);
    }
    setCurrentUser(null);
    setActiveMenu("dashboard");
  };

  const handleAddQuestion = async (newQuestion) => {
    if (API_MODE) {
      if (!apiQuizzes.length) throw new Error("Buat kuis terlebih dahulu di Bank soal sebelum menambahkan soal.");
      const bab = (newQuestion.chapter || "").toLowerCase();
      const quiz = (newQuestion.kuisId
        ? apiQuizzes.find((item) => Number(item.id) === Number(newQuestion.kuisId))
        : null)
        || apiQuizzes.find((item) =>
          [item.bab, item.judul].some((value) => value && bab.includes(value.toLowerCase()))
        )
        || apiQuizzes[0];
      const created = await apiRequest("/soal", {
        method: "POST",
        body: toApiQuestion(newQuestion, quiz.id),
      });
      const frontendQuestion = toFrontendQuestion(created, quiz);
      setQuestions((prev) => [frontendQuestion, ...prev]);
      setApiQuizzes((prev) => prev.map((item) => (
        Number(item.id) === Number(quiz.id)
          ? { ...item, soal: [...(item.soal || []), created] }
          : item
      )));
      setActiveMenu("bank-soal");
      showNotice("Soal baru berhasil disimpan ke database GameEdu.");
      return;
    }
    setQuestions((prev) => [newQuestion, ...prev]);
    setActiveMenu("bank-soal");
    showNotice("Soal baru berhasil ditambahkan ke Bank soal.");
  };

  const handleSaveQuiz = async (quizInput) => {
    const isEdit = Boolean(quizInput.id);
    const saved = await apiRequest(isEdit ? `/kuis/${quizInput.id}` : "/kuis", {
      method: isEdit ? "PUT" : "POST",
      body: {
        judul: quizInput.judul,
        mapel: quizInput.mapel,
        bab: quizInput.bab,
        kelasSasaran: quizInput.kelasSasaran,
        status: quizInput.status,
      },
    });
    setApiQuizzes((prev) => {
      const exists = prev.some((item) => Number(item.id) === Number(saved.id));
      if (exists) return prev.map((item) => (Number(item.id) === Number(saved.id) ? saved : item));
      return [saved, ...prev];
    });
    if (isEdit) {
      setQuestions((prev) => prev.map((question) => (
        Number(question.kuisId) === Number(saved.id)
          ? {
              ...question,
              subject: saved.mapel,
              chapter: [saved.bab, saved.judul].filter(Boolean).join(" "),
            }
          : question
      )));
    }
    showNotice(isEdit ? "Kuis berhasil diperbarui." : "Kuis baru berhasil dibuat.");
    return saved;
  };

  const handleDeleteQuiz = async (quizId) => {
    await apiRequest(`/kuis/${quizId}`, { method: "DELETE" });
    setApiQuizzes((prev) => prev.filter((item) => Number(item.id) !== Number(quizId)));
    setQuestions((prev) => prev.filter((item) => Number(item.kuisId) !== Number(quizId)));
    showNotice("Kuis dihapus dari Bank soal.");
  };

  const handleDeleteQuestion = async (id) => {
    try {
      if (API_MODE) await apiRequest(`/soal/${id}`, { method: "DELETE" });
      setQuestions((prev) => prev.filter((item) => item.id !== id));
      showNotice("Soal dihapus dari Bank soal.");
    } catch (error) {
      showNotice(error.message || "Soal gagal dihapus.");
    }
  };

  const handleSaveSession = async (session) => {
    const quiz = apiQuizzes.find((item) =>
      [item.bab, item.judul].some((value) =>
        value && session.chapter.toLowerCase().includes(value.toLowerCase())
      )
    ) || apiQuizzes[0];
    const kelas = apiClasses.find((item) => item.nama === session.grade);
    if (!quiz || !kelas) throw new Error("Pilih kuis dan kelas yang tersedia sebelum membuat sesi.");

    const body = {
      kuisId: quiz.id,
      kelasId: kelas.id,
      nama: session.title,
      template: session.template === "Territory Grid" ? "rebut_sawah" : "speed_clash",
      mode: session.gameMode.startsWith("Arena") ? "arena" : "latihan",
      status: session.status === "Draf" ? "draf" : "terjadwal",
    };
    const saved = await apiRequest(
      typeof session.id === "number" ? `/sesi/${session.id}` : "/sesi",
      { method: typeof session.id === "number" ? "PUT" : "POST", body },
    );
    return {
      ...saved,
      id: saved.id,
      kuis_id: saved.kuis_id ?? quiz.id,
      kelas_id: saved.kelas_id ?? kelas.id,
      judul_kuis: saved.judul_kuis || quiz.judul,
      nama_kelas: saved.nama_kelas || kelas.nama,
      nama: saved.nama,
      kode_room: saved.kode_room,
      kodeRoom: saved.kode_room,
      template: saved.template || body.template,
    };
  };

  const handleOpenSmartboard = (session) => {
    if (API_MODE) {
      const quizQuestions = questions.filter(
        (question) => Number(question.kuisId) === Number(session.kuisId),
      );
      setActiveApiSession({ ...session, questions: quizQuestions });
    } else {
      setActiveApiSession(null);
    }
    setActiveMenu("smartboard");
  };

  const handleApiClassesChanged = (changedRows) => {
    setApiClasses((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      changedRows.forEach((item) => byId.set(item.id, { ...byId.get(item.id), ...item }));
      return [...byId.values()];
    });
  };

  const handleResetDefault = () => {
    setQuestions(initialQuestions);
    showNotice("Contoh soal dikembalikan ke bawaan.");
  };

  const hotsCount = questions.filter((q) =>
    ["C4", "C5", "C6"].includes(q.bloom)
  ).length;
  const hotsPercent =
    questions.length > 0 ? Math.round((hotsCount / questions.length) * 100) : 0;

  if (!currentUser) {
    return (
      <AuthView
        defaultClassName={activeClass.name}
        onLoginSuccess={handleLoginSuccess}
        onRegisterSuccess={handleRegisterSuccess}
        apiMode={API_MODE}
        onBackToRoleSelection={onBackToRoleSelection}
      />
    );
  }

  return (
    <div className="layout">
      <Sidebar
        activeMenu={activeMenu}
        onSelectMenu={setActiveMenu}
        activeClass={activeClass}
        history={sessionHistory}
      />

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>GameEdu · Dashboard Interaktif</h1>
            <p>
              {currentUser.name} ({currentUser.role}) · Ruang {activeClass.name}
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="auth-secondary-btn"
              onClick={handleLogout}
            >
              Keluar
            </button>
          </div>
        </header>

        {notice && (
          <div className="alert success" role="status">
            {notice}
          </div>
        )}
        {API_MODE && apiLoading && (
          <div className="alert info" role="status">Mengambil data GameEdu dari server...</div>
        )}

        {activeMenu === "dashboard" && (
          <DashboardView
            currentUser={currentUser}
            apiMode={API_MODE}
            questions={questions}
            questionsCount={questions.length}
            hotsPercent={hotsPercent}
            onGoBankSoal={() => setActiveMenu("bank-soal")}
            onGoTambahSoal={() => setActiveMenu("tambah-soal")}
            onOpenMode={(modeMenu) => {
              if (modeMenu.startsWith("sesi-game:")) {
                const tpl = modeMenu.split(":")[1];
                setSesiBuilderRequest({ template: tpl, key: Date.now() });
                setActiveMenu("sesi-game");
                return;
              }
              setSesiBuilderRequest(null);
              setActiveMenu(modeMenu);
            }}
          />
        )}

        {activeMenu === "bank-soal" && (
          <BankSoalView
            questions={questions}
            onGoTambahSoal={() => setActiveMenu("tambah-soal")}
            onDeleteQuestion={handleDeleteQuestion}
            onResetDefault={API_MODE ? undefined : handleResetDefault}
            apiMode={API_MODE}
            apiQuizzes={apiQuizzes}
            defaultSubject={currentUser?.subject || "Matematika"}
            onSaveQuiz={handleSaveQuiz}
            onDeleteQuiz={handleDeleteQuiz}
          />
        )}

        {activeMenu === "tambah-soal" && (
          <TambahSoalForm
            apiMode={API_MODE}
            apiQuizzes={apiQuizzes}
            defaultSubject={currentUser?.subject || "Matematika"}
            onGoBankSoal={() => setActiveMenu("bank-soal")}
            onAddQuestion={handleAddQuestion}
            onCancel={() => setActiveMenu("bank-soal")}
          />
        )}

        {activeMenu === "sesi-game" && (
          <SesiGameView
            defaultGrade={activeClass.name}
            initialBuilderRequest={sesiBuilderRequest}
            onOpenSmartboard={handleOpenSmartboard}
            onBackToBankSoal={() => setActiveMenu("bank-soal")}
            apiMode={API_MODE}
            apiClasses={apiClasses}
            apiQuizzes={apiQuizzes}
            onSaveSession={handleSaveSession}
          />
        )}

        {activeMenu === "kelas-siswa" && (
          <KelasSiswaView
            defaultClassName={activeClass.name}
            defaultSubject={currentUser?.subject || "Matematika"}
            apiMode={API_MODE}
            apiClasses={apiClasses}
            onClassesChanged={handleApiClassesChanged}
          />
        )}

        {activeMenu === "laporan" && (
          <LaporanView
            defaultClass={activeClass.name}
            apiMode={API_MODE}
            apiClasses={apiClasses}
          />
        )}

        {activeMenu === "pengaturan" && (
          <PengaturanView
            key={currentUser?.email || currentUser?.id || "local"}
            currentUser={currentUser}
            apiMode={API_MODE}
            onLogout={handleLogout}
            onUpdateProfile={(updated) => {
              setCurrentUser((prev) => {
                if (!prev) return prev;
                const nextProfile = {
                  ...prev,
                  name: updated.name,
                  email: updated.email,
                  subject: updated.subject ?? prev.subject,
                  school: updated.school ?? prev.school,
                  role: (updated.subject ?? prev.subject)
                    ? `Guru ${updated.subject ?? prev.subject}`
                    : prev.role,
                };
                if (API_MODE && localStorage.getItem(PROFILE_KEY)) {
                  localStorage.setItem(PROFILE_KEY, JSON.stringify(nextProfile));
                }
                return nextProfile;
              });
              showNotice("Profil guru berhasil disimpan.");
            }}
          />
        )}

        {activeMenu === "smartboard" && (
          <SmartboardView
            key={activeApiSession?.id || "demo"}
            currentUser={currentUser}
            sessions={sessions}
            history={sessionHistory}
            activeClass={activeClass}
            questions={activeApiSession?.questions || questions}
            activeGameSession={activeApiSession}
            apiMode={API_MODE}
            onOpenGame={() => setActiveMenu("territory-grid")}
            onCloseGame={() => setActiveMenu("sesi-game")}
          />
        )}

        {activeMenu === "territory-grid" && (
          <TerritoryGridView questions={questions} />
        )}

        {activeMenu === "mobile" && <MobilePreviewView questions={questions} />}
      </main>
    </div>
  );
}