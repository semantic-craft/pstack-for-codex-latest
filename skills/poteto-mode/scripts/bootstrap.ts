import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const defaultScriptsDirectory = dirname(fileURLToPath(import.meta.url));

export interface DependencyBootstrapOptions {
  readonly scriptsDirectory?: string;
  readonly env?: NodeJS.ProcessEnv;
}

function resolveBunExecutable(env: NodeJS.ProcessEnv): string {
  const executable = basename(process.execPath).toLowerCase();
  const candidate = executable === "bun" || executable === "bun.exe"
    ? process.execPath
    : "bun";
  try {
    execFileSync(candidate, ["--version"], { env, stdio: "ignore" });
  } catch {
    throw new Error(
      "Bun is required to run pstack-for-codex tools. Install Bun and retry."
    );
  }
  return candidate;
}

function currentInstallKey(scriptsDirectory: string): string {
  return createHash("sha256")
    .update(readFileSync(join(scriptsDirectory, "package.json")))
    .update("\0")
    .update(readFileSync(join(scriptsDirectory, "bun.lock")))
    .digest("hex");
}

export function ensureDependenciesInstalled(
  options: DependencyBootstrapOptions = {}
): string {
  const scriptsDirectory = options.scriptsDirectory ?? defaultScriptsDirectory;
  const env = options.env ?? process.env;
  const cacheHome = env.XDG_CACHE_HOME && isAbsolute(env.XDG_CACHE_HOME)
    ? env.XDG_CACHE_HOME
    : join(homedir(), ".cache");
  const cache = join(cacheHome, "pstack-for-codex", "watch-pr");
  const directory = join(cache, currentInstallKey(scriptsDirectory));
  const commander = join(directory, "node_modules", "commander");
  const manifest = join(commander, "package.json");
  if (existsSync(manifest)) return commander;

  const bun = resolveBunExecutable(env);
  mkdirSync(cache, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(cache, "install-"));
  try {
    for (const file of ["package.json", "bun.lock"]) {
      copyFileSync(join(scriptsDirectory, file), join(staging, file));
    }
    execFileSync(bun, ["install", "--production", "--frozen-lockfile", "--ignore-scripts"], {
      cwd: staging,
      env,
      stdio: ["ignore", "ignore", "inherit"],
    });
    if (!existsSync(join(staging, "node_modules", "commander", "package.json"))) {
      throw new Error("Bun completed without installing commander");
    }
    try {
      renameSync(staging, directory);
    } catch (error) {
      if (!existsSync(manifest)) throw error;
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return commander;
}
