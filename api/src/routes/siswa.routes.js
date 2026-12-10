import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import { readSiswa } from "../controllers/api.controller.js";

const router = Router();

router.get("/:id", authGuru, readSiswa);

export default router;
