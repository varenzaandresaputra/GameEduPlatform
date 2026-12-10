import { Router } from "express";
import authGuru from "../middleware/authGuru.js";
import { createSoal, updateSoal, removeSoal } from "../controllers/api.controller.js";

const router = Router();

router.use(authGuru);
router.post("/", createSoal);
router.put("/:id", updateSoal);
router.delete("/:id", removeSoal);

export default router;
