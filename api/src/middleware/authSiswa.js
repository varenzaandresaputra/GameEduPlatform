import jwt from "jsonwebtoken";
import process from "node:process";
import { fail } from "../utils/http.js";

export default function authSiswa(req, res, next) {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return fail(res, 401, "Token siswa diperlukan");

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "siswa") return fail(res, 403, "Akses khusus siswa");
    req.siswa = { id: payload.sub, kelasId: payload.kelasId };
    return next();
  } catch {
    return fail(res, 401, "Token tidak valid atau kedaluwarsa");
  }
}
