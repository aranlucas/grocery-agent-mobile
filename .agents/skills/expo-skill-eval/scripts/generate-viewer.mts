#!/usr/bin/env node
// Generate the self-contained HTML viewer for an expo-skill-eval run.
//
// Usage: node generate-viewer.mts <workspace-root> [--artifact]
//   <workspace-root>  Run root, e.g. /private/tmp/expo-skill-eval-expo-ui.
//                     Iteration dirs (iteration-*) and trigger-evals/ live under it;
//                     viewer.html is written there and opened in the browser.
//   --artifact        Emit viewer_artifact.html (page-content only, no
//                     <!DOCTYPE>/<html>/<head>/<body>) for the Artifact tool, and
//                     do NOT open a browser. The standalone viewer.html is still
//                     written on a normal (non-artifact) run.
//
// Reads, per iteration, <iter>/evals.json plus each eval's
// eval-<id>/<config>/{grading.json,static.json,outputs/<platform>.png}. Screenshots
// are embedded as base64 data: URIs so the file is fully self-contained (and
// satisfies the Artifact CSP). Self-paced by argv so it can be a checked-in script
// rather than regenerated each run.

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// biome-ignore lint/suspicious/noExplicitAny: grading, static and eval files are untyped JSON
type Json = any;

/** Python-style truthiness for JSON values (empty list/object and 0 are falsy). */
function truthy(value: Json): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.keys(value).length > 0;
  return Boolean(value);
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

function b64Img(path: string | undefined | null): string | null {
  if (!path || !isFile(path)) return null;
  const data = readFileSync(path).toString("base64");
  const ext = extname(path).toLowerCase().slice(1);
  const mime = ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" } as Record<string, string>)[ext] ?? "image/png";
  return `data:${mime};base64,${data}`;
}

function scoreColor(score: number, maxScore: number): string {
  if (!maxScore) return "#888";
  const pct = score / maxScore;
  if (pct >= 0.85) return "#4ade80";
  if (pct >= 0.65) return "#fbbf24";
  return "#f87171";
}

function loadJson(path: string, fallback: Json = null): Json {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

/** Python's `str(x)` for the values that reach HTML. */
function str(value: Json): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Python's `f"{x:.Nf}"` rounds half to even on the binary value; toFixed is close enough for display. */
const fixed = (x: number, digits = 0): string => x.toFixed(digits);
const signed = (x: number, digits = 0): string => (x >= 0 ? "+" : "") + x.toFixed(digits);

function renderExpectations(expectations: Json): string {
  if (!truthy(expectations)) return "";
  let html = '<ul class="exp-list">';
  for (const exp of expectations as Json[]) {
    if (exp && typeof exp === "object" && !Array.isArray(exp)) {
      const passed = exp.passed ?? null;
      const text = exp.text ?? str(exp);
      const evidence = exp.evidence ?? "";
      let badge: string;
      if (passed === true) badge = '<span class="badge pass">PASS</span>';
      else if (passed === false) badge = '<span class="badge fail">FAIL</span>';
      else badge = '<span class="badge unknown">?</span>';
      const evHtml = truthy(evidence) ? `<div class="evidence">${evidence}</div>` : "";
      html += `<li>${badge} ${text}${evHtml}</li>`;
    } else {
      html += `<li><span class="badge unknown">?</span> ${str(exp)}</li>`;
    }
  }
  return `${html}</ul>`;
}

function renderQuality(quality: Json): string {
  if (!truthy(quality)) return "";
  const dims: Json[] = quality.dimensions ?? [];
  const subtotal = quality.subtotal ?? 0;
  const maxTotal = quality.max ?? 0;
  const summary = quality.summary ?? "";
  let html = '<div class="quality-block">';
  html += `<div class="quality-header">Design Quality: <b>${subtotal}/${maxTotal}</b></div>`;
  for (const d of dims) {
    const name = d.name ?? "";
    const score = d.score ?? 0;
    const mx = d.max ?? 3;
    const evidence = d.evidence ?? "";
    const pct = mx ? (score / mx) * 100 : 0;
    const color = scoreColor(score, mx);
    html += `<div class="quality-dim">
  <div class="dim-label">${name} <span style="color:${color}">${score}/${mx}</span></div>
  <div class="dim-bar-wrap"><div class="dim-bar" style="width:${fixed(pct)}%;background:${color}"></div></div>
  ${truthy(evidence) ? `<div class="dim-evidence">${evidence}</div>` : ""}
</div>`;
  }
  if (truthy(summary)) html += `<div class="quality-summary">${summary}</div>`;
  return `${html}</div>`;
}

function renderConfigCard(iterDir: string, evalId: Json, config: string, evalCase: Json, grading: Json, staticResult: Json): string {
  const platforms: string[] = evalCase.runtime?.platforms ?? ["ios"];
  const screenshots = platforms.map((plat) => [plat, b64Img(join(iterDir, `eval-${evalId}`, config, "outputs", `${plat}.png`))] as const);

  const staticPass = truthy(staticResult) && staticResult.exit_code === 0;
  const staticBadge = staticPass ? '<span class="badge pass">BUILD OK</span>' : '<span class="badge fail">BUILD FAIL</span>';

  const score = truthy(grading) ? (grading.score ?? 0) : null;
  const maxScore = truthy(grading) ? (grading.max_score ?? 1) : 1;
  let scoreHtml = "";
  if (score !== null) {
    scoreHtml = `<div class="score" style="color:${scoreColor(score, maxScore)}">${score}/${maxScore}</div>`;
  }

  const withSkill = config === "with_skill";
  const label = withSkill ? "With Skill" : "Without Skill";
  let html = '<div class="config-card">';
  html += `<div class="config-header"><span class="config-label ${withSkill ? "with" : "without"}">${label}</span>${staticBadge}${scoreHtml}</div>`;

  for (const [plat, img] of screenshots) {
    if (img) {
      html += `<div class="screenshot-wrap"><div class="plat-label">${plat}</div>`;
      html += `<img src="${img}" class="screenshot" onclick="this.classList.toggle('zoomed')" />`;
      html += "</div>";
    } else {
      html += `<div class="screenshot-wrap"><div class="plat-label">${plat}</div><div class="no-screenshot">No screenshot</div></div>`;
    }
  }

  if (truthy(grading)) {
    html += renderExpectations(grading.expectations ?? []);

    const refMatch = grading.reference_match;
    if (truthy(refMatch)) {
      const rmScore = refMatch.score ?? 0;
      const rmMax = refMatch.max ?? 10;
      html += `<div class="ref-match"><b>Reference Match:</b> <span style="color:${scoreColor(rmScore, rmMax)}">${rmScore}/${rmMax}</span>`;
      if (truthy(refMatch.evidence)) html += `<div class="evidence">${refMatch.evidence}</div>`;
      html += "</div>";
    }

    html += renderQuality(grading.quality);

    const notes = grading.user_notes_summary ?? {};
    if (truthy(notes) && truthy(notes.notes)) {
      html += `<div class="reviewer-notes"><b>Notes:</b> ${notes.notes}</div>`;
    }
  }

  return `${html}</div>`;
}

function renderIteration(iterDir: string): string {
  const evals = loadJson(join(iterDir, "evals.json"));
  if (!truthy(evals)) return `<p>No evals.json found in ${iterDir}</p>`;

  let html = "";
  let totalWith = 0;
  let totalWithout = 0;
  let scoredWith = 0;
  let scoredWithout = 0;
  let qualWith = 0;
  let qualWithout = 0;
  let totalEvals = 0;

  for (const ev of evals as Json[]) {
    const eid = ev.id;
    const refImg = b64Img(ev.reference_image ?? "");

    const evalDir = join(iterDir, `eval-${eid}`);
    const withGrading = loadJson(join(evalDir, "with_skill", "grading.json"));
    const withoutGrading = loadJson(join(evalDir, "without_skill", "grading.json"));
    const withStatic = loadJson(join(evalDir, "with_skill", "static.json"));
    const withoutStatic = loadJson(join(evalDir, "without_skill", "static.json"));

    totalEvals += 1;

    if (truthy(withGrading) && truthy(withGrading.max_score)) {
      scoredWith += withGrading.score ?? 0;
      totalWith += withGrading.max_score ?? 0;
    }
    if (truthy(withoutGrading) && truthy(withoutGrading.max_score)) {
      scoredWithout += withoutGrading.score ?? 0;
      totalWithout += withoutGrading.max_score ?? 0;
    }
    if (truthy(withGrading) && truthy(withGrading.quality)) qualWith += withGrading.quality.subtotal ?? 0;
    if (truthy(withoutGrading) && truthy(withoutGrading.quality)) qualWithout += withoutGrading.quality.subtotal ?? 0;

    html += '<div class="eval-case">';
    html += `<div class="eval-header">Eval #${eid}</div>`;
    html += `<div class="eval-prompt">${[...(ev.prompt ?? "")].slice(0, 200).join("")}</div>`;

    if (refImg) {
      html += '<div class="ref-image-wrap"><div class="ref-label">Target Reference</div>';
      html += `<img src="${refImg}" class="ref-image" onclick="this.classList.toggle('zoomed')" />`;
      html += "</div>";
    }

    html += '<div class="configs-row">';
    html += renderConfigCard(iterDir, eid, "with_skill", ev, withGrading, withStatic);
    html += renderConfigCard(iterDir, eid, "without_skill", ev, withoutGrading, withoutStatic);
    html += "</div>";
    html += "</div>";
  }

  const withPct = totalWith ? (scoredWith / totalWith) * 100 : 0;
  const withoutPct = totalWithout ? (scoredWithout / totalWithout) * 100 : 0;
  const delta = withPct - withoutPct;
  const deltaColor = delta > 0 ? "#4ade80" : delta < 0 ? "#f87171" : "#888";

  let qualHtml = "";
  if (qualWith || qualWithout) {
    const qdelta = qualWith - qualWithout;
    const qcolor = qdelta > 0 ? "#4ade80" : qdelta < 0 ? "#f87171" : "#888";
    qualHtml = `  <div class="summary-item">Quality Δ: <span style="color:${qcolor}">${signed(qdelta)}</span></div>\n`;
  }

  const summary = `<div class="summary-bar">
  <div class="summary-item">With Skill: <span style="color:${totalWith ? scoreColor(scoredWith, totalWith) : "#888"}">${fixed(withPct)}%</span></div>
  <div class="summary-item">Without Skill: <span style="color:${totalWithout ? scoreColor(scoredWithout, totalWithout) : "#888"}">${fixed(withoutPct)}%</span></div>
  <div class="summary-item">Delta: <span style="color:${deltaColor}">${signed(delta)}pp</span></div>
${qualHtml}  <div class="summary-item">Evals: ${totalEvals}</div>
</div>`;

  return summary + html;
}

function renderTriggerTable(resultsPath: string): string {
  const data = loadJson(resultsPath);
  if (!truthy(data)) return "";

  let html = '<div class="trigger-section"><h2>Trigger Accuracy</h2>';
  const recall = data.recall ?? 0;
  const color = scoreColor(recall, 1);
  const passedCount = data.passed ?? data.triggered ?? 0;
  html += `<div class="trigger-summary">Recall: <span style="color:${color}">${fixed(100 * recall)}%</span> (${passedCount}/${data.total ?? "None"} passed)</div>`;
  html += '<table class="trigger-table"><tr><th>#</th><th>Prompt</th><th>Should Trigger</th><th>Triggered</th><th>Result</th><th>Time</th></tr>';
  ((data.results ?? []) as Json[]).forEach((r, index) => {
    // Support both schema variants: {id, prompt, should_trigger, pass} and {query, triggered, duration}
    const rid = r.id ?? index + 1;
    const prompt: string = r.prompt ?? r.query ?? "";
    const shouldTrigger = r.should_trigger ?? true; // default true for recall-only runs
    const triggered = r.triggered ?? false;
    const passed = r.pass ?? (shouldTrigger ? triggered : !triggered);
    const badge = passed ? '<span class="badge pass">PASS</span>' : '<span class="badge fail">FAIL</span>';
    const elapsed = r.elapsed_s ?? r.duration ?? "?";
    html += `<tr><td>${rid}</td><td class="prompt-cell">${[...prompt].slice(0, 80).join("")}</td><td>${shouldTrigger ? "Yes" : "No"}</td><td>${triggered ? "Yes" : "No"}</td><td>${badge}</td><td>${elapsed}s</td></tr>`;
  });
  return `${html}</table></div>`;
}

const CSS = `:root {
  --ground: #090C14;
  --surface: #0E1320;
  --surface-hi: #131929;
  --border: #1A2238;
  --text: #D9E2F5;
  --text-muted: #6B7A9E;
  --text-dim: #3A4560;
  --accent: #7B6FD3;
  --accent-glow: rgba(123,111,211,0.12);
  --pass: #4DB87C;
  --pass-bg: rgba(77,184,124,0.10);
  --fail: #E05555;
  --fail-bg: rgba(224,85,85,0.10);
  --score-with: #9B8EE8;
  --score-without: #5A6480;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: var(--ground); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 14px; line-height: 1.5; padding: 20px 24px; }
h1 { font-size: 15px; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); margin-bottom: 20px; }
h2 { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); margin: 24px 0 10px; }

/* Tabs */
.tabs { display: flex; gap: 6px; margin-bottom: 20px; }
.tab { background: var(--surface); border: 1px solid var(--border); color: var(--text-muted); padding: 5px 14px; border-radius: 5px; cursor: pointer; font-size: 12px; font-weight: 500; transition: color .15s, border-color .15s; }
.tab:hover { color: var(--text); border-color: #2A3558; }
.tab.active { background: var(--surface-hi); border-color: var(--accent); color: var(--text); }

/* Summary strip */
.summary-bar { display: flex; gap: 0; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; overflow: hidden; margin-bottom: 20px; }
.summary-item { flex: 1; padding: 12px 16px; border-right: 1px solid var(--border); font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-muted); }
.summary-item:last-child { border-right: none; }
.summary-item span { display: block; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; color: var(--text); margin-top: 2px; }

/* Eval card */
.eval-case { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 24px; overflow: hidden; }
.eval-header { padding: 10px 16px; font-size: 11px; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--text-muted); border-bottom: 1px solid var(--border); }
.eval-prompt { padding: 12px 16px; font-size: 13px; color: var(--text); border-bottom: 1px solid var(--border); line-height: 1.55; }

/* Reference image */
.ref-image-wrap { padding: 16px; background: #07090F; border-bottom: 1px solid var(--border); }
.ref-label { font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 8px; }
.ref-image { max-height: 260px; width: auto; border-radius: 10px; border: 1px solid #1E2840; cursor: zoom-in; display: block; }
.ref-image.zoomed { max-height: none; cursor: zoom-out; }

/* Side-by-side config columns */
.configs-row { display: grid; grid-template-columns: 1fr 1fr; }
.config-card { padding: 16px; border-right: 1px solid var(--border); position: relative; }
.config-card:last-child { border-right: none; }

/* The aesthetic risk: the with_skill card gets a faint violet radial glow from its header edge */
.config-card:first-child::before {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0; height: 180px;
  background: radial-gradient(ellipse 80% 120px at 50% 0, var(--accent-glow), transparent 70%);
  pointer-events: none;
}

.config-header { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
.config-label { font-size: 10px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; padding: 3px 8px; border-radius: 4px; }
.config-label.with { background: rgba(123,111,211,0.15); color: var(--accent); border: 1px solid rgba(123,111,211,0.25); }
.config-label.without { background: var(--surface-hi); color: var(--text-muted); border: 1px solid var(--border); }
.score { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; margin-left: auto; }
.config-card:first-child .score { color: var(--score-with); }
.config-card:last-child .score { color: var(--score-without); }

/* Badges */
.badge { display: inline-flex; align-items: center; font-size: 9px; font-weight: 700; padding: 2px 7px; border-radius: 3px; letter-spacing: 0.05em; text-transform: uppercase; }
.badge.pass { background: var(--pass-bg); color: var(--pass); border: 1px solid rgba(77,184,124,0.2); }
.badge.fail { background: var(--fail-bg); color: var(--fail); border: 1px solid rgba(224,85,85,0.2); }
.badge.unknown { background: var(--surface-hi); color: var(--text-dim); border: 1px solid var(--border); }

/* Screenshots */
.screenshot-wrap { margin-bottom: 14px; }
.plat-label { font-size: 9px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 6px; }
.screenshot { max-width: 100%; max-height: 380px; width: auto; border-radius: 14px; border: 1px solid #1A2540; cursor: zoom-in; display: block; box-shadow: 0 4px 24px rgba(0,0,0,0.5); }
.screenshot.zoomed { max-height: none; cursor: zoom-out; }
.no-screenshot { color: var(--text-dim); font-size: 11px; padding: 16px; background: var(--surface-hi); border-radius: 6px; text-align: center; border: 1px dashed var(--border); }

/* Expectations */
.exp-list { list-style: none; margin-top: 12px; }
.exp-list li { padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 12px; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 6px; align-items: flex-start; }
.exp-list li:last-child { border-bottom: none; }
.evidence { font-size: 10px; color: var(--text-dim); width: 100%; line-height: 1.5; margin-top: 2px; }

/* Reference match block */
.ref-match { margin-top: 12px; font-size: 12px; color: var(--text-muted); background: var(--surface-hi); padding: 10px 12px; border-radius: 6px; border-left: 2px solid var(--accent); }
.ref-match b { color: var(--text); }

/* Quality rubric */
.quality-block { margin-top: 12px; background: var(--surface-hi); border: 1px solid var(--border); border-radius: 6px; padding: 12px; }
.quality-header { font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--text-muted); margin-bottom: 10px; }
.quality-dim { margin-bottom: 10px; }
.quality-dim:last-of-type { margin-bottom: 0; }
.dim-label { font-size: 10px; color: var(--text-muted); margin-bottom: 4px; display: flex; justify-content: space-between; }
.dim-label span { font-variant-numeric: tabular-nums; }
.dim-bar-wrap { height: 3px; background: var(--border); border-radius: 2px; overflow: hidden; }
.dim-bar { height: 100%; border-radius: 2px; }
.dim-evidence { font-size: 10px; color: var(--text-dim); margin-top: 3px; line-height: 1.45; }
.quality-summary { font-size: 11px; color: var(--text-dim); margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border); }
.reviewer-notes { margin-top: 10px; font-size: 11px; color: var(--text-dim); background: var(--ground); padding: 8px 10px; border-radius: 4px; }

/* Trigger table */
.trigger-section { margin-top: 32px; }
.trigger-summary { font-size: 13px; margin-bottom: 12px; color: var(--text-muted); }
.trigger-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.trigger-table th { background: var(--surface); padding: 9px 10px; text-align: left; font-size: 10px; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--text-muted); border-bottom: 1px solid var(--border); }
.trigger-table td { padding: 8px 10px; border-bottom: 1px solid var(--border); color: var(--text-muted); vertical-align: top; }
.trigger-table tr:last-child td { border-bottom: none; }
.trigger-table tr:hover td { background: var(--surface-hi); }
.prompt-cell { max-width: 320px; word-break: break-word; color: var(--text); }
@media (prefers-reduced-motion: reduce) { .dim-bar { transition: none; } }
`;

const JS = `function showTab(i) {
  document.querySelectorAll('.panel').forEach((p, idx) => { p.style.display = idx === i ? 'block' : 'none'; });
  document.querySelectorAll('.tab').forEach((t, idx) => { t.classList.toggle('active', idx === i); });
  localStorage.setItem('expo-eval-tab', i);
}
(function() {
  const saved = parseInt(localStorage.getItem('expo-eval-tab') || '0', 10);
  if (saved > 0) showTab(saved);
})();
`;

function buildPage(ws: string, title: string, artifact: boolean): string {
  const iterations = readdirSync(ws)
    .filter((name) => name.startsWith("iteration-") && statSync(join(ws, name)).isDirectory())
    .sort();
  if (iterations.length === 0) return `<p>No iteration directories found under ${ws}.</p>`;

  let tabsHtml = "";
  let panelsHtml = "";
  iterations.forEach((name, i) => {
    tabsHtml += `<button class="tab ${i === 0 ? "active" : ""}" onclick="showTab(${i})" id="tab-${i}">${name}</button>`;
    const content = renderIteration(join(ws, name));
    panelsHtml += `<div class="panel" id="panel-${i}" style="display:${i === 0 ? "block" : "none"}">${content}</div>`;
  });

  const triggerHtml = renderTriggerTable(join(ws, "trigger-evals", "trigger_results.json"));
  const bodyContent = `<h1>${title}</h1>\n<div class="tabs">${tabsHtml}</div>\n${panelsHtml}\n${triggerHtml}`;

  if (artifact) {
    return `<title>${title}</title>\n<style>\n${CSS}</style>\n${bodyContent}\n<script>\n${JS}</script>`;
  }
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
${CSS}
</style>
</head>
<body>
${bodyContent}
<script>
${JS}
</script>
</body>
</html>`;
}

function openInBrowser(target: string): void {
  const url = pathToFileURL(target).href;
  const [command, args]: [string, string[]] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
}

function main(): void {
  const argv = process.argv.slice(2);
  const artifact = argv.includes("--artifact");
  const args = argv.filter((a) => a !== "--artifact");
  if (args.length === 0) {
    console.error("usage: generate-viewer.mts <workspace-root> [--artifact]");
    process.exit(1);
  }

  const ws = resolve(args[0] as string);
  const skill = basename(ws).replace("expo-skill-eval-", "");
  const html = buildPage(ws, `${skill} Skill Eval`, artifact);

  if (artifact) {
    const out = join(ws, "viewer_artifact.html");
    writeFileSync(out, html);
    console.log(`Artifact viewer written: ${out}`);
  } else {
    const out = join(ws, "viewer.html");
    writeFileSync(out, html);
    console.log(`Viewer written: ${out}`);
    openInBrowser(out);
  }
}

main();
