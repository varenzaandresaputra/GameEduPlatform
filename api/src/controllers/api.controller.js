import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomInt } from "node:crypto";
import process from "node:process";
import * as Auth from "../models/auth.model.js";
import * as Kuis from "../models/kuis.model.js";
import * as Kelas from "../models/kelas.model.js";
import * as Sesi from "../models/sesi.model.js";
import * as Mobile from "../models/mobile.model.js";
import * as Laporan from "../models/laporan.model.js";
import { query } from "../config/db.js";
import { asyncHandler, fail, requiredText, success } from "../utils/http.js";

const enums = {
  tipe: ["pilihan_ganda", "benar_salah", "isian"],
  bloom: ["C1", "C2", "C3", "C4", "C5", "C6"],
  kesulitan: ["mudah", "sedang", "sulit"],
  statusKuis: ["draf", "siap"],
  template: ["speed_clash", "rebut_sawah"],
  mode: ["latihan", "arena"],
  statusSesi: ["draf", "terjadwal", "berlangsung", "selesai"],
  tim: ["A", "B", "C", "D"],
};

function assertEnum(value, values, label) {
  if (value !== undefined && !values.includes(value)) {
    const error = new Error(`${label} tidak valid`);
    error.status = 400;
    throw error;
  }
}

function validateSoal(body, isUpdate = false) {
  if (!isUpdate || Object.hasOwn(body, "teks")) requiredText(body.teks, "Teks soal");
  assertEnum(body.tipe, enums.tipe, "Tipe soal");
  assertEnum(body.bloom, enums.bloom, "Level Bloom");
  assertEnum(body.kesulitan, enums.kesulitan, "Tingkat kesulitan");
  const needsOptions = !isUpdate || Object.hasOwn(body, "opsi") || Object.hasOwn(body, "tipe");
  if (needsOptions) {
    const isShortAnswer = (body.tipe || "pilihan_ganda") === "isian";
    const minOptions = isShortAnswer ? 1 : 2;
    if (!Array.isArray(body.opsi) || body.opsi.length < minOptions) {
      const error = new Error(isShortAnswer
        ? "Soal isian harus memiliki satu opsi kunci sebagai jawaban benar"
        : "Soal pilihan harus memiliki minimal dua opsi");
      error.status = 400;
      throw error;
    }
    if (body.opsi.filter((option) => option.isKunci === true).length !== 1) {
      const error = new Error("Harus ada tepat satu kunci jawaban");
      error.status = 400;
      throw error;
    }
    const letters = new Set();
    for (const option of body.opsi) {
      if (!/^[A-D]$/.test(option.huruf || "") || letters.has(option.huruf)
        || (isShortAnswer && option.huruf !== "A")) {
        const error = new Error("Huruf opsi harus unik dan berada pada rentang A-D");
        error.status = 400;
        throw error;
      }
      letters.add(option.huruf);
      requiredText(option.teks, "Teks opsi");
    }
  }
}

function guruToken(guru) {
  return jwt.sign({ role: "guru", nama: guru.nama }, process.env.JWT_SECRET, {
    subject: String(guru.id),
    expiresIn: "12h",
  });
}

function validateNewGuru(body) {
  const nama = requiredText(body.nama, "Nama lengkap");
  const email = requiredText(body.email, "Email").toLowerCase();
  const password = requiredText(body.password, "Kata sandi");
  if (password.length < 6) {
    const error = new Error("Kata sandi minimal 6 karakter");
    error.status = 400;
    throw error;
  }
  const mapel = typeof body.mapel === "string" && body.mapel.trim() ? body.mapel.trim() : null;
  const sekolah = typeof body.sekolah === "string" && body.sekolah.trim() ? body.sekolah.trim() : null;
  return { nama, email, password, mapel, sekolah };
}

const loginGuru = asyncHandler(async (req, res) => {
  const email = requiredText(req.body.email, "Email").toLowerCase();
  const password = requiredText(req.body.password, "Kata sandi");
  const guru = await Auth.findGuruByEmail(email);
  if (!guru || !(await bcrypt.compare(password, guru.password_hash))) {
    return fail(res, 401, "Email atau kata sandi salah");
  }
  const profile = await Auth.getGuruById(guru.id);
  return success(res, { token: guruToken(profile), guru: profile }, "Berhasil masuk");
});

const registerGuru = asyncHandler(async (req, res) => {
  const { nama, email, password, mapel, sekolah } = validateNewGuru(req.body);
  if (await Auth.findGuruByEmail(email)) {
    return fail(res, 409, "Email guru sudah terdaftar");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const profile = await Auth.createGuru({ nama, email, passwordHash, mapel, sekolah });
  return success(res, { token: guruToken(profile), guru: profile }, "Akun guru berhasil dibuat", 201);
});

const listGuru = asyncHandler(async (req, res) => success(res, await Auth.listGuru()));

const createGuruAccount = asyncHandler(async (req, res) => {
  const { nama, email, password, mapel, sekolah } = validateNewGuru(req.body);
  if (await Auth.findGuruByEmail(email)) {
    return fail(res, 409, "Email guru sudah terdaftar");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const profile = await Auth.createGuru({ nama, email, passwordHash, mapel, sekolah });
  return success(res, { guru: profile }, "Data guru berhasil ditambahkan", 201);
});

const updateProfilGuru = asyncHandler(async (req, res) => {
  const updates = {};
  if (Object.hasOwn(req.body, "nama")) updates.nama = requiredText(req.body.nama, "Nama lengkap");
  if (Object.hasOwn(req.body, "email")) {
    const email = requiredText(req.body.email, "Email").toLowerCase();
    const existing = await Auth.findGuruByEmail(email);
    if (existing && Number(existing.id) !== Number(req.guru.id)) {
      return fail(res, 409, "Email sudah digunakan guru lain");
    }
    updates.email = email;
  }
  if (Object.hasOwn(req.body, "mapel")) {
    updates.mapel = typeof req.body.mapel === "string" && req.body.mapel.trim() ? req.body.mapel.trim() : null;
  }
  if (Object.hasOwn(req.body, "sekolah")) {
    updates.sekolah = typeof req.body.sekolah === "string" && req.body.sekolah.trim() ? req.body.sekolah.trim() : null;
  }
  const profile = await Auth.updateGuru(req.guru.id, updates);
  return success(res, profile, "Profil guru berhasil diperbarui");
});

const updatePasswordGuru = asyncHandler(async (req, res) => {
  const password = requiredText(req.body.password, "Kata sandi baru");
  if (password.length < 6) {
    return fail(res, 400, "Kata sandi minimal 6 karakter");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await Auth.updateGuruPassword(req.guru.id, passwordHash);
  return success(res, { updated: true }, "Kata sandi berhasil diperbarui");
});

const createPairing = asyncHandler(async (req, res) => {
  const nama = requiredText(req.body.nama, "Nama smartboard");
  const smartboard = await Auth.saveSmartboard(req.guru.id, nama, String(randomInt(100000, 1000000)));
  return success(res, smartboard, "Kode pairing dibuat", 201);
});

const listPairing = asyncHandler(async (req, res) =>
  success(res, await Auth.listSmartboardsByGuru(req.guru.id)));

const removePairing = asyncHandler(async (req, res) => {
  const deleted = await Auth.deleteSmartboard(req.guru.id, req.params.id);
  return deleted
    ? success(res, { id: Number(req.params.id) }, "Smartboard diputuskan")
    : fail(res, 404, "Smartboard tidak ditemukan");
});

const listSmartboardSesi = asyncHandler(async (req, res) => {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return fail(res, 401, "Token smartboard diperlukan");
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return fail(res, 401, "Token smartboard tidak valid atau kedaluwarsa");
  }
  if (payload.role !== "smartboard" || !payload.guruId) {
    return fail(res, 403, "Akses khusus smartboard");
  }
  await Auth.touchSmartboard(payload.sub);
  const sesi = await Sesi.listSesi(payload.guruId);
  return success(res, sesi);
});

const confirmPairing = asyncHandler(async (req, res) => {
  const kodePairing = requiredText(req.body.kodePairing, "Kode pairing");
  const smartboard = await Auth.getSmartboardByPairing(kodePairing);
  if (!smartboard) return fail(res, 404, "Kode pairing tidak ditemukan");
  await Auth.touchSmartboard(smartboard.id);
  const token = jwt.sign(
    { role: "smartboard", guruId: smartboard.guru_id },
    process.env.JWT_SECRET,
    { subject: String(smartboard.id), expiresIn: "12h" },
  );
  return success(
    res,
    { token, smartboard: { id: smartboard.id, nama: smartboard.nama } },
    "Smartboard berhasil dipasangkan",
  );
});

const listKuis = asyncHandler(async (req, res) => success(res, await Kuis.listKuis(req.guru.id)));

const createKuis = asyncHandler(async (req, res) => {
  const judul = requiredText(req.body.judul, "Judul kuis");
  const mapel = requiredText(req.body.mapel, "Mata pelajaran");
  assertEnum(req.body.status, enums.statusKuis, "Status kuis");
  return success(
    res,
    await Kuis.createKuis(req.guru.id, { ...req.body, judul, mapel }),
    "Kuis berhasil dibuat",
    201,
  );
});

const readKuis = asyncHandler(async (req, res) => {
  const kuis = await Kuis.getKuis(req.guru.id, req.params.id);
  return kuis ? success(res, kuis) : fail(res, 404, "Kuis tidak ditemukan");
});

const updateKuis = asyncHandler(async (req, res) => {
  if (Object.hasOwn(req.body, "judul")) requiredText(req.body.judul, "Judul kuis");
  if (Object.hasOwn(req.body, "mapel")) requiredText(req.body.mapel, "Mata pelajaran");
  assertEnum(req.body.status, enums.statusKuis, "Status kuis");
  const kuis = await Kuis.updateKuis(req.guru.id, req.params.id, req.body);
  return kuis ? success(res, kuis, "Kuis berhasil diperbarui") : fail(res, 404, "Kuis tidak ditemukan");
});

const removeKuis = asyncHandler(async (req, res) => {
  const deleted = await Kuis.deleteKuis(req.guru.id, req.params.id);
  return deleted ? success(res, { id: Number(req.params.id) }, "Kuis berhasil dihapus") : fail(res, 404, "Kuis tidak ditemukan");
});

const createSoal = asyncHandler(async (req, res) => {
  const kuisId = req.params.kuisId || req.body.kuisId;
  if (!/^\d+$/.test(String(kuisId || "")) || Number(kuisId) < 1) {
    return fail(res, 400, "kuisId wajib berupa ID positif");
  }
  validateSoal(req.body);
  const id = await Kuis.createSoal(req.guru.id, Number(kuisId), req.body);
  if (!id) return fail(res, 404, "Kuis tidak ditemukan");
  const kuis = await Kuis.getKuis(req.guru.id, Number(kuisId));
  const soal = kuis.soal.find((item) => item.id === id);
  return success(res, soal, "Soal tersimpan", 201);
});

const updateSoal = asyncHandler(async (req, res) => {
  if (req.body.opsi || req.body.teks) validateSoal(req.body, true);
  assertEnum(req.body.tipe, enums.tipe, "Tipe soal");
  assertEnum(req.body.bloom, enums.bloom, "Level Bloom");
  assertEnum(req.body.kesulitan, enums.kesulitan, "Tingkat kesulitan");
  const updated = await Kuis.updateSoal(req.guru.id, req.params.id, req.body);
  return updated ? success(res, { id: Number(req.params.id) }, "Soal berhasil diperbarui") : fail(res, 404, "Soal tidak ditemukan");
});

const removeSoal = asyncHandler(async (req, res) => {
  const deleted = await Kuis.deleteSoal(req.guru.id, req.params.id);
  return deleted ? success(res, { id: Number(req.params.id) }, "Soal berhasil dihapus") : fail(res, 404, "Soal tidak ditemukan");
});

const listKelas = asyncHandler(async (req, res) => success(res, await Kelas.listKelas(req.guru.id)));

const createKelas = asyncHandler(async (req, res) => {
  const nama = requiredText(req.body.nama, "Nama kelas");
  const tahunAjaran = requiredText(req.body.tahunAjaran, "Tahun ajaran");
  return success(res, await Kelas.createKelas(req.guru.id, { ...req.body, nama, tahunAjaran }), "Kelas berhasil dibuat", 201);
});

const updateKelas = asyncHandler(async (req, res) => {
  if (Object.hasOwn(req.body, "nama")) requiredText(req.body.nama, "Nama kelas");
  if (Object.hasOwn(req.body, "tahunAjaran")) requiredText(req.body.tahunAjaran, "Tahun ajaran");
  const kelas = await Kelas.updateKelas(req.guru.id, req.params.id, req.body);
  return kelas ? success(res, kelas, "Kelas berhasil diperbarui") : fail(res, 404, "Kelas tidak ditemukan");
});

const removeKelas = asyncHandler(async (req, res) => {
  const deleted = await Kelas.deleteKelas(req.guru.id, req.params.id);
  return deleted ? success(res, { id: Number(req.params.id) }, "Kelas berhasil dihapus") : fail(res, 404, "Kelas tidak ditemukan");
});

const listSiswa = asyncHandler(async (req, res) => {
  const siswa = await Kelas.listSiswa(req.guru.id, req.params.kelasId);
  const kelas = await Kelas.listKelas(req.guru.id);
  if (!kelas.some((item) => item.id === Number(req.params.kelasId))) return fail(res, 404, "Kelas tidak ditemukan");
  return success(res, siswa);
});

const createSiswa = asyncHandler(async (req, res) => {
  const nama = requiredText(req.body.nama, "Nama siswa");
  const nis = requiredText(req.body.nis, "NIS");
  assertEnum(req.body.timDefault, enums.tim, "Tim");
  const siswa = await Kelas.createSiswa(req.guru.id, req.params.kelasId, { ...req.body, nama, nis });
  return siswa ? success(res, siswa, "Siswa berhasil ditambahkan", 201) : fail(res, 404, "Kelas tidak ditemukan");
});

const updateSiswa = asyncHandler(async (req, res) => {
  if (Object.hasOwn(req.body, "nama")) requiredText(req.body.nama, "Nama siswa");
  if (Object.hasOwn(req.body, "nis")) requiredText(req.body.nis, "NIS");
  assertEnum(req.body.timDefault, enums.tim, "Tim");
  const siswa = await Kelas.updateSiswa(req.guru.id, req.params.kelasId, req.params.siswaId, req.body);
  return siswa ? success(res, siswa, "Data siswa berhasil diperbarui") : fail(res, 404, "Siswa tidak ditemukan");
});

const removeSiswa = asyncHandler(async (req, res) => {
  const deleted = await Kelas.deleteSiswa(req.guru.id, req.params.kelasId, req.params.siswaId);
  return deleted ? success(res, { id: Number(req.params.siswaId) }, "Siswa berhasil dihapus") : fail(res, 404, "Siswa tidak ditemukan");
});

const readSiswa = asyncHandler(async (req, res) => {
  const siswa = await Kelas.getSiswa(req.guru.id, req.params.id);
  if (!siswa) return fail(res, 404, "Siswa tidak ditemukan");
  const riwayat = await query(
    `SELECT se.id, se.nama, se.status, ps.poin, ps.tim
     FROM peserta_sesi ps JOIN sesi se ON se.id = ps.sesi_id
     WHERE ps.siswa_id = $1 ORDER BY se.created_at DESC`,
    [siswa.id],
  );
  return success(res, { ...siswa, sesi: riwayat });
});

const listSesi = asyncHandler(async (req, res) => success(res, await Sesi.listSesi(req.guru.id, req.query.status)));

const createSesi = asyncHandler(async (req, res) => {
  const nama = requiredText(req.body.nama, "Nama sesi");
  if (!/^\d+$/.test(String(req.body.kuisId || "")) || !/^\d+$/.test(String(req.body.kelasId || ""))) {
    return fail(res, 400, "kuisId dan kelasId wajib berupa ID positif");
  }
  assertEnum(req.body.template, enums.template, "Template sesi");
  assertEnum(req.body.mode, enums.mode, "Mode sesi");
  assertEnum(req.body.status, enums.statusSesi, "Status sesi");
  const ownedQuiz = await Kuis.getKuis(req.guru.id, req.body.kuisId, false);
  const ownedClass = (await Kelas.listKelas(req.guru.id)).some((item) => item.id === Number(req.body.kelasId));
  if (!ownedQuiz || !ownedClass) return fail(res, 404, "Kuis atau kelas tidak ditemukan");
  return success(res, await Sesi.createSesi(req.guru.id, { ...req.body, nama }), "Sesi berhasil dibuat", 201);
});

const readSesi = asyncHandler(async (req, res) => {
  const sesi = await Sesi.getSesi(req.guru.id, req.params.id);
  return sesi ? success(res, sesi) : fail(res, 404, "Sesi tidak ditemukan");
});

const listSessionAttempts = asyncHandler(async (req, res) => {
  const attempts = await Sesi.listSessionAttempts(req.guru.id, req.params.id);
  return attempts ? success(res, attempts) : fail(res, 404, "Sesi tidak ditemukan");
});

const updateSesi = asyncHandler(async (req, res) => {
  if (Object.hasOwn(req.body, "nama")) requiredText(req.body.nama, "Nama sesi");
  assertEnum(req.body.template, enums.template, "Template sesi");
  assertEnum(req.body.mode, enums.mode, "Mode sesi");
  assertEnum(req.body.status, enums.statusSesi, "Status sesi");
  if (req.body.kuisId && !(await Kuis.getKuis(req.guru.id, req.body.kuisId, false))) {
    return fail(res, 404, "Kuis tidak ditemukan");
  }
  if (req.body.kelasId && !(await Kelas.listKelas(req.guru.id)).some((item) => item.id === Number(req.body.kelasId))) {
    return fail(res, 404, "Kelas tidak ditemukan");
  }
  const sesi = await Sesi.updateSesi(req.guru.id, req.params.id, req.body);
  return sesi ? success(res, sesi, "Sesi berhasil diperbarui") : fail(res, 404, "Sesi tidak ditemukan");
});

const removeSesi = asyncHandler(async (req, res) => {
  const deleted = await Sesi.deleteSesi(req.guru.id, req.params.id);
  return deleted ? success(res, { id: Number(req.params.id) }, "Sesi berhasil dihapus") : fail(res, 404, "Sesi tidak ditemukan");
});

const laporanKelas = asyncHandler(async (req, res) => {
  const laporan = await Laporan.laporanKelas(req.guru.id, req.params.id);
  return laporan ? success(res, laporan) : fail(res, 404, "Kelas tidak ditemukan");
});

const mobileMasuk = asyncHandler(async (req, res) => {
  const kodeKelas = requiredText(req.body.kodeKelas, "Kode kelas").toUpperCase();
  const nis = requiredText(req.body.nis, "NIS");
  const siswa = await Mobile.findSiswaByKelasDanNis(kodeKelas, nis);
  if (!siswa) return fail(res, 404, "Kode kelas atau NIS tidak ditemukan");
  await Mobile.updateLoginTerakhir(siswa.id);
  const token = jwt.sign(
    { role: "siswa", kelasId: siswa.kelas_id },
    process.env.JWT_SECRET,
    { subject: String(siswa.id), expiresIn: "30d" },
  );
  return success(res, {
    token,
    siswa: { id: siswa.id, nama: siswa.nama, kelas: siswa.nama_kelas, tim: siswa.tim_default },
  }, "Berhasil masuk");
});

const mobileBeranda = asyncHandler(async (req, res) =>
  success(res, await Mobile.getBeranda(req.siswa.id, req.siswa.kelasId)));

const mobileLatihan = asyncHandler(async (req, res) =>
  success(res, await Mobile.listLatihan(req.siswa.kelasId)));

const mobileMulaiLatihan = asyncHandler(async (req, res) => {
  const kuisId = Number(req.params.kuisId);
  if (!Number.isInteger(kuisId) || kuisId < 1 || !(await Mobile.ownsPublishedKuis(kuisId, req.siswa.kelasId))) {
    return fail(res, 404, "Kuis tidak ditemukan atau belum tersedia untuk kelas ini");
  }
  const latihan = await Mobile.startLatihan(req.siswa.id, kuisId);
  const soal = await Kuis.getSoalUntukSiswa(kuisId);
  return success(res, { latihan, soal }, "Latihan dimulai", 201);
});

const mobileJawab = asyncHandler(async (req, res) => {
  if (!/^\d+$/.test(String(req.body.soalId || ""))) return fail(res, 400, "soalId wajib diisi");
  if (req.body.opsiId === undefined && req.body.isian === undefined) {
    return fail(res, 400, "opsiId atau isian wajib diisi");
  }
  assertEnum(req.body.yakin, ["ragu", "cukup", "yakin"], "Tingkat keyakinan");
  const result = await Mobile.saveLatihanAnswer(req.siswa.id, req.params.id, req.body);
  return result ? success(res, result, "Jawaban tersimpan", 201) : fail(res, 404, "Latihan tidak ditemukan atau sudah selesai");
});

const mobileHasil = asyncHandler(async (req, res) => {
  const latihan = await Mobile.getLatihan(req.siswa.id, req.params.id);
  if (!latihan) return fail(res, 404, "Latihan tidak ditemukan");
  if (!latihan.selesai_at) await Mobile.finishLatihan(req.siswa.id, req.params.id);
  const hasil = await Mobile.getHasilLatihan(req.siswa.id, req.params.id);
  return success(res, hasil);
});

const mobilePeringkat = asyncHandler(async (req, res) => {
  const period = req.query.periode || "minggu";
  assertEnum(period, ["minggu", "bulan", "semua"], "Periode");
  return success(res, await Mobile.getPeringkat(req.siswa.kelasId, period));
});

const mobileGabungSesi = asyncHandler(async (req, res) => {
  const kodeRoom = requiredText(req.body.kodeRoom, "Kode room");
  const peserta = await Sesi.joinSesi(req.siswa.kelasId, req.siswa.id, kodeRoom);
  return peserta ? success(res, peserta, "Berhasil bergabung dengan sesi", 201) : fail(res, 404, "Sesi tidak ditemukan atau belum dibuka");
});

const mobileSoalSesi = asyncHandler(async (req, res) => {
  const [sesi] = await query(
    `SELECT se.id, se.kuis_id, se.kode_room, se.status
     FROM sesi se JOIN peserta_sesi ps ON ps.sesi_id = se.id
     WHERE se.kode_room = ? AND ps.siswa_id = ? AND se.status IN ('berlangsung', 'terjadwal')`,
    [req.params.kodeRoom, req.siswa.id],
  );
  if (!sesi) return fail(res, 404, "Sesi tidak ditemukan atau siswa belum bergabung");
  return success(res, {
    sesi: { id: sesi.id, kodeRoom: sesi.kode_room, status: sesi.status },
    soal: await Kuis.getSoalUntukSiswa(sesi.kuis_id),
  });
});

const mobile = {
  masuk: mobileMasuk,
  beranda: mobileBeranda,
  latihan: mobileLatihan,
  mulaiLatihan: mobileMulaiLatihan,
  jawab: mobileJawab,
  hasil: mobileHasil,
  peringkat: mobilePeringkat,
  gabungSesi: mobileGabungSesi,
  soalSesi: mobileSoalSesi,
};

export {
  loginGuru, registerGuru, listGuru, createGuruAccount, updateProfilGuru, updatePasswordGuru,
  createPairing, listPairing, removePairing, confirmPairing, listSmartboardSesi,
  listKuis, createKuis, readKuis, updateKuis, removeKuis,
  createSoal, updateSoal, removeSoal,
  listKelas, createKelas, updateKelas, removeKelas,
  listSiswa, createSiswa, updateSiswa, removeSiswa, readSiswa,
  listSesi, createSesi, readSesi, listSessionAttempts, updateSesi, removeSesi,
  laporanKelas, mobile,
};
