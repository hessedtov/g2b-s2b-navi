// 이용 기록 통계를 보여 줍니다.
// 사용법: npm run stats            (최근 30일)
//        npm run stats -- 7       (최근 7일)
//        npm run stats -- 30 --local   (npm run dev 로 쌓인 내 컴퓨터 기록)
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const days = Math.max(parseInt(args.find((a) => /^\d+$/.test(a)) ?? "30", 10), 1);
const where = args.includes("--local") ? "--local" : "--remote";
const DB = "g2b-s2b-navi-logs";
const since = `datetime('now', '-${days} days')`;

const QUERIES = [
  ["도구별 사용 건수", `SELECT tool AS 도구, COUNT(*) AS 건수 FROM usage_log WHERE ts >= ${since} GROUP BY tool ORDER BY 건수 DESC`],
  ["날짜별 사용 건수 (한국 시간)", `SELECT date(ts, '+9 hours') AS 날짜, COUNT(*) AS 건수 FROM usage_log WHERE ts >= ${since} GROUP BY 날짜 ORDER BY 날짜`],
  ["많이 찾은 검색어 20", `SELECT query AS 검색어, COUNT(*) AS 횟수 FROM usage_log WHERE tool = 'search_guides' AND ts >= ${since} GROUP BY query ORDER BY 횟수 DESC LIMIT 20`],
  ["결과가 0건이었던 검색어 (자료 보강 후보)", `SELECT query AS 검색어, COUNT(*) AS 횟수 FROM usage_log WHERE tool = 'search_guides' AND result_count = 0 AND ts >= ${since} GROUP BY query ORDER BY 횟수 DESC LIMIT 20`],
  ["많이 읽힌 자료 20", `SELECT doc_id AS 자료ID, COUNT(*) AS 횟수 FROM usage_log WHERE tool = 'get_guide' AND is_error = 0 AND ts >= ${since} GROUP BY doc_id ORDER BY 횟수 DESC LIMIT 20`],
  ["검색에서 지정한 자료 묶음", `SELECT collection AS 묶음, COUNT(*) AS 횟수 FROM usage_log WHERE collection IS NOT NULL AND ts >= ${since} GROUP BY collection ORDER BY 횟수 DESC`],
  ["오류 건수", `SELECT tool AS 도구, COUNT(*) AS 건수 FROM usage_log WHERE is_error = 1 AND ts >= ${since} GROUP BY tool`],
];

console.log(`계약내비 이용 통계 — 최근 ${days}일 (${where === "--local" ? "내 컴퓨터" : "운영 서버"})\n`);
for (const [title, sql] of QUERIES) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", DB, where, "--json", "--command", sql], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const rows = JSON.parse(out)[0]?.results ?? [];
  console.log(`## ${title}`);
  if (rows.length) console.table(rows);
  else console.log("(없음)");
  console.log("");
}
