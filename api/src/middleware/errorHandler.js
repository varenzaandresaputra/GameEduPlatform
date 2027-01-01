import { fail } from "../utils/http.js";

export default function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
    return fail(res, 409, "Data dengan nilai tersebut sudah digunakan");
  }
  if (error.code === "23503") {
    return req.method === "DELETE"
      ? fail(res, 409, "Data masih digunakan dan tidak dapat dihapus")
      : fail(res, 400, "Referensi data tidak ditemukan");
  }
  if (error.code === "23514" || error.code === "22P02") {
    return fail(res, 400, "Format atau nilai data tidak valid");
  }
  if (error.code === "ER_NO_REFERENCED_ROW_2") return fail(res, 400, "Referensi data tidak ditemukan");
  if (error.code === "ER_ROW_IS_REFERENCED_2") return fail(res, 409, "Data masih digunakan dan tidak dapat dihapus");
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  return fail(res, status, status >= 500 ? "Terjadi kesalahan pada server" : error.message);
}
