import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import {
  createKuis, listKuis, readKuis, updateKuis, removeKuis, createSoal,
} from "../controllers/api.controller.js";

const router = Router();

router.use(authGuru);
router.get("/", listKuis);
router.post("/", createKuis);
router.get("/:id", readKuis);
router.put("/:id", updateKuis);
router.delete("/:id", removeKuis);
router.post("/:kuisId/soal", createSoal);

export default router;
