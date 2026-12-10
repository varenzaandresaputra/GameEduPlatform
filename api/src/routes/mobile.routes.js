import { Router } from "express";
import authSiswa from "../middleware/authSiswa.js";
import { mobile } from "../controllers/api.controller.js";

const router = Router();

router.post("/masuk", mobile.masuk);
router.use(authSiswa);
router.get("/beranda", mobile.beranda);
router.post("/sesi/gabung", mobile.gabungSesi);
router.get("/sesi/:kodeRoom/soal", mobile.soalSesi);
router.get("/latihan", mobile.latihan);
router.post("/latihan/:kuisId/mulai", mobile.mulaiLatihan);
router.post("/latihan/percobaan/:id/jawab", mobile.jawab);
router.get("/latihan/percobaan/:id/hasil", mobile.hasil);
router.get("/peringkat", mobile.peringkat);

export default router;
