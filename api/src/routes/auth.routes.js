import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import { confirmPairing, createPairing, loginGuru } from "../controllers/api.controller.js";

const router = Router();

router.post("/login", loginGuru);
router.post("/pairing/konfirmasi", confirmPairing);
router.post("/pairing", authGuru, createPairing);

export default router;
