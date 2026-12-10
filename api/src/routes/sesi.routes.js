import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import {
  createSesi, listSesi, readSesi, listSessionAttempts, updateSesi, removeSesi,
} from "../controllers/api.controller.js";

const router = Router();

router.use(authGuru);
router.get("/", listSesi);
router.post("/", createSesi);
router.get("/:id/percobaan", listSessionAttempts);
router.get("/:id", readSesi);
router.put("/:id", updateSesi);
router.delete("/:id", removeSesi);

export default router;
