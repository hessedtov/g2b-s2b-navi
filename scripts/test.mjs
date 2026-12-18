// 공식 MCP 클라이언트로 서버를 시험합니다.
// 사용법: npm run dev 로 서버를 켠 뒤, 다른 창에서 npm test
//        배포한 서버를 시험하려면: node scripts/test.mjs https://school-admin-guide.<계정>.workers.dev/mcp

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = process.argv[2] || "http://localhost:8787/mcp";
const client = new Client({ name: "test-client", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));

console.log("서버:", client.getServerVersion());
const { tools } = await client.listTools();
console.log("도구:", tools.map((t) => t.name).join(", "));

const questions = [
  // 나라장터
  "입찰서 제출 방법",
  "모바일 인증서 등록",
  "공동수급 선금 청구",
  "개찰 결과는 어디서 봐?",
  // S2B
  "S2B에서 1인 수의계약 견적서 접수",
  "S2B 검수 처리하고 대금 결제",
  "에듀파인에서 S2B 품목전송",
  "교육행정전자서명 인증서 발급",
  "수의계약 한도 2인 견적",
  "여성기업 수의계약",
  // 행정역량+
  "교육공무직 연차수당 계산",
  "온비드로 불용품 매각",
  "출납폐쇄",
  "매점 자동판매기 사용허가",
  "교복 2단계 입찰",
  "연말정산 서류 검토",
];
for (const q of questions) {
  const r = await client.callTool({ name: "search_guides", arguments: { query: q, limit: 3 } });
  const t = r.content[0].text;
  const titles = [...t.matchAll(/^### \d+\. (.+)$/gm)].map((m) => m[1]);
  const cov = [...t.matchAll(/일치율: (\d+)%/g)].map((m) => m[1] + "%");
  console.log(`\nQ: ${q}\n${titles.map((x, i) => `  → ${x} (${cov[i]})`).join("\n")}`);
}

const doc = await client.callTool({ name: "get_guide", arguments: { id: "s004" } });
console.log("\nget_guide s004 (부분 목차 일부):\n" + doc.content[0].text.slice(0, 900));
const part = await client.callTool({ name: "get_guide", arguments: { id: "s004", part: 3 } });
console.log("\nget_guide s004 part 3 길이:", part.content[0].text.length, "자");
const list = await client.callTool({ name: "list_guides", arguments: {} });
console.log("\nlist_guides:\n" + list.content[0].text.slice(0, 700));
await client.close();
