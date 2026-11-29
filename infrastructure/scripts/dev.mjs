import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
const python = existsSync(".venv/Scripts/python.exe")
  ? ".venv/Scripts/python.exe"
  : existsSync(".venv/bin/python")
    ? ".venv/bin/python"
    : "python";
const run = (command, args) =>
  spawn(command, args, { stdio: "inherit", shell: false, env: process.env });
const migrate = run(python, [
  "-m",
  "alembic",
  "-c",
  "backend/alembic.ini",
  "upgrade",
  "head",
]);
migrate.on("exit", (code) => {
  if (code) {
    process.exitCode = code;
    return;
  }
  const api = run(python, [
    "-m",
    "uvicorn",
    "backend.app.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8000",
  ]);
  const web = run(process.execPath, [
    "node_modules/next/dist/bin/next",
    "dev",
    "frontend",
    "--hostname",
    "127.0.0.1",
  ]);
  const stop = () => {
    api.kill();
    web.kill();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  api.on("exit", stop);
  web.on("exit", stop);
});
