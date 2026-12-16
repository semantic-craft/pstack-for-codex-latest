import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { check } from "./check.mjs";
import { prepare } from "./fixtures.mjs";
import { form, grade } from "./grade.mjs";
import { tasks } from "./tasks.mjs";

const [action, id, target, extra] = process.argv.slice(2);
const task = tasks.find(item => item.id === id);
const print = value => console.log(JSON.stringify(value, null, 2));

if (action === "list") {
  print(tasks.map(({ id, kind, source, executable }) => ({ id, kind, source, executable: !!executable })));
} else if (!task) {
  throw new Error("use list to select a task");
} else if (action === "prepare" && target && (!extra || extra === "second")) {
  prepare(task, resolve(target), extra);
  console.log(Array.isArray(task.prompt) ? task.prompt[extra ? 1 : 0] : task.prompt);
} else if (action === "check" && target) {
  check(task, resolve(target));
  print({ id, deterministic: "passed", observed: "ungraded" });
} else if (action === "form") {
  print(form(task));
} else if (action === "grade" && target) {
  const record = JSON.parse(readFileSync(target, "utf8"));
  const result = grade(task, record);
  if (task.executable && result.passed) {
    if (!extra) throw new Error("this task also requires the submitted project directory");
    check(task, resolve(extra));
  }
  print({ id, run: record.run, ...result });
  if (!result.passed) process.exitCode = 1;
} else {
  throw new Error("expected list | prepare ID DIR [second] | check ID DIR | form ID | grade ID FORM [DIR]");
}
