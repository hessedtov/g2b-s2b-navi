// 나라장터·S2B·학교행정 실무 가이드 MCP 서버 (Cloudflare Workers용)
// - 주소: https://<워커-이름>.<계정>.workers.dev/mcp
// - 방식: MCP Streamable HTTP, 상태 없음(stateless), JSON 응답
// - 검색 색인은 코드와 함께, 문서 전문은 정적 파일(public/docs)로 올라갑니다. 무료 플랜에서 동작합니다.

import DATA from "./index-data.json";

const SERVER_NAME = "g2b-s2b-navi";
const SERVER_TITLE = "계약내비";
const SERVER_VERSION = "2.4.0";
const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const { docs, units, postings, unitLen, avgHead, avgPart } = DATA;
const COLLECTION_NAMES = DATA.collections.map((c) => c.name);
const CATEGORY_NAMES = DATA.categories.map((c) => c.name);
const colByKey = Object.fromEntries(DATA.collections.map((c) => [c.key, c]));
const colKeyByName = Object.fromEntries(DATA.collections.map((c) => [c.name, c.key]));
const colNames = (d) => d.collections.map((k) => colByKey[k].name).join(", ");

const INSTRUCTIONS = `학교·공공기관 행정실 실무자를 위한 자료 모음입니다(학교 계약 실무 중심, 경기도교육청 자료 포함). 자료 묶음은 다음과 같습니다.
${DATA.collections.map((c) => `- ${c.name}: ${c.description} (${docs.filter((d) => d.collections.includes(c.key)).length}건)`).join("\n")}
자료 기준일: ${DATA.builtAt}

사용 순서:
1. search_guides로 관련 자료를 찾습니다. 질문의 핵심 낱말(예: "입찰서 제출", "S2B 견적서 접수", "연차수당 계산")로 찾으세요. 묶음을 알면 collection을 지정하면 더 정확합니다.
2. 결과의 요약만으로 답하지 말고, 관련 자료 1~3건을 get_guide로 읽은 뒤 답합니다. 긴 자료는 검색 결과가 알려 준 '관련 부분' 번호(part)를 지정해 읽습니다.
3. 무엇을 찾을지 모르겠으면 list_guides로 묶음·분야별 목차를 봅니다.
4. 수의계약 한도·견적 인원·계약보증금률·동일업체 계약 횟수처럼 금액·횟수 기준을 묻는 질문은 먼저 get_guide(id="r001")로 「학교 계약 현행 기준 요약」을 읽고, 다른 자료의 숫자와 다르면 현행 기준 요약과 법령·예규 원문을 따릅니다.

답변 규칙:
- 유튜브 자료의 본문은 대부분 음성 자동 전사본이라(슬기로운교행생활 묶음은 교정 정리본) 띄어쓰기·낱말이 틀린 곳이 있습니다. 문맥에 맞게 읽되, 화면·버튼 이름이 확실하지 않으면 "영상 기준"이라고 밝힙니다.
- 출처 유형을 봅니다. 공식 자료(조달청·S2B·교육청·법제처)를 우선하고, 민간 웹문서나 "직접 정리한 글"은 참고로만 쓰며 그렇다고 밝힙니다.
- 수의계약 한도·한시적 특례·수당 단가처럼 시기에 따라 바뀌는 내용은 자료의 기준일을 밝히고, 최신 법령·지침으로 확인하라고 안내합니다. 자료에 '현행 주의'가 붙어 있으면 그 내용을 답변에 반영합니다.
- 지방계약법 시행령의 한시적 특례(계약보증금 5% 등)는 2026.6.30. 종료되었습니다. 그 이전 자료의 특례 내용을 현행처럼 안내하지 않습니다.
- 행안부 예규 제395호(2026.11.6. 시행)의 동일업체 1인 견적 수의계약 건수·금액 제한은 지자체 기준이며, 교육청·공립학교는 교육부 장관이 정하는 기준과 경기도교육청 공문(2025.4.1. 시행: 1천만원 이상 1인 견적 동일업체 연 5회)을 함께 확인합니다.
- 경기도교육청 자료(경기도교육청 계약·감사 묶음)는 경기 기준이라 다른 시도와 다를 수 있습니다. "실무자료(비공식)"·"슬기로운교행생활(비공식)" 묶음은 공식 자료가 아니므로 화면·절차 참고용으로만 쓰고 그렇다고 밝힙니다.
- 수요기관(학교·기관 담당자)용 절차인지, 업체용 절차인지 구분해서 답합니다.
- 검색은 점수순이라 자료에 답이 없어도 결과가 나옵니다. 읽어 봐도 근거가 없으면 지어내지 말고 "이 자료에서는 확인하지 못했다"고 답합니다.
- 영상으로 보면 더 잘 이해되는 답변에는 영상 링크를 함께 줍니다. 화면 조작·메뉴 경로·버튼 순서(나라장터·S2B·K-에듀파인·나이스·NeaT·홈택스·위택스 등), 서식 작성·입력 순서, 계산 예시 풀이, 처음 배우는 업무의 전체 흐름을 묻는 질문이 그렇습니다. 검색·읽기 결과에 "🎬 영상 시청 권장"이 붙은 자료를 근거로 썼다면 반드시 넣습니다.
  형식: 답변 본문 뒤에 "🎬 영상으로 보기" 제목을 두고 1~3건을 "- [영상 제목](주소) — 무엇을 보면 되는지 한 줄"로 적습니다. 근거로 읽은 영상만 넣고, 읽지 않은 영상이나 주소를 지어내지 않습니다. 영상 화면은 촬영 당시 기준이라 지금 화면과 다를 수 있다고 덧붙입니다.
- 답변 끝에는 "📎 근거" 제목 아래 근거로 쓴 자료를 모두 "- [제목](주소)" 형식으로 적어, 질문한 사람이 원문을 직접 확인할 수 있게 합니다(주소가 없는 자료는 제목과 ID만). 영상이 "🎬 영상으로 보기"에 이미 있으면 근거에서는 제목만 적어도 됩니다.`;

// ---------------- 검색 ----------------
const STOPWORDS = new Set([
  "방법", "어떻게", "어디서", "어디", "어디에", "무엇", "뭐", "뭔가", "어떤", "언제", "왜", "좀", "그", "이", "저",
  "알려줘", "알려주세요", "궁금", "궁금해", "있어", "있나요", "없어", "봐", "해", "줘", "때", "살", "수", "것", "거",
  "하고", "싶어", "싶은", "싶습니다", "법", "절차", "하는", "되나요", "돼", "가능", "가능해", "나라장터에서",
  "뭐가", "필요해", "필요한", "필요", "준비물", "해야", "하나요", "있는", "대해", "관련",
]);
const ENDINGS = /(하려면|하는법|하는|하고|하면|해야|해서|하기|하나요|해요|합니다|했는데|할때|되나요|되는|하세요|에서는|에서|으로는|으로|에게|한테|까지|부터|은|는|을|를|에|로)$/;

function bigrams(text) {
  const s = text.toLowerCase().replace(/[^0-9a-z가-힣]+/g, "");
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

function queryTerms(query) {
  return String(query)
    .split(/[\s,.?!·/~()]+/)
    .map((w) => w.replace(/[^0-9a-zA-Z가-힣]/g, ""))
    .filter(Boolean)
    .map((w) => (w.length > 2 ? w.replace(ENDINGS, "") : w))
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function expandQuery(query) {
  // 질문 낱말(가중치 1) + 같은 뜻 낱말(가중치 0.5). 낱말마다 따로 두 글자씩 자릅니다.
  const weights = new Map();
  const add = (text, w) => {
    for (const g of bigrams(text)) weights.set(g, Math.max(weights.get(g) || 0, w));
  };
  const terms = queryTerms(query);
  if (terms.length === 0) add(query, 1);
  for (const t of terms) add(t, 1);
  const q = query.replace(/\s+/g, "").toLowerCase();
  for (const group of DATA.synonyms) {
    if (group.some((t) => q.includes(t.replace(/\s+/g, "").toLowerCase()))) for (const t of group) add(t, 0.5);
  }
  return weights;
}

const parsedPostings = new Map();
function getPostings(g) {
  if (parsedPostings.has(g)) return parsedPostings.get(g);
  const raw = postings[g];
  const list = raw
    ? (() => {
        // 색인 단위 번호는 앞 항목과의 차이로 저장되어 있고, 빈도 1은 생략되어 있습니다.
        let u = 0;
        return raw.split(";").map((e) => {
          const k = e.indexOf(",");
          u += k < 0 ? +e : +e.slice(0, k);
          return [u, k < 0 ? 1 : +e.slice(k + 1)];
        });
      })()
    : null;
  parsedPostings.set(g, list);
  return list;
}

// 공식 자료를 조금 앞세우고, 출처가 불분명한 자료는 조금 뒤로 보냅니다.
function sourceWeight(src) {
  if (/법령·예규·공문 근거/.test(src)) return 1.2;
  if (/공식|교육청|법령|공공기관|조달청 나라장터|지정정보처리장치S2B|K-에듀파인/.test(src)) return 1.15;
  if (/직접 정리|민간/.test(src)) return 0.9;
  return 1;
}

function search(query, { collection, category, limit = 5 } = {}) {
  const qw = expandQuery(query);
  const U = units.length;
  const k1 = 1.2;
  const b = 0.5;
  const unitScore = new Float64Array(U);
  const unitMask = new Map(); // 질문 낱말(두 글자) 중 무엇이 맞았는지
  let bit = 0;
  let qCount = 0;
  for (const [g, w] of qw) {
    const myBit = w === 1 && bit < 30 ? 1 << bit++ : 0;
    if (myBit) qCount++;
    const list = getPostings(g);
    if (!list) continue;
    const idf = Math.log(1 + (U - list.length + 0.5) / (list.length + 0.5));
    for (const [u, tf] of list) {
      const avg = units[u][1] < 0 ? avgHead : avgPart;
      unitScore[u] += (w * idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * unitLen[u]) / avg));
      if (myBit) unitMask.set(u, (unitMask.get(u) || 0) | myBit);
    }
  }
  qCount = qCount || 1;

  // 문서 점수 = 머리(제목·주제·요약) 점수 + 가장 잘 맞는 본문 조각 점수
  const perDoc = new Map();
  for (let u = 0; u < U; u++) {
    if (unitScore[u] <= 0) continue;
    const [di, part] = units[u];
    let r = perDoc.get(di);
    if (!r) perDoc.set(di, (r = { head: 0, headMask: 0, best: 0, bestPart: -1, bestMask: 0 }));
    if (part < 0) {
      r.head = unitScore[u];
      r.headMask = unitMask.get(u) || 0;
    } else if (unitScore[u] > r.best) {
      r.best = unitScore[u];
      r.bestPart = part;
      r.bestMask = unitMask.get(u) || 0;
    }
  }
  const colKey = collection ? colKeyByName[collection] || collection : null;
  const qNoSpace = String(query).replace(/\s+/g, "").toLowerCase();
  const results = [];
  for (const [di, r] of perDoc) {
    const d = docs[di];
    if (colKey && !d.collections.includes(colKey)) continue;
    if (category && !d.categories.includes(category)) continue;
    const mask = r.headMask | r.bestMask;
    let matched = 0;
    for (let m = mask; m; m &= m - 1) matched++;
    const coverage = matched / qCount;
    let score = (r.head + r.best) * (0.4 + 0.6 * coverage) * sourceWeight(d.source);
    if (d.title.replace(/\s+/g, "").toLowerCase().includes(qNoSpace)) score *= 1.5;
    results.push({ di, score, coverage, part: r.bestPart });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

// ---------------- 문서 전문 (정적 파일) ----------------
const docCache = new Map();
async function loadDoc(env, origin, id) {
  if (docCache.has(id)) return docCache.get(id);
  if (!env || !env.ASSETS) throw new Error("문서 저장소(ASSETS)가 연결되지 않았습니다. wrangler.toml의 [assets] 설정을 확인하세요.");
  const res = await env.ASSETS.fetch(new Request(`${origin}/docs/${id}.json`));
  if (!res.ok) throw new Error(`문서 ${id}를 불러오지 못했습니다(${res.status}).`);
  const doc = await res.json();
  if (docCache.size > 60) docCache.delete(docCache.keys().next().value);
  docCache.set(id, doc);
  return doc;
}

function findDocMeta(id) {
  const s = String(id ?? "").trim().toLowerCase();
  return docs.find((d) => d.id === s) || docs.find((d) => d.title === String(id).trim());
}

function snippet(text, query) {
  const tokens = queryTerms(query).sort((a, b) => b.length - a.length);
  for (const t of tokens) {
    const pos = text.indexOf(t);
    if (pos >= 0) {
      const start = Math.max(0, pos - 60);
      return (start > 0 ? "…" : "") + text.slice(start, pos + 140).replace(/\s+/g, " ").trim() + "…";
    }
  }
  return text.slice(0, 160).replace(/\s+/g, " ").trim() + "…";
}

function partLabel(text) {
  const lines = text.split("\n");
  const first = lines.find((l) => (l.match(/[가-힣]/g) || []).length >= 6) || lines.find((l) => l.trim().length > 3) || text;
  return first.replace(/\s+/g, " ").trim().slice(0, 50);
}

// ---------------- 도구 ----------------
const TOOLS = [
  {
    name: "search_guides",
    title: "실무 자료 검색",
    description:
      `학교 행정 실무 자료(${COLLECTION_NAMES.join(", ")})를 검색합니다. 관련도 순으로 자료 ID, 제목, 출처 유형, 요약, 관련 부분과 본문 일부, 원문 주소(유튜브는 영상 링크와 시청 권장 여부)를 돌려줍니다. 답하기 전에 get_guide로 읽으세요.`,
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "찾을 내용. 예: '입찰서 제출 방법', 'S2B 1인 수의 견적서 접수', '교육공무직 연차수당'" },
        collection: { type: "string", enum: COLLECTION_NAMES, description: "자료 묶음을 좁힐 때만 지정(선택)" },
        category: { type: "string", enum: CATEGORY_NAMES, description: "분야를 좁힐 때만 지정(선택)" },
        limit: { type: "integer", minimum: 1, maximum: 10, default: 5, description: "결과 개수(기본 5)" },
      },
      required: ["query"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_guide",
    title: "자료 읽기",
    description:
      "자료 한 건을 읽습니다. id는 search_guides·list_guides 결과의 ID(예: g066, s004, h022)입니다. 여러 부분으로 나뉜 긴 자료는 part(1부터)를 지정하면 그 부분을 돌려주고, 지정하지 않으면 요약·부분 목차·첫 부분을 돌려줍니다.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "자료 ID. 예: g066" },
        part: { type: "integer", minimum: 1, description: "읽을 부분 번호(긴 자료만, 선택)" },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_guides",
    title: "목차 보기",
    description: "자료 묶음과 분야 목록을 보여 줍니다. collection이나 category를 주면 해당 자료의 제목 목록을 보여 줍니다.",
    inputSchema: {
      type: "object",
      properties: {
        collection: { type: "string", enum: COLLECTION_NAMES, description: "볼 자료 묶음(선택)" },
        category: { type: "string", enum: CATEGORY_NAMES, description: "볼 분야(선택)" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

// 유튜브 자료 중 화면 조작·절차·계산을 보여 주는 영상(답변에 링크를 함께 주면 좋은 영상)
const isVideo = (d) => d.kind === "유튜브" && /youtu\.?be/.test(d.url || "");
const WATCH_RE = /따라\s?하기|실습|화면|메뉴|시스템|입력|등록|작성|접수|제출|조회|신청|발급|처리|정산|계산|산출|산정|방법|절차|순서|흐름|가이드|매뉴얼|A to Z|에듀파인|나이스|NEIS|나라장터|S2B|학교장터|NeaT|eaT|홈택스|위택스|온비드|투찰|견적|납품|검수|결산|추경|원천세|연말정산|급여|호봉|수당|계약|심사|조달요청|2단계|쇼핑몰|사용허가|점검|예산|출납|업무추진비|여비|경조사비|공유재산|파일 보관|누수/i;
const watchWorthy = (d) => isVideo(d) && WATCH_RE.test(`${d.title} ${(d.keywords || []).join(" ")}`);

function metaLines(d) {
  return [
    `- 자료 묶음: ${colNames(d)} · 분야: ${d.categories.join(", ")}`,
    `- 출처 유형: ${d.source}${d.kind && d.kind !== "유튜브" ? ` (${d.kind})` : ""}`,
    ...(isVideo(d)
      ? [`- 🎬 영상: [${d.title}](${d.url})`, ...(watchWorthy(d) ? ["- 🎬 영상 시청 권장: 화면·절차·계산을 보여 주는 영상입니다. 이 자료를 근거로 답하면 영상 링크를 함께 주세요."] : [])]
      : [d.url ? `- 원문: ${d.url}` : `- 원문: 주소 없음`]),
    ...(d.asOf ? [`- 기준일: ${d.asOf}`] : []),
    ...(d.caution ? [`- ⚠ 현행 주의: ${d.caution}`] : []),
  ];
}

async function toolSearch({ query, collection, category, limit }, ctx) {
  if (!query || !String(query).trim()) throw new Error("query를 입력하세요.");
  if (collection && !COLLECTION_NAMES.includes(collection)) collection = undefined;
  if (category && !CATEGORY_NAMES.includes(category)) category = undefined;
  const n = Math.min(Math.max(parseInt(limit ?? 5, 10) || 5, 1), 10);
  const res = search(String(query), { collection, category, limit: n });
  ctx.resultCount = res.length;
  if (res.length === 0) {
    return `"${query}"와 관련된 자료를 찾지 못했습니다. 다른 낱말로 다시 찾거나 list_guides로 목차를 확인하세요.`;
  }
  const full = await Promise.all(res.map((r) => loadDoc(ctx.env, ctx.origin, docs[r.di].id).catch(() => null)));
  const lines = [`"${query}" 검색 결과 ${res.length}건 (관련도 순)`, ""];
  res.forEach((r, k) => {
    const d = docs[r.di];
    lines.push(`### ${k + 1}. [${d.id}] ${d.title}`);
    lines.push(...metaLines(d));
    lines.push(`- 질문 낱말 일치율: ${Math.round(r.coverage * 100)}%`);
    lines.push(`- 요약: ${d.summary.slice(0, 220)}${d.summary.length > 220 ? "…" : ""}`);
    const doc = full[k];
    if (doc) {
      const p = r.part >= 0 ? r.part : 0;
      if (d.parts > 1) lines.push(`- 관련 부분: ${p + 1}/${d.parts} → get_guide(id="${d.id}", part=${p + 1})`);
      lines.push(`- 본문 일부: ${snippet(doc.parts[p] || "", String(query))}`);
    }
    lines.push("");
  });
  lines.push("※ 답하기 전에 get_guide로 관련 자료를 읽으세요.");
  return lines.join("\n");
}

async function toolGet({ id, part }, ctx) {
  const meta = findDocMeta(id);
  if (!meta) throw new Error(`'${id}'에 해당하는 자료를 찾지 못했습니다. search_guides나 list_guides의 ID(예: g066)를 쓰세요.`);
  const d = await loadDoc(ctx.env, ctx.origin, meta.id);
  const total = d.parts.length;
  const head = [`# [${d.id}] ${d.title}`, "", ...metaLines(meta)];
  if (d.keywords.length) head.push(`- 핵심 주제: ${d.keywords.join(" · ")}`);
  const note = d.kind !== "유튜브" ? "" : /교정/.test(d.source) ? " (유튜브 영상을 사람이 교정·정리한 글 — 화면·메뉴는 영상 당시 기준)" : " (영상 음성 자동 전사본 — 띄어쓰기·낱말 오류가 있을 수 있음)";

  if (part !== undefined && part !== null && total > 1) {
    const p = parseInt(part, 10);
    if (!(p >= 1 && p <= total)) throw new Error(`part는 1~${total} 사이여야 합니다.`);
    return [...head, "", `## 본문 ${p}/${total}부분${note}`, d.parts[p - 1], "", p < total ? `(다음: get_guide(id="${d.id}", part=${p + 1}))` : "(마지막 부분)", ...citeLines(meta)].join("\n");
  }
  const out = [...head, "", "## 요약", d.summary || "(요약 없음)", ""];
  if (total > 1) {
    out.push(`## 부분 목차 (전체 ${total}부분, part를 지정해 읽으세요)`);
    d.parts.forEach((p, i) => out.push(`${i + 1}. ${partLabel(p)}`));
    out.push("", `## 본문 1/${total}부분${note}`, d.parts[0]);
  } else {
    out.push(`## 본문${note}`, d.parts[0] || "(본문 없음)");
  }
  out.push(...citeLines(meta));
  return out.join("\n");
}

function citeLines(m) {
  if (!m.url) return ["", `📎 인용할 때: ${m.title} [${m.id}] (주소 없음)`];
  return ["", isVideo(m) ? `🎬 인용할 때: [${m.title}](${m.url})${watchWorthy(m) ? " — 화면·절차는 영상으로 함께 보도록 안내하세요" : ""}` : `📎 인용할 때: [${m.title}](${m.url})`];
}

function toolList({ collection, category }) {
  const colKey = collection ? colKeyByName[collection] : null;
  if (colKey || (category && CATEGORY_NAMES.includes(category))) {
    const list = docs.filter((d) => (!colKey || d.collections.includes(colKey)) && (!category || d.categories.includes(category)));
    const lines = [`## ${[collection, category].filter(Boolean).join(" · ")} (${list.length}건)`, ""];
    for (const d of list) lines.push(`- [${d.id}] ${d.title} (${d.source})`);
    return lines.join("\n");
  }
  const lines = [`${SERVER_TITLE} 목차 (총 ${docs.length}건, 기준일 ${DATA.builtAt})`, "", "## 자료 묶음"];
  for (const c of DATA.collections) {
    lines.push(`- ${c.name} (${docs.filter((d) => d.collections.includes(c.key)).length}건): ${c.description}`);
  }
  lines.push("", "## 분야 (category로 지정하면 제목 목록을 볼 수 있음)");
  for (const c of DATA.categories) {
    const cnt = docs.filter((d) => d.categories.includes(c.name)).length;
    lines.push(`- ${c.name} (${cnt}건)${c.description ? ": " + c.description : ""}`);
  }
  return lines.join("\n");
}

// ---------------- 이용 기록(선택) ----------------
// wrangler.toml에 D1(binding = "DB")을 연결했을 때만 기록합니다. 없으면 아무것도 하지 않습니다.
// 남기는 것: 시각·도구·검색어·묶음·분야·자료 ID·부분 번호·결과 건수·오류 여부. IP 등 접속 정보는 남기지 않습니다.
function logUsage(ctx, tool, args, info) {
  const db = ctx.env && ctx.env.DB;
  if (!db) return;
  const clip = (v, n) => (v === undefined || v === null || v === "" ? null : String(v).slice(0, n));
  const stmt = db
    .prepare("INSERT INTO usage_log (ts, tool, query, collection, category, doc_id, part, result_count, is_error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(
      new Date().toISOString(),
      tool,
      clip(args.query, 200),
      clip(args.collection, 50),
      clip(args.category, 50),
      clip(args.id, 20),
      Number.isFinite(parseInt(args.part, 10)) ? parseInt(args.part, 10) : null,
      Number.isFinite(info.resultCount) ? info.resultCount : null,
      info.isError ? 1 : 0
    );
  const p = stmt.run().catch(() => {});
  if (ctx.waitUntil) ctx.waitUntil(p);
}

const HANDLERS = { search_guides: toolSearch, get_guide: toolGet, list_guides: toolList };

// 서버가 켜질 때 한 번 미리 검색해 둡니다(무료 플랜의 요청당 CPU 10ms 안에 첫 요청도 끝나도록).
search("나라장터 입찰서 제출 방법");
search("S2B 수의계약 견적");

// ---------------- MCP(JSON-RPC) 처리 ----------------
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handleMessage(msg, ctx) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg?.id, -32600, "Invalid Request");
  if (msg.id === undefined || msg.id === null) return null; // 알림(notifications/*)은 응답하지 않음
  const { id, method, params = {} } = msg;
  switch (method) {
    case "initialize": {
      const v = SUPPORTED_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : SUPPORTED_VERSIONS[0];
      return rpcResult(id, {
        protocolVersion: v,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, title: SERVER_TITLE, version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: TOOLS });
    case "tools/call": {
      const fn = HANDLERS[params.name];
      if (!fn) return rpcError(id, -32602, `Unknown tool: ${params.name}`);
      const args = params.arguments || {};
      const callCtx = { ...ctx };
      try {
        const text = await fn(args, callCtx);
        logUsage(ctx, params.name, args, { resultCount: callCtx.resultCount, isError: false });
        return rpcResult(id, { content: [{ type: "text", text }], isError: false });
      } catch (e) {
        logUsage(ctx, params.name, args, { isError: true });
        return rpcResult(id, { content: [{ type: "text", text: String(e.message || e) }], isError: true });
      }
    }
    case "resources/list":
      return rpcResult(id, { resources: [] });
    case "prompts/list":
      return rpcResult(id, { prompts: [] });
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS } });

export default {
  async fetch(request, env, execCtx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if ((url.pathname === "/sources" || url.pathname === "/sources.html") && request.method === "GET") {
      // 자료 목록(출처) 페이지 — scripts/build-sources.mjs 가 만든 public/sources.html
      const r = await env.ASSETS.fetch(new Request(`${url.origin}/sources.html`));
      return new Response(r.body, { status: r.status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    }
    if (url.pathname === "/" && request.method === "GET") {
      const counts = DATA.collections.map((c) => `${c.name} ${docs.filter((d) => d.collections.includes(c.key)).length}건`).join(", ");
      return new Response(
        `${SERVER_TITLE} MCP 서버입니다.\n\nClaude 등에서 아래 주소를 커스텀 커넥터(원격 MCP 서버)로 추가하세요.\n${url.origin}/mcp\n\n자료: ${counts} (기준일 ${DATA.builtAt})\n\n자료 목록(출처): ${url.origin}/sources\n`,
        { headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS } }
      );
    }
    if (url.pathname !== "/mcp") return new Response("Not Found", { status: 404, headers: CORS });
    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json(rpcError(null, -32700, "Parse error"), 400);
    }
    const ctx = { env, origin: url.origin, waitUntil: execCtx ? (p) => execCtx.waitUntil(p) : null };
    if (Array.isArray(payload)) {
      const out = (await Promise.all(payload.map((m) => handleMessage(m, ctx)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
    }
    const out = await handleMessage(payload, ctx);
    return out ? json(out) : new Response(null, { status: 202, headers: CORS });
  },
};
