-- 이용 기록 테이블 (계약내비)
CREATE TABLE IF NOT EXISTS usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,            -- 기록 시각(UTC, ISO 형식)
  tool TEXT NOT NULL,          -- search_guides / get_guide / list_guides
  query TEXT,                  -- 검색어(Claude가 만든 검색어, 최대 200자)
  collection TEXT,             -- 지정한 자료 묶음
  category TEXT,               -- 지정한 분야
  doc_id TEXT,                 -- 읽은 자료 ID (예: r001)
  part INTEGER,                -- 읽은 부분 번호
  result_count INTEGER,        -- 검색 결과 건수
  is_error INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_usage_ts ON usage_log(ts);
CREATE INDEX IF NOT EXISTS idx_usage_tool ON usage_log(tool);
