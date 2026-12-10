import "dotenv/config";
import cors from "cors";
import express from "express";
import process from "node:process";
import authRoutes from "./routes/auth.routes.js";
import kuisRoutes from "./routes/kuis.routes.js";
import soalRoutes from "./routes/soal.routes.js";
import kelasRoutes from "./routes/kelas.routes.js";
import siswaRoutes from "./routes/siswa.routes.js";
import sesiRoutes from "./routes/sesi.routes.js";
import laporanRoutes from "./routes/laporan.routes.js";
import mobileRoutes from "./routes/mobile.routes.js";
import errorHandler from "./middleware/errorHandler.js";
import { fail, success } from "./utils/http.js";

const app = express();
const origins = (process.env.CORS_ORIGIN || "*").split(",").map((origin) => origin.trim());

app.use(cors({
  origin: origins.includes("*") ? "*" : origins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => success(res, { status: "ok", name: "GameEdu API" }));
app.use("/api/auth", authRoutes);
app.use("/api/kuis", kuisRoutes);
app.use("/api/soal", soalRoutes);
app.use("/api/kelas", kelasRoutes);
app.use("/api/siswa", siswaRoutes);
app.use("/api/sesi", sesiRoutes);
app.use("/api/laporan", laporanRoutes);
app.use("/api/mobile", mobileRoutes);
app.use((req, res) => fail(res, 404, "Endpoint tidak ditemukan"));
app.use(errorHandler);

export default app;
