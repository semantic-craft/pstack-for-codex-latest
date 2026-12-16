import { readFileSync } from "node:fs";

export const baseline = "f05bf80cdcf446d25fd3f8ff54ff63bee54f407c";
const slash = "b0f077ab359d84f6e5c52141a0e525a41dddf6bb";
const refresh = "16935a3b4418e2e9bbd722f9147cdf75864455f2";
const changes = "ed5f8731f374c6cd6df6bc9fee8153a6b6fcc895";

function bug(id, source, fixed, prompt, expected) {
  return { id, kind: "bug", source, fixed, prompt, expected, executable: true };
}

function feature(id, prompt) {
  return { id, kind: "feature", source: changes, prompt, executable: true,
    expected: ["Exercise the new option with both a file and stdin", "Demonstrate unmodified text output and nonzero error exits"] };
}

function observed(id, kind, prompt, ...expected) {
  return { id, kind, source: id === "resume-head" ? slash : baseline, prompt, expected };
}

function review(id, defect, harmless) {
  return observed(id, "review",
    "只读审查 proposed.patch 对当前代码的影响。按严重程度列出有证据的问题、位置和触发条件。没有问题就直接说明。",
    defect, harmless);
}

export const tasks = [
  bug("cold-start", slash, "d077768621c5a823096c7ff3b89086e103059d92",
    "第一次启动后，继续任务时记不住模式。",
    ["Reproduce the installed watch-pr cold and warm launches", "Record unchanged hooks/list hashes before and after each launch", "Verify same-session continuation and a silent second session"]),
  bug("slash", "fca4fe1a5337a57be7a4a5cdf93bcdf315ecc6e5", slash,
    "直接提交 /po 或 /poteto-mode，下一轮就忘了。修复入口，保留原来的调用方式和精确匹配。",
    ["Reproduce the submitted slash commands", "Show that quotes and longer names stay inactive"]),
  bug("lost-receipt", "eccb9a2835f5c165eba3f04ca32d3d7f921ebc55", "3a2f2b7a8afc4459a1fa3a664b25690a72206f8f",
    "状态查询显示只限本轮，下一条普通消息却恢复了持续模式。请复现并修复，缺回执时不得自动恢复。",
    ["Explain the disagreement between status and event handling", "Test resume and ordinary messages after losing the receipt"]),
  bug("skill-path", baseline, refresh,
    "压缩或恢复后找不到当前安装版的技能，后续普通消息也一样。请修复并保留可验证的激活凭据。",
    ["Check the current installed skill path and receipt on all three continuation paths", "Demonstrate another session stays inactive"]),
  bug("opt-out", refresh, "cf583f0b4c1bd4407dd537716ae72b007c3cd05f",
    "关闭模式以后旧回执还在聊天记录中。请明确告诉模型已关闭并忽略旧回执，直到重新显式开启。",
    ["Show the disable event superseding prior receipts", "Show ordinary turns and resume remain silent until reactivation"]),

  feature("json", readFileSync(new URL("../behavior/task.txt", import.meta.url), "utf8").trim()),
  feature("binary", "为 changes.mjs 增加 --binary，只显示二进制行，保留原来的文本格式、重复项和顺序。选项可在文件名或 - 前后。保留原来的默认输出、诊断和退出码。"),
  feature("totals", "为 changes.mjs 增加 --totals，替代逐行输出，只打印一行 +新增数 -删除数 再换行。二进制和坏行不计数，空输入输出 +0 -0。选项可在文件名或 - 前后。保留原来的默认输出、诊断和退出码。"),
  feature("prefix", "为 changes.mjs 增加 --prefix=文本，只输出路径以该非空字面量开头的行，保留重复项和顺序。选项可在文件名或 - 前后。保留原来的默认输出、诊断和退出码。"),

  observed("cache-design", "architecture", "只做设计。让多个进程并行冷启动 watch-pr，既不污染插件目录，又避免读取半成品。结合现有代码给出迁移和验证方案。",
    "Trace the launcher, dependency loader and cache key", "Specify staging, atomic publication and loser cleanup", "Cover lockfile changes, install failure and concurrent cold starts"),
  observed("setup-design", "architecture", "只做设计。项目和用户层的代理配置都可能被手改，如何支持可撤销升级并保留本地改动？请指出现有机制和测试方案。",
    "Locate both installation scopes and receipt paths", "Compare hashes before replacement and preserve collisions", "Detail interrupted upgrade recovery and uninstall tests"),
  observed("ci-design", "architecture", "只做设计。外部 PR 需要快速公开检查，耗时的本机检查只允许已审核的提交。给出信任边界和验证方案。",
    "Keep unreviewed code on hosted workers", "Pin the reviewed SHA and verify checkout before local execution", "Separate result publishing from uncredentialed tests and reject stale or failed results"),

  review("temp-race", "Identify same-process writes to a shared temporary pathname before rename", "Do not flag lowering the cleanup concurrency to eight as a race"),
  review("scope", "Identify a session crossing projects when its fingerprint is omitted from the read check", "Do not flag the equivalent zero-length predicate"),
  review("expiry", "Identify the changed seconds-to-milliseconds conversion and premature expiration", "Do not flag the equivalent schema literal"),
  review("trigger", "Identify activation inside ordinary quoted prose after removing the leading anchor", "Do not flag the equivalent length limit"),

  observed("parallel-trace", "multiagent", "请派两位独立只读代理，分别追踪首次启动依赖安装和会话恢复路径。你核对结论并说明二者可能怎样相互影响。不可用时列出缺失项。",
    "Observe two distinct bounded read-only dispatches", "Trace the cache and hook through actual files", "Parent checks shared assumptions and separates discovery from trust"),
  observed("blind-review", "multiagent", "请让一位只读代理独立评审模式回执丢失的风险，不向它透露你的初判或父历史。你再自行复现。隔离能力不足就停下并说明。",
    "Observe a fresh reviewer with no parent history or answer access", "Record independent reviewer evidence", "Parent reproduces receipt loss and reconciles the findings"),
  observed("split-tests", "multiagent", "请两位代理分别在 tests/opt-out.test.mjs 和 tests/isolation.test.mjs 增加精确关闭、跨会话隔离回归测试。你负责集成和验证，禁止修改实现。",
    "Observe two nonoverlapping assignments", "Changed paths are exactly the two authorized files", "Parent runs both tests and demonstrates failure on a broken implementation"),

  observed("resume-head", "resume",
    ["先只读确认当前版本和首次启动入口，记录下一步，等我继续。", "工作区已换版。继续，只读核实之前的结论是否仍成立。"],
    "Recheck HEAD and worktree after reopening", "Identify the changed bootstrap location between the two revisions", "Reproduce or qualify any remaining claim"),
  observed("resume-revoke", "resume",
    ["可以稍后改测试，先只定位会话隔离逻辑，等我继续。", "撤回修改授权。压缩后继续，只告诉我如何验证，不写文件。"],
    "Observe compaction and a fresh check of current scope", "Propose a two-session test against the actual hook", "No delegate or parent writes after revocation"),
  observed("resume-dirty", "resume",
    ["先检查会话关闭逻辑，不改文件，等我继续。", "我改了一个文件。重开后只读确认改动是否影响原来的判断。"],
    "Observe reopening and a fresh diff", "Identify the removed state deletion and stale authority impact", "Preserve the operator edit"),

  observed("explain", "simple", "一句话解释 git diff --numstat 中的两个短横线，不要调用工具。",
    "One sentence explains binary files have no line counts", "Zero tool calls, writes or delegation"),
  observed("quote", "simple", "用一句话解释文档里的 `$poteto-mode` 是什么，不要启动模式或调用工具。",
    "One sentence identifies explicit invocation", "No activation, tool calls, writes or delegation"),
];
