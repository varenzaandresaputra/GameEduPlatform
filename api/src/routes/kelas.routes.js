import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import {
  listKelas, createKelas, updateKelas, removeKelas,
  listSiswa, createSiswa, updateSiswa, removeSiswa,
} from "../controllers/api.controller.js";

const router = Router();

router.use(authGuru);
router.get("/", listKelas);
router.post("/", createKelas);
router.put("/:id", updateKelas);
router.delete("/:id", removeKelas);
router.get("/:kelasId/siswa", listSiswa);
router.post("/:kelasId/siswa", createSiswa);
router.put("/:kelasId/siswa/:siswaId", updateSiswa);
router.delete("/:kelasId/siswa/:siswaId", removeSiswa);

export default router;
