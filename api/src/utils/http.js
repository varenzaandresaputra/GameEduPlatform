export function success(res, data, pesan = "Berhasil", status = 200) {
  return res.status(status).json({ data, pesan });
}

export function fail(res, status, pesan) {
  return res.status(status).json({ data: null, pesan });
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function requiredText(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    const error = new Error(`${label} wajib diisi`);
    error.status = 400;
    throw error;
  }
  return value.trim();
}

export function isPositiveId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0;
}
