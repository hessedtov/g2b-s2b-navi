// 자료 목록(출처) 페이지를 만듭니다: public/sources.html, SOURCES.md
// build-index.mjs 다음에 실행합니다(npm run build / npm run deploy 에 포함).
import { readFileSync, writeFileSync } from "node:fs";

const DATA = JSON.parse(readFileSync("src/index-data.json", "utf8"));
const TITLE = "나라장터·S2B 화면 내비 MCP — 자료 목록";
const colName = Object.fromEntries(DATA.collections.map((c) => [c.key, c.name]));
const docs = DATA.docs;

const isVideo = (d) => d.kind === "유튜브";
const channelOf = (d) => {
  const m = d.source.match(/^유튜브 · (.+)$/) || d.source.match(/유튜브\(([^)]+)\)/);
  return m ? m[1].trim() : "기타 채널";
};
const unofficial = (d) => /비공식|공식 입장 아님/.test(d.source);
const srcLabel = (d) => d.source.replace(/,\s*사용자 제공 파일/g, "").replace(/\s*\(사용자 제공 파일\)/g, "").trim();
const cols = (d) => d.collections.map((k) => colName[k]).join(", ");

const videos = docs.filter(isVideo);
const others = docs.filter((d) => !isVideo(d));

// 채널별 묶기(많은 순)
const byChannel = new Map();
for (const d of videos) {
  const ch = channelOf(d);
  if (!byChannel.has(ch)) byChannel.set(ch, []);
  byChannel.get(ch).push(d);
}
const channels = [...byChannel.entries()].sort((a, b) => b[1].length - a[1].length);

// 문서 자료는 묶음별(collections.json 순서)
const byCol = DATA.collections
  .map((c) => [c.name, others.filter((d) => d.collections[0] === c.key)])
  .filter(([, list]) => list.length);

// ---------------- SOURCES.md ----------------
const mdEsc = (s) => s.replace(/([\[\]|])/g, "\\$1");
const md = [];
md.push(`# ${TITLE}`, "");
md.push(`기준일 ${DATA.builtAt} · 전체 ${docs.length}건 (영상 ${videos.length}건 · 문서 ${others.length}건)`, "");
md.push(
  "이 MCP 서버는 아래 자료를 검색할 수 있게 색인한 것입니다. 각 자료의 저작권은 원저작자(채널·기관)에 있으며, 자세한 내용은 원문에서 확인하세요.",
  "유튜브 자료는 영상 음성을 글로 옮긴 것이며, 일부 채널(비공식 표시)은 사람이 교정·정리한 글입니다. 화면·메뉴는 영상 촬영 당시 기준입니다.",
  ""
);
md.push("## 1. 영상 자료", "");
md.push("| 채널 | 건수 |", "|---|---|");
for (const [ch, list] of channels) md.push(`| ${mdEsc(ch)}${list.some(unofficial) ? " (비공식)" : ""} | ${list.length} |`);
md.push("");
for (const [ch, list] of channels) {
  md.push(`### ${ch}${list.some(unofficial) ? " (비공식)" : ""} — ${list.length}건`, "");
  list.forEach((d, i) => md.push(`${i + 1}. [${mdEsc(d.title)}](${d.url}) \`${d.id}\``));
  md.push("");
}
md.push("## 2. 문서 자료(법령·매뉴얼·공문·웹문서)", "");
for (const [name, list] of byCol) {
  md.push(`### ${name} — ${list.length}건`, "");
  list.forEach((d, i) => {
    const t = d.url ? `[${mdEsc(d.title)}](${d.url})` : mdEsc(d.title);
    md.push(`${i + 1}. ${t} \`${d.id}\` — ${d.kind || "자료"} · ${srcLabel(d)}${d.asOf ? ` · 기준일 ${d.asOf}` : ""}`);
  });
  md.push("");
}
writeFileSync("SOURCES.md", md.join("\n"));

// ---------------- public/sources.html ----------------
const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const link = (d) => (d.url ? `<a href="${h(d.url)}" target="_blank" rel="noopener">${h(d.title)}</a>` : h(d.title));
const row = (d, i, extra) =>
  `<li data-q="${h((d.title + " " + d.id + " " + srcLabel(d) + " " + cols(d)).toLowerCase())}"><span class="n">${i + 1}</span><div><div class="t">${link(d)}</div><div class="m"><code>${d.id}</code>${extra(d)}</div></div></li>`;

const videoHtml = channels
  .map(
    ([ch, list]) => `<section class="grp"><h3>${h(ch)}${list.some(unofficial) ? ' <span class="tag">비공식</span>' : ""} <span class="cnt">${list.length}건</span></h3><ol>${list
      .map((d, i) => row(d, i, (x) => ` · ${h(cols(x))}${x.asOf ? ` · 기준일 ${h(x.asOf)}` : ""}`))
      .join("")}</ol></section>`
  )
  .join("");
const docHtml = byCol
  .map(
    ([name, list]) => `<section class="grp"><h3>${h(name)}${/비공식/.test(name) ? "" : ""} <span class="cnt">${list.length}건</span></h3><ol>${list
      .map((d, i) => row(d, i, (x) => ` · ${h(x.kind || "자료")} · ${h(srcLabel(x))}${x.asOf ? ` · 기준일 ${h(x.asOf)}` : ""}${x.url ? "" : " · 원문 주소 없음"}`))
      .join("")}</ol></section>`
  )
  .join("");
const summary = DATA.collections
  .map((c) => {
    const n = docs.filter((d) => d.collections.includes(c.key)).length;
    return `<tr><td>${h(c.name)}</td><td class="r">${n}</td><td>${h(c.description)}</td></tr>`;
  })
  .join("");
const chSummary = channels.map(([ch, list]) => `<tr><td>${h(ch)}${list.some(unofficial) ? ' <span class="tag">비공식</span>' : ""}</td><td class="r">${list.length}</td></tr>`).join("");

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>자료 목록 — 나라장터·S2B 화면 내비 MCP</title>
<style>
:root{--bg:#fbfaf7;--fg:#1d1d1b;--muted:#6b6a65;--line:#e4e1d8;--card:#fff;--accent:#2f5d50;--tag:#f3e6c9;--tagfg:#6b4e12}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--fg:#ecebe6;--muted:#a3a29b;--line:#33322e;--card:#1f1f1d;--accent:#8cc5b2;--tag:#3d3420;--tagfg:#e9cf94}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif}
main{max-width:920px;margin:0 auto;padding:32px 16px 64px}h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.25rem;margin:40px 0 12px;padding-bottom:6px;border-bottom:2px solid var(--fg)}h3{font-size:1.05rem;margin:24px 0 8px}
.sub{color:var(--muted);margin:0 0 20px}.note{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 16px;font-size:.92rem;color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:.9rem;background:var(--card)}td,th{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{background:var(--bg)}.r{text-align:right;white-space:nowrap}
.tabs{display:flex;gap:8px;margin:28px 0 0;flex-wrap:wrap}.tabs a{padding:6px 14px;border:1px solid var(--line);border-radius:999px;text-decoration:none;color:var(--fg);background:var(--card)}
.search{position:sticky;top:0;background:var(--bg);padding:12px 0;z-index:1}.search input{width:100%;padding:10px 12px;font-size:1rem;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg)}
ol{list-style:none;margin:0;padding:0;background:var(--card);border:1px solid var(--line);border-radius:8px}li{display:flex;gap:10px;padding:8px 12px;border-top:1px solid var(--line)}li:first-child{border-top:0}
.n{color:var(--muted);min-width:2.2em;text-align:right;font-variant-numeric:tabular-nums}.t{overflow-wrap:anywhere}.m{color:var(--muted);font-size:.82rem;overflow-wrap:anywhere}code{font-size:.85em}
a{color:var(--accent)}.cnt{color:var(--muted);font-weight:400;font-size:.9rem}.tag{background:var(--tag);color:var(--tagfg);font-size:.75rem;padding:1px 6px;border-radius:4px;font-weight:500}
.hide{display:none}
</style></head><body><main>
<h1>자료 목록</h1>
<p class="sub">나라장터·S2B 화면 내비 MCP · 기준일 ${h(DATA.builtAt)} · 전체 ${docs.length}건 (영상 ${videos.length}건 · 문서 ${others.length}건)</p>
<div class="note">이 MCP 서버는 아래 자료를 AI가 검색할 수 있게 색인한 것입니다. 각 자료의 저작권은 원저작자(채널·기관)에 있습니다. 유튜브 자료는 영상 음성을 글로 옮긴 것이며, <span class="tag">비공식</span> 표시 채널은 사람이 교정·정리한 글입니다. 화면·메뉴는 영상 촬영 당시 기준이므로 최신 내용은 원문과 현행 법령·지침으로 확인하세요.</div>

<h2>자료 묶음</h2>
<table><thead><tr><th>묶음</th><th class="r">건수</th><th>내용</th></tr></thead><tbody>${summary}</tbody></table>
<p class="sub" style="margin-top:6px">묶음끼리 겹치는 자료는 하나로 합쳐서, 묶음별 건수의 합이 전체 건수보다 클 수 있습니다.</p>

<nav class="tabs"><a href="#video">영상 자료 ${videos.length}건</a><a href="#docs">문서 자료 ${others.length}건</a></nav>
<div class="search"><input id="q" type="search" placeholder="제목·ID·채널로 찾기 (예: 원천세, 입찰, y031)" aria-label="자료 찾기"></div>

<h2 id="video">1. 영상 자료 (${videos.length}건)</h2>
<table><thead><tr><th>채널</th><th class="r">건수</th></tr></thead><tbody>${chSummary}</tbody></table>
${videoHtml}

<h2 id="docs">2. 문서 자료 — 법령·매뉴얼·공문·웹문서 (${others.length}건)</h2>
${docHtml}
</main>
<script>
const q=document.getElementById('q');q.addEventListener('input',()=>{const v=q.value.trim().toLowerCase();
document.querySelectorAll('li').forEach(li=>li.classList.toggle('hide',!!v&&!li.dataset.q.includes(v)));
document.querySelectorAll('section.grp').forEach(s=>s.classList.toggle('hide',!!v&&!s.querySelector('li:not(.hide)')));});
</script></body></html>`;
writeFileSync("public/sources.html", html);
console.log(`자료 목록: 영상 ${videos.length}건(${channels.length}개 채널), 문서 ${others.length}건 → public/sources.html, SOURCES.md`);
