import { io } from "socket.io-client";

function resolveApiUrl(rawUrl) {
  const cleaned = rawUrl?.trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  if (typeof window === "undefined") return cleaned;
  try {
    const parsed = new URL(cleaned);
    const currentHost = window.location.hostname;
    if (
      ["localhost", "127.0.0.1"].includes(parsed.hostname)
      && currentHost
      && !["localhost", "127.0.0.1"].includes(currentHost)
    ) {
      parsed.hostname = currentHost;
      return parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    return cleaned;
  }
  return cleaned;
}

const API_URL = resolveApiUrl(import.meta.env.VITE_API_URL);
const API_ROOT = API_URL ? `${API_URL}/api` : "";
const TOKEN_KEY = "gameedu_api_token";
let memoryToken = localStorage.getItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function isApiConfigured() {
  return Boolean(API_ROOT);
}

export function getApiToken() {
  return memoryToken;
}

export function saveApiToken(token, remember = true) {
  memoryToken = token;
  if (remember) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function clearApiToken() {
  memoryToken = null;
  localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest(path, { method = "GET", body, token = getApiToken() } = {}) {
  if (!API_ROOT) throw new ApiError("VITE_API_URL belum dikonfigurasi.", 0);

  let response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("API GameEdu tidak dapat dihubungi. Periksa server dan koneksi jaringan.", 0);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new ApiError("API mengirim respons yang tidak dapat dibaca.", response.status);
  }
  if (!response.ok) throw new ApiError(result.pesan || "Permintaan API gagal.", response.status);
  return result.data;
}

export async function loginGuru(email, password) {
  return apiRequest("/auth/login", { method: "POST", body: { email, password }, token: null });
}

export async function registerGuru({ nama, email, password, mapel, sekolah }) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: { nama, email, password, mapel, sekolah },
    token: null,
  });
}

export async function listGuru() {
  return apiRequest("/auth/guru");
}

export async function createGuruAccount({ nama, email, password, mapel, sekolah }) {
  return apiRequest("/auth/guru", {
    method: "POST",
    body: { nama, email, password, mapel, sekolah },
  });
}

export async function updateProfilGuru({ nama, email, mapel, sekolah }) {
  return apiRequest("/auth/profil", {
    method: "PUT",
    body: { nama, email, mapel, sekolah },
  });
}

export async function updatePasswordGuru(password) {
  return apiRequest("/auth/kata-sandi", {
    method: "PUT",
    body: { password },
  });
}

export async function listPairingSmartboards() {
  return apiRequest("/auth/pairing");
}

export async function createPairingSmartboard(nama) {
  return apiRequest("/auth/pairing", {
    method: "POST",
    body: { nama },
  });
}

export async function deletePairingSmartboard(id) {
  return apiRequest(`/auth/pairing/${id}`, {
    method: "DELETE",
  });
}

export async function confirmSmartboardPairing(kodePairing) {
  return apiRequest("/auth/pairing/konfirmasi", {
    method: "POST",
    body: { kodePairing },
    token: null,
  });
}

export async function fetchSmartboardSessions(smartboardToken) {
  return apiRequest("/auth/smartboard/sesi", {
    token: smartboardToken,
  });
}

export function getAppShareUrl(mode = "siswa") {
  if (typeof window === "undefined") return "";
  const base = import.meta.env.BASE_URL || "/";
  return `${window.location.origin}${base}?mode=${mode}`;
}

export async function loadTeacherWorkspace() {
  const [quizzes, classes] = await Promise.all([
    apiRequest("/kuis"),
    apiRequest("/kelas"),
  ]);
  const details = await Promise.all(quizzes.map((quiz) => apiRequest(`/kuis/${quiz.id}`)));
  return {
    quizzes: details,
    classes,
    questions: details.flatMap((quiz) => quiz.soal.map((question) => toFrontendQuestion(question, quiz))),
  };
}

export function toFrontendQuestion(question, quiz) {
  const options = Object.fromEntries((question.opsi || []).map((option) => [option.huruf, option.teks]));
  const answer = (question.opsi || []).find((option) => option.isKunci)?.huruf || "A";
  return {
    id: question.id,
    kuisId: question.kuis_id || question.kuisId || quiz.id,
    subject: quiz.mapel,
    chapter: [quiz.bab, quiz.judul].filter(Boolean).join(" "),
    type: question.tipe === "isian" ? "Isian singkat" : question.tipe === "benar_salah" ? "Benar / Salah" : "Pilihan ganda",
    bloom: question.bloom,
    difficulty: question.kesulitan.charAt(0).toUpperCase() + question.kesulitan.slice(1),
    duration: question.durasi_detik,
    question: question.teks,
    options,
    answer,
    explanation: question.pembahasan || "",
  };
}

export function toApiQuestion(question, kuisId) {
  const isShortAnswer = question.type === "Isian singkat";
  const options = isShortAnswer
    ? [{ huruf: "A", teks: question.options[question.answer], isKunci: true }]
    : Object.entries(question.options).map(([huruf, teks]) => ({
        huruf,
        teks,
        isKunci: huruf === question.answer,
      }));
  return {
    kuisId,
    tipe: isShortAnswer ? "isian" : question.type === "Benar / Salah" ? "benar_salah" : "pilihan_ganda",
    teks: question.question,
    bloom: question.bloom,
    kesulitan: question.difficulty.toLowerCase(),
    durasiDetik: question.duration,
    pembahasan: question.explanation,
    opsi: options,
  };
}

export function connectRealtime(token = getApiToken()) {
  if (!API_URL) throw new ApiError("VITE_API_URL belum dikonfigurasi.", 0);
  return io(API_URL, { auth: { token }, transports: ["websocket", "polling"] });
}

export function apiBaseUrl() {
  return API_URL;
}
