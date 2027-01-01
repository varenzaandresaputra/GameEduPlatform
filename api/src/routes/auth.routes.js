import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import {
  confirmPairing,
  createGuruAccount,
  createPairing,
  listGuru,
  listPairing,
  listSmartboardSesi,
  loginGuru,
  registerGuru,
  removePairing,
  updatePasswordGuru,
  updateProfilGuru,
} from "../controllers/api.controller.js";

const router = Router();

router.post("/login", loginGuru);
router.post("/register", registerGuru);
router.get("/guru", authGuru, listGuru);
router.post("/guru", authGuru, createGuruAccount);
router.put("/profil", authGuru, updateProfilGuru);
router.put("/kata-sandi", authGuru, updatePasswordGuru);
router.post("/pairing/konfirmasi", confirmPairing);
router.get("/pairing", authGuru, listPairing);
router.post("/pairing", authGuru, createPairing);
router.delete("/pairing/:id", authGuru, removePairing);
router.get("/smartboard/sesi", listSmartboardSesi);

export default router;
