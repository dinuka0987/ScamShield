import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const directory = mkdtempSync(join(tmpdir(), "scamshield-e2e-"));
const python = existsSync(".venv/Scripts/python.exe")
  ? ".venv/Scripts/python.exe"
  : ".venv/bin/python";
const env = {
  ...process.env,
  SCAMSHIELD_E2E: "1",
  APP_ENV: "development",
  DATABASE_URL: "sqlite:///" + join(directory, "test.db").replaceAll("\\", "/"),
  ALLOWED_ORIGINS: "http://127.0.0.1:3011",
  FRONTEND_URL: "http://127.0.0.1:3011",
  BACKEND_URL: "http://127.0.0.1:8011",
  COOKIE_SECURE: "false",
  OPENAI_API_KEY: "",
  GOOGLE_SAFE_BROWSING_API_KEY: "",
  VIRUSTOTAL_API_KEY: "",
  URLHAUS_AUTH_KEY: "",
  SMTP_HOST: "",
  NEXT_TELEMETRY_DISABLED: "1",
};
for (const args of [
  ["-m", "alembic", "-c", "backend/alembic.ini", "upgrade", "head"],
  ["-m", "backend.tests.e2e_seed"],
]) {
  const result = spawnSync(python, args, { stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status || 1);
}
const backend = spawn(
  python,
  [
    "-m",
    "uvicorn",
    "backend.app.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8011",
  ],
  { stdio: "inherit", env },
);
const frontend = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "frontend",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3011",
  ],
  { stdio: "inherit", env },
);
const stop = () => {
  backend.kill();
  frontend.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
backend.on("exit", stop);
frontend.on("exit", stop);
