import { build as esbuild } from "esbuild";
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(dir, "dist-seed/seed.mjs");
await rm(path.dirname(out), { recursive: true, force: true });
await esbuild({
  entryPoints: [path.resolve(dir, "src/seed.ts")],
  platform: "node",
  bundle: true,
  format: "esm",
  outfile: out,
  external: ["pg-native", "bcryptjs"],
  logLevel: "warning",
  banner: { js: 'import { createRequire as cr } from "node:module"; const require = cr(import.meta.url);' },
});
const child = spawn("node", [out], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
