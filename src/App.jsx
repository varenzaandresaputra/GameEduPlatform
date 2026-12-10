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
  const isStudentRoute = new URLSearchParams(window.location.search).get("mode") === "siswa";
  const [loginRole, setLoginRole] = useState(() => (
    isStudentRoute ? "siswa" : getSavedProfile() ? "guru" : null
  ));

  if (!loginRole) return <RoleSelectionView onSelectRole={setLoginRole} />;
  if (loginRole === "siswa") {
    return <StudentGameView onBackToRoleSelection={() => setLoginRole(null)} />;
  }
  return <TeacherApp onBackToRoleSelection={() => setLoginRole(null)} />;
}

function TeacherApp({ onBackToRoleSelection }) {
  const [currentUser, setCurrentUser] = useState(getSavedProfile);
  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [sessions] = useState(initialSessions);
  const [apiClasses, setApiClasses] = useState([]);
  const [apiQuizzes, setApiQuizzes] = useState([]);
  const [apiLoading, setApiLoading] = useState(
    () => API_MODE && Boolean(getSavedProfile()),
  );
  const [activeApiSession, setActiveApiSession] = useState(null);
  const [questions, setQuestions] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : initialQuestions;
    } catch {
      return initialQuestions;
    }
  });
  const [notice, setNotice] = useState("");

  const activeClass = {
    name: currentUser?.className || "XII MIPA 1",
    students: apiClasses.find((item) => item.nama === currentUser?.className)?.jumlah_siswa || 30,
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
      saveApiToken(result.token, profile.rememberSession);
      const signedInProfile = {
        id: result.guru.id,
        name: result.guru.nama,
        email: result.guru.email,
        role: "Pendidik / Tutor",
        className: "XII MIPA 1",
      };
      setCurrentUser(signedInProfile);
      if (profile.rememberSession) {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(signedInProfile));
      } else {
        localStorage.removeItem(PROFILE_KEY);
      }
      setActiveMenu("dashboard");
      showNotice(`Selamat datang, ${signedInProfile.name}.`);
      return;
    }
    setCurrentUser(profile);
    setActiveMenu("dashboard");
    showNotice(`Selamat datang, ${profile.name} (${profile.role}).`);
  };

  const handleLogout = () => {
    if (API_MODE) {
      clearApiToken();
      localStorage.removeItem(PROFILE_KEY);
      setApiClasses([]);
      setApiQuizzes([]);
    }
    setCurrentUser(null);
    setActiveMenu("dashboard");
  };

  const handleAddQuestion = async (newQuestion) => {
    if (API_MODE) {
      if (!apiQuizzes.length) throw new Error("Buat kuis terlebih dahulu sebelum menambahkan soal.");
      const bab = newQuestion.chapter.toLowerCase();
      const quiz = apiQuizzes.find((item) =>
        [item.bab, item.judul].some((value) => value && bab.includes(value.toLowerCase()))
      ) || apiQuizzes[0];
      const created = await apiRequest("/soal", {
        method: "POST",
        body: toApiQuestion(newQuestion, quiz.id),
      });
      setQuestions((prev) => [toFrontendQuestion(created, quiz), ...prev]);
      setActiveMenu("bank-soal");
      showNotice("Soal baru berhasil disimpan ke database GameEdu.");
      return;
    }
    setQuestions((prev) => [newQuestion, ...prev]);
    setActiveMenu("bank-soal");
    showNotice("Soal baru berhasil ditambahkan ke Bank soal.");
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
      title: saved.nama,
      chapter: quiz.judul,
      grade: kelas.nama,
      kodeRoom: saved.kode_room,
      template: session.template,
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
            questions={questions}
            questionsCount={questions.length}
            hotsPercent={hotsPercent}
            onGoBankSoal={() => setActiveMenu("bank-soal")}
            onGoTambahSoal={() => setActiveMenu("tambah-soal")}
            onOpenMode={(modeMenu) => setActiveMenu(modeMenu)}
          />
        )}

        {activeMenu === "bank-soal" && (
          <BankSoalView
            questions={questions}
            onGoTambahSoal={() => setActiveMenu("tambah-soal")}
            onDeleteQuestion={handleDeleteQuestion}
            onResetDefault={API_MODE ? undefined : handleResetDefault}
            apiMode={API_MODE}
          />
        )}

        {activeMenu === "tambah-soal" && (
          <TambahSoalForm
            onAddQuestion={handleAddQuestion}
            onCancel={() => setActiveMenu("bank-soal")}
          />
        )}

        {activeMenu === "sesi-game" && (
          <SesiGameView
            defaultGrade={activeClass.name}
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
            currentUser={currentUser}
            onUpdateProfile={(updated) => {
              setCurrentUser((prev) =>
                prev ? { ...prev, name: updated.name, email: updated.email } : prev
              );
              showNotice("Profil guru berhasil disimpan.");
            }}
          />
        )}

        {activeMenu === "smartboard" && (
          <SmartboardView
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