import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import { laporanKelas } from "../controllers/api.controller.js";

const router = Router();

router.get("/kelas/:id", authGuru, laporanKelas);

export default router;
