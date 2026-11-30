import { spawnSync } from "node:child_process";

if (process.env.TLA2TOOLS) {
  const java = spawnSync(process.env.JAVA || "java", ["--list-modules"], {
    encoding: "utf8",
    timeout: 10_000,
  });
  if (java.status !== 0 || !/^jdk\.compiler@/m.test(java.stdout ?? "")) {
    console.error("Live TLC tests compile ConfigOracle.java. Set JAVA to a JDK executable with jdk.compiler.");
    process.exitCode = 1;
  }
}
