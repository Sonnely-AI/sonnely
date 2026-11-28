import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";

const root = fileURLToPath(new URL("..", import.meta.url));
const baselinePath = new URL("../design-baseline.json", import.meta.url);
const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
const write = process.argv.includes("--write");
const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

function step(args, hint) {
  const run = spawnSync(command, args, { cwd: root, encoding: "utf8" });
  if (run.error) throw run.error;
  if (run.status !== 0) {
    console.error(run.stderr || run.stdout);
    console.error(hint);
    process.exit(1);
  }
}

step(["-C", "packages/design-system", "build"], "design token build failed; the tailwind class probe needs packages/design-system/generated/theme.css");
step(["gen"], "spec gen failed; the type-aware eslint probe needs gen/ to resolve types truthfully");
step(["-C", "apps/app", "typecheck"], "vibelang compile failed; the type-aware eslint probe needs apps/app/.vibe declarations to resolve types truthfully");

const run = spawnSync(command, ["exec", "eslint", "apps/app/src/web/**/*.{ts,tsx,vibe}", "--format", "json"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});

if (run.error) throw run.error;
if (!run.stdout.trim()) throw new Error(run.stderr || "eslint produced no JSON output");

const fileName = (file) => relative(root, file).replaceAll("\\", "/");

function normalize(message) {
  return message
    .split(root).join("<root>")
    .replaceAll(/^([ >]*)\d+( \|)/gm, "$1?$2")
    .replaceAll(/:\d+:\d+/g, ":?:?")
    .replaceAll(/ at line \d+/g, " at line ?");
}

function groupByFile(entries) {
  const grouped = {};
  const fatal = [];
  let total = 0;
  for (const { file, ruleId, message } of entries) {
    if (!ruleId) {
      fatal.push(`${file}: ${message}`);
      continue;
    }
    grouped[file] ??= {};
    const key = `${ruleId}\n${normalize(message)}`;
    grouped[file][key] = (grouped[file][key] ?? 0) + 1;
    total += 1;
  }
  return { grouped, fatal, total };
}

const eslintRows = JSON.parse(run.stdout);
const eslintProbe = groupByFile(eslintRows.flatMap((row) =>
  (row.messages ?? [])
    .filter((message) => message.severity === 2)
    .map((message) => ({ file: fileName(row.filePath), ruleId: message.ruleId, message: message.message ?? "" })),
));

const lint = await stylelint.lint({ files: "**/*.css", cwd: root });
const stylelintProbe = groupByFile(lint.results.flatMap((row) => {
  const file = fileName(row.source ?? "");
  const warnings = (row.warnings ?? [])
    .filter((warning) => warning.severity === "error")
    .map((warning) => ({
      file,
      ruleId: warning.rule,
      message: warning.text.endsWith(` (${warning.rule})`) ? warning.text.slice(0, -` (${warning.rule})`.length) : warning.text,
    }));
  const unparsed = (row.parseErrors ?? []).map((error) => ({ file, ruleId: null, message: String(error) }));
  return [...warnings, ...unparsed];
}));

for (const [tool, probe] of [["eslint", eslintProbe], ["stylelint", stylelintProbe]]) {
  if (!probe.fatal.length) continue;
  for (const line of probe.fatal.slice(0, 40)) console.error(line);
  console.error(`${tool} reported fatal diagnostics; fix them before comparing the design baseline`);
  process.exit(1);
}

if (write) {
  baseline.eslint = { suppressed: eslintProbe.grouped };
  baseline.stylelint = { suppressed: stylelintProbe.grouped };
  writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`design baseline written: eslint ${eslintProbe.total} errors across ${Object.keys(eslintProbe.grouped).length} files, stylelint ${stylelintProbe.total} errors across ${Object.keys(stylelintProbe.grouped).length} files`);
  process.exit(0);
}

let failing = false;
for (const [tool, probe] of [["eslint", eslintProbe], ["stylelint", stylelintProbe]]) {
  const expected = baseline[tool]?.suppressed ?? {};
  const increased = [];
  const decreased = [];
  const files = new Set([...Object.keys(expected), ...Object.keys(probe.grouped)]);
  for (const file of files) {
    const before = expected[file] ?? {};
    const after = probe.grouped[file] ?? {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const oldCount = before[key] ?? 0;
      const newCount = after[key] ?? 0;
      if (newCount > oldCount) increased.push(`${file}: ${newCount - oldCount} new: ${key.split("\n").at(-1)}`);
      if (newCount < oldCount) decreased.push(`${file}: ${oldCount - newCount} fixed: ${key.split("\n").at(-1)}`);
    }
  }
  if (!increased.length && !decreased.length) {
    console.log(`${tool} baseline holds: ${probe.total} errors across ${Object.keys(probe.grouped).length} files`);
    continue;
  }
  failing = true;
  for (const line of [...increased, ...decreased].slice(0, 80)) console.error(line);
  if (increased.length) console.error(`${tool} design-lint errors increased; fix the new violations instead of raising the baseline`);
  if (decreased.length) console.error(`${tool} design-lint errors decreased; run pnpm lint:design:write to tighten the baseline`);
}

process.exit(failing ? 1 : 0);
