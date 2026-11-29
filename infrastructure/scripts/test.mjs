import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
const python = existsSync(".venv/Scripts/python.exe")
  ? ".venv/Scripts/python.exe"
  : existsSync(".venv/bin/python")
    ? ".venv/bin/python"
    : "python";
for (const [cmd, args] of [
  [python, ["-m", "pytest", "backend/tests", "-q"]],
  [
    process.execPath,
    ["node_modules/vitest/vitest.mjs", "run", "--root", "frontend"],
  ],
  [
    process.execPath,
    ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "frontend"],
  ],
]) {
  const result = spawnSync(cmd, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
