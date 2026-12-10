import jwt from "jsonwebtoken";
import process from "node:process";
import { fail } from "../utils/http.js";

export default function authGuru(req, res, next) {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return fail(res, 401, "Token guru diperlukan");

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "guru") return fail(res, 403, "Akses khusus guru");
    req.guru = { id: payload.sub, nama: payload.nama };
    return next();
  } catch {
    return fail(res, 401, "Token tidak valid atau kedaluwarsa");
  }
}
