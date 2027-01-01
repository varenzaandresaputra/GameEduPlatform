import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import process from "node:process";

process.env.JWT_SECRET ||= "GameEdu-api-test-secret-32-characters";
const { default: app } = await import("../src/app.js");

let server;
let baseUrl;

before(async () => {
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("health endpoint returns the standard success envelope", async () => {
  const response = await fetch(`${baseUrl}/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, {
    data: { status: "ok", name: "GameEdu API" },
    pesan: "Berhasil",
  });
});

test("protected teacher and student routes reject missing tokens consistently", async () => {
  for (const path of ["/kuis", "/mobile/beranda"]) {
    const response = await fetch(`${baseUrl}${path}`);
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.data, null);
    assert.equal(typeof body.pesan, "string");
  }
});

test("unknown endpoints use the standard error envelope", async () => {
  const response = await fetch(`${baseUrl}/does-not-exist`);
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.deepEqual(body, { data: null, pesan: "Endpoint tidak ditemukan" });
});

test("live-session answers are not accepted through the REST API", async () => {
  const token = jwt.sign(
    { role: "siswa", kelasId: 1 },
    process.env.JWT_SECRET,
    { subject: "1", expiresIn: "1m" },
  );
  const response = await fetch(`${baseUrl}/mobile/sesi/jawab`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sesiId: 1, soalId: 1, opsiId: 1 }),
  });
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.deepEqual(body, { data: null, pesan: "Endpoint tidak ditemukan" });
});

test("login validates required fields before requiring database access", async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.data, null);
  assert.equal(body.pesan, "Email wajib diisi");
});

test("register validates required teacher fields and password length", async () => {
  const missingName = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "biologi@gameedu.id", password: "secret" }),
  });
  assert.equal(missingName.status, 400);
  assert.equal((await missingName.json()).pesan, "Nama lengkap wajib diisi");

  const shortPassword = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nama: "Guru Biologi", email: "biologi@gameedu.id", password: "123" }),
  });
  assert.equal(shortPassword.status, 400);
  assert.equal((await shortPassword.json()).pesan, "Kata sandi minimal 6 karakter");
});

test("teacher management routes require a guru token", async () => {
  for (const [method, path] of [
    ["GET", "/auth/guru"],
    ["POST", "/auth/guru"],
    ["PUT", "/auth/profil"],
    ["GET", "/auth/pairing"],
  ]) {
    const response = await fetch(`${baseUrl}${path}`, { method });
    assert.equal(response.status, 401);
  }
});

test("smartboard session route requires a smartboard token", async () => {
  const missing = await fetch(`${baseUrl}/auth/smartboard/sesi`);
  assert.equal(missing.status, 401);

  const guruToken = jwt.sign({ role: "guru" }, process.env.JWT_SECRET, { subject: "1", expiresIn: "1m" });
  const wrongRole = await fetch(`${baseUrl}/auth/smartboard/sesi`, {
    headers: { Authorization: `Bearer ${guruToken}` },
  });
  assert.equal(wrongRole.status, 403);
});
