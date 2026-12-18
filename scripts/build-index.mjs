// 자료 원본(data/sources/*.md)을 읽어 MCP 서버가 쓰는 검색 데이터를 만듭니다.
//   - src/index-data.json : 문서 목록·요약·검색 색인 (서버 코드에 함께 올라감)
//   - public/docs/<ID>.json : 문서 전문 (Cloudflare 정적 파일로 올라감, 무료·무제한)
// 사용법: node scripts/build-index.mjs
// 자료를 추가하거나 고친 뒤에는 이 명령을 다시 실행하고 배포하면 됩니다.

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const collections = readJson("data/collections.json");
const corrections = readJson("data/corrections.json");
const categories = readJson("data/categories.json");

const PART_MAX = 2500; // 긴 문서는 이 글자 수 안팎으로 나눕니다
const SPLIT_OVER = 3500; // 이보다 긴 문서만 나눕니다
const BODY_TERMS_PER_PART = 100000; // 본문 조각마다 색인할 두 글자 묶음 수 상한(자료가 아주 많아져 용량이 커지면 300 정도로 줄이세요)

// ---------------- 원본 읽기 ----------------
function field(block, name) {
  const m = block.match(new RegExp(`^- ${name}: (.+)$`, "m"));
  return m ? m[1].trim() : "";
}
function section(block, name) {
  const m = block.match(new RegExp(`### ${name}\\n([\\s\\S]*?)(?=\\n### |\\n---\\s*$|$)`));
  return m ? m[1].trim() : "";
}
function fixG2bTranscript(text) {
  let t = text;
  for (const [wrong, right] of corrections.replace) t = t.split(wrong).join(right);
  return t;
}

// 제목에서 시리즈 이름·이모지 같은 군더더기를 뺍니다.
function cleanTitle(t) {
  return t
    .replace(/[\uD800-\uDFFF]/gu, "") // 원본에서 잘려 깨진 글자
    .replace(/\uFFFD/gu, "")
    .replace(/\s*[｜|]\s*나라장터 완벽가이드\s*$/u, "")
    .replace(/✨?교행백과✨?\s*[｜|]\s*/u, "")
    .replace(/\s*[｜|]\s*\[맞춤형\]\s*$/u, "")
    .replace(/🪄?\s*누구나 마이크로러닝 콘텐츠 공모전\s*[｜|]?\s*/gu, " ")
    .replace(/(🥇|🥈|🥉)?\s*\[(금상|은상|동상)\]\s*/u, "")
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// ---------------- 본문 다듬기 ----------------
const FOOTER = /(저작권자|무단\s?전재|재배포\s?금지|Copyright|copyright|ⓒ|©|개인정보\s?처리방침|많이 본 뉴스|관련\s?기사|이전글|다음글|댓글\s?\d|목록으로)/;

function cleanBody(body, kind, title) {
  let lines = body
    .replace(/�+/g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l) => l.length > 0)
    .filter((l) => !/^https?:\/\/\S+$/.test(l)) // 주소만 있는 줄(이미지 등)
    .filter((l) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(l)) // 이미지 식별자
    .filter((l) => !/^[A-Za-z0-9]{1,8}$/.test(l)) // 의미 없는 짧은 영문 조각
    .map((l) => l.replace(/\s*(-{4,}|·{4,}|\.{6,}|…{3,})\s*\d*\s*$/, "")) // 목차 점선
    .filter((l) => l.length > 1);

  // 머리말·꼬리말처럼 3번 넘게 되풀이되는 짧은 줄 제거
  const count = new Map();
  for (const l of lines) if (l.length < 60) count.set(l, (count.get(l) || 0) + 1);
  // (한글 없는 줄은 3번, 한글 줄은 8번 이상 되풀이될 때만 — 매뉴얼의 짧은 제목은 살림)
  lines = lines.filter((l) => {
    const c = l.length < 60 ? count.get(l) : 0;
    return !(c >= 8 || (c >= 3 && !/[가-힣]/.test(l)));
  });

  if (kind === "웹사이트") {
    // 본문 시작: 제목이 다시 나오는 곳부터
    const key = title.split(/\s[-|｜]\s/)[0].replace(/\s+/g, "").slice(0, 14);
    const start = lines.findIndex((l, i) => i > 0 && l.replace(/\s+/g, "").includes(key));
    if (start > 0 && start < lines.length * 0.6) lines = lines.slice(start);
    // 본문 끝: 꼬리말 표시가 나오는 곳까지
    const endAt = lines.findIndex((l, i) => i > lines.length * 0.3 && FOOTER.test(l) && l.length < 80);
    if (endAt > 0) lines = lines.slice(0, endAt);
    // 짧은 줄이 4개 이상 이어지는 메뉴 덩어리 제거
    const out = [];
    for (let i = 0; i < lines.length; ) {
      let j = i;
      while (j < lines.length && lines[j].length <= 12 && !/[.다요]$/.test(lines[j])) j++;
      if (j - i >= 4) i = j;
      else {
        out.push(...lines.slice(i, Math.max(j, i + 1)));
        i = Math.max(j, i + 1);
      }
    }
    lines = out;
  }
  return lines.join("\n");
}

function splitParts(text) {
  if (text.length <= SPLIT_OVER) return [text];
  const lines = text.split("\n");
  const parts = [];
  let cur = [];
  let len = 0;
  for (const l of lines) {
    const heading = /^([0-9]+[.)]|[가-하][.)]|[①-⑳]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.|제\s?\d+\s?[장절조])\s?/.test(l);
    if (len >= PART_MAX || (heading && len >= PART_MAX * 0.6)) {
      parts.push(cur.join("\n"));
      cur = [];
      len = 0;
    }
    // 한 줄이 너무 길면(영상 전사본) 문장 단위로 끊기
    if (l.length > PART_MAX) {
      for (const piece of l.match(new RegExp(`[\\s\\S]{1,${PART_MAX}}(\\s|$)`, "g")) || [l]) {
        if (len > 0) {
          parts.push(cur.join("\n"));
          cur = [];
          len = 0;
        }
        cur.push(piece.trim());
        len = piece.length;
      }
      continue;
    }
    cur.push(l);
    len += l.length + 1;
  }
  if (cur.length) parts.push(cur.join("\n"));
  return parts.filter((p) => p.trim().length > 0);
}

// ---------------- 출처 유형 ----------------
function sourceType(kind, url, channel, title) {
  const host = (url.match(/^https?:\/\/([^/]+)/) || [])[1] || "";
  if (kind === "유튜브") return `유튜브 · ${channel || "채널 미상"}`;
  if (kind === "글") return "직접 정리한 글 (원출처 확인 필요)";
  if (/law\.go\.kr/.test(host)) return "법령정보 (법제처)";
  if (/s2b\.kr/.test(host) || /S2B.*매뉴얼|매뉴얼.*S2B/.test(title)) return "S2B 공식 자료";
  if (/pps\.go\.kr|g2b\.go\.kr/.test(host)) return "조달청 공식 자료";
  if (/(^|\.)(sen|goe|pen|ice|dge|gen|dje|use|sje|kwe|gwe|cbe|cne|jbe|jbedu|jne|gbe|gyo6|gne|jje)\.(go\.)?kr$/.test(host) || /교육청/.test(title)) return "교육청 자료";
  if (/\.(go|or|re)\.kr$/.test(host)) return "공공기관 자료";
  if (/yna\.co\.kr|news|ilbo|일보|신문|뉴스/.test(host + title)) return "언론 기사";
  if (kind === "PDF") return "PDF 자료";
  return "민간 웹문서 (블로그·업체 등)";
}

// ---------------- 문서 모으기 ----------------
const docs = [];
const seen = new Map(); // 주소 또는 제목 → 문서 (자료 묶음끼리 겹치는 문서는 하나로)

const missing = [];
for (const col of collections) {
  const sourcePath = join(root, "data/sources", col.file);
  // 원본 파일이 없는 묶음은 건너뜁니다(공개 저장소에는 공개 가능한 원본만 들어 있음).
  if (!existsSync(sourcePath)) {
    missing.push(col.file);
    continue;
  }
  const source = readFileSync(sourcePath, "utf8");
  const blocks = source.split(/\n(?=## \d+\. )/).slice(1);
  let n = 0;
  for (const block of blocks) {
    const head = block.match(/^## (\d+)\. (.+)$/m);
    if (!head) continue;
    const kind = field(block, "종류");
    const channel = field(block, "채널");
    const url = field(block, "주소");
    const declaredSource = field(block, "출처유형");
    const asOf = field(block, "기준일");
    const caution = field(block, "현행주의");
    const rawTitle = head[2].trim();
    const title = cleanTitle(rawTitle);
    const guide = section(block, "소스 가이드");
    const kw = guide.match(/^- 핵심 주제: (.+)$/m);
    const keywords = kw ? kw[1].split("·").map((s) => s.trim()).filter(Boolean) : [];
    const summary = guide.replace(/^- 핵심 주제: .+$/m, "").replace(/\*\*/g, "").trim();
    let body = section(block, "본문");
    if (channel === "조달청 나라장터") body = fixG2bTranscript(body.replace(/\s+[a-zA-Z]$/, ""));
    body = cleanBody(body, kind, title);
    if (body.length < 30 && summary.length < 30) continue; // 내용이 없는 항목

    // 겹치는 문서 찾기: 주소와 제목이 같거나, 제목이 같고 분량이 거의 같으면(±3%) 같은 문서로 봅니다.
    const parts = splitParts(body);
    const chars = parts.reduce((a, p) => a + p.length, 0);
    const tkey = title.replace(/\s+/g, "");
    const dup =
      (url && seen.get(url + "|" + tkey)) ||
      docs.find((d) => d.title.replace(/\s+/g, "") === tkey && Math.abs(d.chars - chars) <= Math.max(d.chars, chars) * 0.03);
    if (dup) {
      if (!dup.collections.includes(col.key)) dup.collections.push(col.key);
      continue;
    }
    n++;
    const doc = {
      id: `${col.prefix}${String(n).padStart(3, "0")}`,
      title,
      collections: [col.key],
      kind,
      source: declaredSource || sourceType(kind, url, channel, title),
      asOf,
      caution,
      series: /완벽가이드/.test(rawTitle) ? "나라장터 완벽가이드" : "",
      url,
      keywords,
      summary,
      parts,
      chars,
    };
    if (url) seen.set(url + "|" + tkey, doc);
    docs.push(doc);
  }
}

// 분야 분류
for (const d of docs) {
  d.categories = categories
    .filter((c) => !c.collections || c.collections.some((k) => d.collections.includes(k)))
    .filter((c) => {
      if (c.allInCollections) return true; // 묶음 전체를 이 분야로
      const text = c.fields === "title+keywords" ? d.title + " " + d.keywords.join(" ") : d.title;
      const head = d.summary + " " + (d.parts[0] || "").slice(0, 80);
      return c.match.some((w) => text.includes(w)) || (c.matchText || []).some((w) => head.includes(w));
    })
    .map((c) => c.name);
  if (d.categories.length === 0) d.categories.push("기타");
}

// ---------------- 검색 색인 ----------------
// 한국어는 띄어쓰기가 들쭉날쭉해서(예: "나라 장터"/"나라장터") 공백을 빼고 두 글자씩 잘라 색인합니다.
function bigrams(text) {
  const s = text.toLowerCase().replace(/[^0-9a-z가-힣]+/g, "");
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
const colName = Object.fromEntries(collections.map((c) => [c.key, c.name]));

// 색인 단위: 문서마다 "머리(제목·주제·분야·요약)" 1개 + 본문 조각 여러 개
const units = []; // [docIndex, part]  part=-1 이면 머리
const unitTf = [];
docs.forEach((d, di) => {
  const tf = {};
  const add = (text, w) => {
    for (const g of bigrams(text)) tf[g] = (tf[g] || 0) + w;
  };
  add(d.title, 4);
  add(d.keywords.join(" "), 2.5);
  add(d.categories.join(" "), 2);
  add(d.collections.map((k) => colName[k]).join(" "), 1);
  add(d.summary, 1.5);
  units.push([di, -1]);
  unitTf.push(tf);
  d.parts.forEach((p, pi) => {
    const t = {};
    for (const g of bigrams(p)) t[g] = (t[g] || 0) + 1;
    units.push([di, pi]);
    unitTf.push(t);
  });
});

// 본문 조각은 중요한 두 글자 묶음만 남겨 색인 크기를 줄입니다(머리는 전부 색인).
const df = {};
for (const tf of unitTf) for (const g in tf) df[g] = (df[g] || 0) + 1;
const U = units.length;
const postings = {};
const lastU = {};
const unitLen = [];
units.forEach(([, part], u) => {
  let entries = Object.entries(unitTf[u]);
  const len = entries.reduce((a, [, v]) => a + v, 0);
  unitLen.push(Math.round(len));
  if (part >= 0 && entries.length > BODY_TERMS_PER_PART) {
    entries = entries
      .map(([g, v]) => [g, v, (1 + Math.log(v)) * Math.log(U / df[g])])
      .sort((a, b) => b[2] - a[2])
      .slice(0, BODY_TERMS_PER_PART);
  }
  for (const [g, v] of entries) {
    const val = Math.round(v * 10) / 10;
    // 용량 절약: 색인 단위 번호는 앞 항목과의 차이로, 빈도 1은 생략
    const du = u - (lastU[g] ?? 0);
    lastU[g] = u;
    const e = val === 1 ? `${du}` : `${du},${val}`;
    postings[g] = postings[g] ? `${postings[g]};${e}` : e;
  }
});
const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(arr.length, 1);
const headLens = units.map(([, p], u) => (p < 0 ? unitLen[u] : null)).filter((v) => v !== null);
const partLens = units.map(([, p], u) => (p >= 0 ? unitLen[u] : null)).filter((v) => v !== null);

// ---------------- 저장 ----------------
const builtAt = new Date().toISOString().slice(0, 10);
const index = {
  builtAt,
  collections: collections
    .filter((c) => !missing.includes(c.file))
    .map(({ key, name, description }) => ({ key, name, description })),
  categories: [...new Set(docs.flatMap((d) => d.categories))].map((name) => ({
    name,
    description: (categories.find((c) => c.name === name) || {}).description || "",
  })),
  synonyms: corrections.synonyms,
  docs: docs.map((d) => ({
    id: d.id,
    title: d.title,
    collections: d.collections,
    categories: d.categories,
    kind: d.kind,
    source: d.source,
    url: d.url,
    asOf: d.asOf,
    caution: d.caution,
    keywords: d.keywords,
    summary: d.summary,
    parts: d.parts.length,
    chars: d.chars,
  })),
  units,
  postings,
  unitLen,
  avgHead: avg(headLens),
  avgPart: avg(partLens),
};
writeFileSync(join(root, "src/index-data.json"), JSON.stringify(index));

rmSync(join(root, "public/docs"), { recursive: true, force: true });
mkdirSync(join(root, "public/docs"), { recursive: true });
for (const d of docs) {
  const { chars, ...rest } = d;
  writeFileSync(join(root, `public/docs/${d.id}.json`), JSON.stringify(rest));
}

const byCol = {};
for (const d of docs) for (const k of d.collections) byCol[k] = (byCol[k] || 0) + 1;
const byCat = {};
for (const d of docs) for (const c of d.categories) byCat[c] = (byCat[c] || 0) + 1;
console.log(`문서 ${docs.length}개 (자료 묶음별 ${JSON.stringify(byCol)}), 색인 단위 ${U}개, 두 글자 묶음 ${Object.keys(postings).length}개`);
console.log(byCat);
if (missing.length) console.log(`원본 파일이 없어 건너뛴 묶음: ${missing.join(", ")}`);
