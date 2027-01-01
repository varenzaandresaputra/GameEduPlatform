import "dotenv/config";
import { createServer } from "node:http";
import os from "node:os";
import process from "node:process";
import { Server } from "socket.io";
import app from "./app.js";
import pool from "./config/db.js";
import { attachRealtime } from "./realtime/index.js";

const port = Number(process.env.PORT || 3000);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET wajib diisi dengan minimal 32 karakter");
}

const server = createServer(app);
const origins = (process.env.CORS_ORIGIN || "*").split(",").map((origin) => origin.trim());
const io = new Server(server, {
  cors: {
    origin: origins.includes("*") ? "*" : origins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});
attachRealtime(io);

try {
  await pool.query("SELECT 1");
  server.listen(port, "0.0.0.0", () => {
    console.log(`GameEdu API berjalan di http://localhost:${port}`);
    const nets = os.networkInterfaces();
    const lanIps = Object.values(nets)
      .flat()
      .filter((item) => item && item.family === "IPv4" && !item.internal)
      .map((item) => item.address);
    for (const ip of lanIps) {
      console.log(`Akses jaringan (HP / Smartboard / Laptop lain): http://${ip}:${port}`);
    }
  });
} catch (error) {
  console.error("Tidak dapat terhubung ke PostgreSQL/Supabase. Periksa DATABASE_URL di file .env.", error);
  process.exitCode = 1;
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(async () => {
      io.close();
      await pool.end();
      process.exit(0);
    });
  });
}
