import type { DrillMode, DrillOptions, PracticeCategory } from '../types';
import { generateContestPrompt } from './contestEngine';
import { getWordsForLanguage } from './languageWords';
import { getBookChapter } from './openSourceBooks';
import { generateThemeWords } from './themePacks';

export type CodeDrillMode =
  | 'code_ts'
  | 'code_py'
  | 'code_rust'
  | 'code_js'
  | 'code_go'
  | 'code_cpp'
  | 'code_sql'
  | 'code_bash';

export const CODE_MODES: { id: CodeDrillMode; label: string; shortLabel: string }[] = [
  { id: 'code_ts', label: 'TypeScript', shortLabel: 'TS' },
  { id: 'code_py', label: 'Python', shortLabel: 'Python' },
  { id: 'code_rust', label: 'Rust', shortLabel: 'Rust' },
  { id: 'code_js', label: 'JavaScript', shortLabel: 'JS' },
  { id: 'code_go', label: 'Go', shortLabel: 'Go' },
  { id: 'code_cpp', label: 'C++', shortLabel: 'C++' },
  { id: 'code_sql', label: 'SQL', shortLabel: 'SQL' },
  { id: 'code_bash', label: 'Bash', shortLabel: 'Bash' },
];

export function isCodeDrillMode(mode: DrillMode): mode is CodeDrillMode {
  return mode.startsWith('code_');
}

export function isTimedDrillMode(mode: DrillMode): boolean {
  return mode === '15s' || mode === '30s' || mode === '60s';
}

export function getCategoryForDrillMode(mode: DrillMode): PracticeCategory {
  if (isCodeDrillMode(mode)) return 'code';
  if (mode === 'theme') return 'themes';
  if (mode === 'book') return 'books';
  if (mode === 'contest') return 'contest';
  if (mode === 'custom') return 'custom';
  return 'words';
}

const TS_RUST_SNIPPETS = [
  `const solveHomography = (src: Point2D[], dst: Point2D[]): number[] => {\n  const matrix: number[][] = [];\n  for (let i = 0; i < 4; i++) {\n    matrix.push([src[i].x, src[i].y, 1, 0, 0, 0]);\n  }\n  return matrix.flat();\n};`,
  `pub fn interpolate_frame(prev: &[f32; 3], next: &[f32; 3], alpha: f32) -> [f32; 3] {\n    [\n        prev[0] + (next[0] - prev[0]) * alpha,\n        prev[1] + (next[1] - prev[1]) * alpha,\n        prev[2] + (next[2] - prev[2]) * alpha,\n    ]\n}`,
  `interface RingBuffer<T> {\n  capacity: number;\n  items: Array<T | null>;\n  push(item: T): void;\n  latest(): T | undefined;\n}`,
  `export async function retryWithBackoff<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {\n  let lastErr: unknown;\n  for (let i = 0; i < attempts; i++) {\n    try { return await fn(); } catch (err) { lastErr = err; }\n  }\n  throw lastErr;\n}`,
  `fn normalize_vector(v: &[f64]) -> Vec<f64> {\n    let norm = v.iter().map(|x| x * x).sum::<f64>().sqrt();\n    if norm < 1e-9 { return vec![0.0; v.len()]; }\n    v.iter().map(|x| x / norm).collect()\n}`,
  `type Result<T, E = Error> =\n  | { ok: true; value: T }\n  | { ok: false; error: E };\n\nconst unwrap = <T>(res: Result<T>): T => {\n  if (!res.ok) throw res.error;\n  return res.value;\n};`,
  `pub struct MovingWindow {\n    samples: std::collections::VecDeque<f64>,\n    limit: usize,\n}\n\nimpl MovingWindow {\n    pub fn mean(&self) -> f64 {\n        self.samples.iter().sum::<f64>() / self.samples.len().max(1) as f64\n    }\n}`,
  `export function debounce<Args extends unknown[]>(fn: (...args: Args) => void, waitMs: number) {\n  let timer: number | undefined;\n  return (...args: Args) => {\n    window.clearTimeout(timer);\n    timer = window.setTimeout(() => fn(...args), waitMs);\n  };\n}`,
  `match key_event.finger {\n    Some(f) if f == expected => metrics.record_hit(latency_ms),\n    Some(actual) => metrics.record_drift(expected, actual),\n    None => metrics.record_fallback(),\n}`,
  `const clamp = (val: number, min: number, max: number): number =>\n  Math.min(max, Math.max(min, val));\n\nconst lerp = (a: number, b: number, t: number): number => a + (b - a) * clamp(t, 0, 1);`,
];

const PYTHON_SNIPPETS = [
  `def compute_wpm(chars: int, elapsed_sec: float) -> float:\n    if elapsed_sec <= 0.0:\n        return 0.0\n    words = chars / 5.0\n    return round(words / (elapsed_sec / 60.0), 2)`,
  `class SensorFusionEngine:\n    def __init__(self, window_ms: int = 150):\n        self.window_ms = window_ms\n        self.buffer: list[tuple[float, list[float]]] = []\n\n    def ingest(self, ts: float, landmarks: list[float]) -> None:\n        self.buffer.append((ts, landmarks))`,
  `def exponential_decay(scores: dict[str, float], factor: float = 0.85) -> dict[str, float]:\n    return {\n        key: round(val * factor, 3)\n        for key, val in scores.items()\n        if val * factor >= 0.2\n    }`,
  `from dataclasses import dataclass\n\n@dataclass(frozen=True)\nclass KeyBox:\n    code: str\n    x: float\n    y: float\n    width: float\n    height: float`,
  `def sliding_mean(values: list[float], window: int) -> list[float]:\n    if window <= 0 or not values:\n        return []\n    return [\n        sum(values[max(0, i - window + 1):i + 1]) / min(i + 1, window)\n        for i in range(len(values))\n    ]`,
  `async def stream_batches(items: list[str], size: int = 32):\n    for idx in range(0, len(items), size):\n        yield items[idx:idx + size]`,
  `def cosine_similarity(a: list[float], b: list[float]) -> float:\n    dot = sum(x * y for x, y in zip(a, b))\n    norm_a = sum(x * x for x in a) ** 0.5\n    norm_b = sum(y * y for y in b) ** 0.5\n    return dot / max(1e-9, norm_a * norm_b)`,
  `def rank_weaknesses(errors: dict[str, int], top_k: int = 5) -> list[tuple[str, int]]:\n    ranked = sorted(errors.items(), key=lambda kv: (-kv[1], kv[0]))\n    return ranked[:top_k]`,
  `try:\n    payload = json.loads(raw_text)\nexcept json.JSONDecodeError as exc:\n    raise ValueError(f"Invalid backup payload: {exc}") from exc`,
  `def normalize_point(x: float, y: float, width: int, height: int) -> tuple[float, float]:\n    return (max(0.0, min(1.0, x / width)), max(0.0, min(1.0, y / height)))`,
];

const RUST_SNIPPETS = [
  `pub fn interpolate_frame(prev: &[f32; 3], next: &[f32; 3], alpha: f32) -> [f32; 3] {\n    [\n        prev[0] + (next[0] - prev[0]) * alpha,\n        prev[1] + (next[1] - prev[1]) * alpha,\n        prev[2] + (next[2] - prev[2]) * alpha,\n    ]\n}`,
  `fn normalize_vector(v: &[f64]) -> Vec<f64> {\n    let norm = v.iter().map(|x| x * x).sum::<f64>().sqrt();\n    if norm < 1e-9 { return vec![0.0; v.len()]; }\n    v.iter().map(|x| x / norm).collect()\n}`,
  `pub struct MovingWindow {\n    samples: std::collections::VecDeque<f64>,\n    limit: usize,\n}\n\nimpl MovingWindow {\n    pub fn mean(&self) -> f64 {\n        self.samples.iter().sum::<f64>() / self.samples.len().max(1) as f64\n    }\n}`,
  `match key_event.finger {\n    Some(f) if f == expected => metrics.record_hit(latency_ms),\n    Some(actual) => metrics.record_drift(expected, actual),\n    None => metrics.record_fallback(),\n}`,
  `pub async fn flush_striped_counter(pool: &PgPool, key: &str, delta: i64) -> Result<(), sqlx::Error> {\n    sqlx::query!("UPDATE global_counters SET value = value + $1 WHERE key = $2", delta, key)\n        .execute(pool)\n        .await?;\n    Ok(())\n}`,
];

const JS_SNIPPETS = [
  `export function debounce(fn, waitMs = 150) {\n  let timer = null;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), waitMs);\n  };\n}`,
  `export async function fetchWithTimeout(url, timeoutMs = 8000) {\n  const controller = new AbortController();\n  const id = setTimeout(() => controller.abort(), timeoutMs);\n  try {\n    const res = await fetch(url, { credentials: 'omit', signal: controller.signal });\n    return await res.json();\n  } finally {\n    clearTimeout(id);\n  }\n}`,
  `const groupBy = (items, getKey) =>\n  items.reduce((acc, item) => {\n    const key = getKey(item);\n    (acc[key] ??= []).push(item);\n    return acc;\n  }, {});`,
  `export function slidingBurstCount(timestamps, windowMs = 500) {\n  let left = 0;\n  let maxBurst = 0;\n  for (let right = 0; right < timestamps.length; right++) {\n    while (timestamps[right] - timestamps[left] > windowMs) left++;\n    maxBurst = Math.max(maxBurst, right - left + 1);\n  }\n  return maxBurst;\n}`,
  `const pipe = (...fns) => (initial) => fns.reduce((val, fn) => fn(val), initial);`,
];

const GO_SNIPPETS = [
  `func computeWPM(correctChars int, elapsedSec float64) int {\n\tif elapsedSec <= 0 {\n\t\treturn 0\n\t}\n\treturn int(math.Round((float64(correctChars) / 5.0) / (elapsedSec / 60.0)))\n}`,
  `type TokenBucket struct {\n\tmu     sync.Mutex\n\ttokens float64\n\trate   float64\n\tlast   time.Time\n}`,
  `func isPrivateHost(host string) bool {\n\tip := net.ParseIP(host)\n\tif ip == nil {\n\t\treturn strings.EqualFold(host, "localhost")\n\t}\n\treturn ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast()\n}`,
  `func handleBatch(ctx context.Context, db *pgxpool.Pool, batch TelemetryBatch) error {\n\tif !batch.HasRealCamera || batch.IsDemoMode {\n\t\treturn errors.New("camera_required")\n\t}\n\t_, err := db.Exec(ctx, "INSERT INTO verified_batches (id, delta) VALUES ($1, $2)", batch.ID, batch.Delta)\n\treturn err\n}`,
  `select {\ncase msg := <-updates:\n\tbroadcast(msg)\ncase <-ctx.Done():\n\treturn ctx.Err()\n}`,
];

const CPP_SNIPPETS = [
  `double computeVariance(const std::vector<double>& samples) {\n  if (samples.size() < 2) return 0.0;\n  double mean = std::accumulate(samples.begin(), samples.end(), 0.0) / samples.size();\n  double acc = 0.0;\n  for (double x : samples) acc += (x - mean) * (x - mean);\n  return acc / samples.size();\n}`,
  `template <typename T>\nclass RingBuffer {\n public:\n  explicit RingBuffer(size_t cap) : buf_(cap) {}\n  void push(const T& item) { buf_[head_++ % buf_.size()] = item; }\n private:\n  std::vector<T> buf_;\n  size_t head_ = 0;\n};`,
  `struct Point3D {\n  float x{0.0f};\n  float y{0.0f};\n  float z{0.0f};\n};`,
  `std::vector<float> trimSilence(const std::vector<float>& pcm, float threshold) {\n  auto first = std::find_if(pcm.begin(), pcm.end(), [&](float s) { return std::abs(s) >= threshold; });\n  if (first == pcm.end()) return {};\n  return std::vector<float>(first, pcm.end());\n}`,
  `constexpr uint64_t fnv1a(std::string_view text) {\n  uint64_t hash = 14695981039346656037ULL;\n  for (unsigned char ch : text) hash = (hash ^ ch) * 1099511628211ULL;\n  return hash;\n}`,
];

const SQL_SNIPPETS = [
  `SELECT u.handle, u.verified_keystrokes, u.elo_rating\nFROM users u\nWHERE u.verified_keystrokes > 0\nORDER BY u.verified_keystrokes DESC, u.id ASC\nLIMIT 50;`,
  `INSERT INTO contest_entries (contest_id, user_id, best_net_wpm, accuracy_pct)\nVALUES ($1, $2, $3, $4)\nON CONFLICT (contest_id, user_id)\nDO UPDATE SET best_net_wpm = GREATEST(contest_entries.best_net_wpm, EXCLUDED.best_net_wpm);`,
  `WITH ranked AS (\n  SELECT user_id, net_wpm, PERCENT_RANK() OVER (ORDER BY net_wpm ASC) AS pct\n  FROM typing_runs\n  WHERE has_real_camera = true\n)\nSELECT user_id, ROUND((1 - pct) * 100, 1) AS top_percent FROM ranked;`,
  `CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_runs_camera_lang\nON typing_runs (language, net_wpm DESC)\nWHERE has_real_camera = true;`,
  `UPDATE global_counters\nSET value = value + $1, updated_at = NOW()\nWHERE key = 'verified_keystrokes'\nRETURNING value;`,
];

const BASH_SNIPPETS = [
  `#!/usr/bin/env bash\nset -euo pipefail\nnpm run format:check && npm run lint && npm test && npm run build`,
  `git status --short && git diff --stat origin/main...HEAD`,
  `curl -sS -X POST "https://api.example.com/v1/telemetry/batches" \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '{"keystrokeCount":42}'`,
  `find src -type f -name "*.ts" | sort | xargs wc -l | tail -n 10`,
  `pg_dump --format=custom --no-owner "$DATABASE_URL" > "backup_$(date +%F).dump"`,
];

const CODE_SNIPPETS_BY_MODE: Record<CodeDrillMode, string[]> = {
  code_ts: TS_RUST_SNIPPETS,
  code_py: PYTHON_SNIPPETS,
  code_rust: RUST_SNIPPETS,
  code_js: JS_SNIPPETS,
  code_go: GO_SNIPPETS,
  code_cpp: CPP_SNIPPETS,
  code_sql: SQL_SNIPPETS,
  code_bash: BASH_SNIPPETS,
};

/** In a single-key drill, words with the key outweigh the rest three to one. */
const FOCUS_WORD_RATIO = 3;

const PUNCTUATION_SUFFIXES = [',', '.', ';', ':', '!', '?'];

function applyDecorations(word: string, index: number, options?: Partial<DrillOptions>): string {
  let out = word;
  if (options?.includeNumbers && index % 6 === 3) {
    const num = Math.floor(Math.random() * 900 + 10);
    return index % 12 === 3 ? String(num) : `${out}${num}`;
  }
  if (options?.includePunctuation && out.length > 0) {
    const first = out[0];
    const upper = first.toUpperCase();
    if (index % 9 === 0 && out.length > 2 && upper !== first) {
      out = upper + out.slice(1);
    }
    if (index % 5 === 4) {
      const punc = PUNCTUATION_SUFFIXES[index % PUNCTUATION_SUFFIXES.length];
      out = `${out}${punc}`;
    } else if (index % 11 === 7) {
      out = `"${out}"`;
    }
  }
  return out;
}

export function generateMoreWords(
  wordCount: number,
  mode: DrillMode,
  weakChars: Record<string, number> = {},
  weakBigrams: Record<string, number> = {},
  options?: Partial<DrillOptions>,
  prevWord = ''
): string[] {
  if (mode === 'theme') {
    return generateThemeWords(options?.themeId, wordCount, options, prevWord);
  }

  const words = getWordsForLanguage(options?.language);
  const scored = words.map((word) => {
    let weight = 1;
    if (mode === 'weakness') {
      for (const ch of word) {
        weight += (weakChars[ch] ?? weakChars[ch.toLowerCase()] ?? 0) * 4;
      }
      for (let i = 0; i < word.length - 1; i++) {
        const bg = word.slice(i, i + 2);
        weight += (weakBigrams[bg] ?? weakBigrams[bg.toLowerCase()] ?? 0) * 6;
      }
    }
    return { word, weight };
  });

  const focusKey = mode === 'weakness' ? options?.focusKey?.toLowerCase() : undefined;
  if (focusKey) {
    const focused = scored.filter((s) => s.word.toLowerCase().includes(focusKey));
    const sum = (items: typeof scored) => items.reduce((acc, s) => acc + s.weight, 0);
    const focusedWeight = sum(focused);
    if (focusedWeight > 0) {
      const boost = ((sum(scored) - focusedWeight) * FOCUS_WORD_RATIO) / focusedWeight;
      for (const item of focused) item.weight *= Math.max(1, boost);
    }
  }

  const totalWeight = scored.reduce((acc, s) => acc + s.weight, 0);
  const chosen: string[] = [];
  let lastRawWord = prevWord;

  for (let i = 0; i < wordCount; i++) {
    let picked = scored[0].word;
    for (let attempt = 0; attempt < 4; attempt++) {
      let r = Math.random() * totalWeight;
      for (const item of scored) {
        r -= item.weight;
        if (r <= 0) {
          picked = item.word;
          break;
        }
      }
      if (picked !== lastRawWord) break;
    }
    lastRawWord = picked;
    chosen.push(applyDecorations(picked, i, options));
  }

  return chosen;
}

export function generateTypingPrompt(
  mode: DrillMode,
  weakChars: Record<string, number> = {},
  weakBigrams: Record<string, number> = {},
  customText = '',
  options?: Partial<DrillOptions>
): string {
  if (mode === 'custom') {
    const trimmed = customText.trim();
    return trimmed.length > 0
      ? trimmed
      : 'Paste any custom code snippet, terminal workflow, or prose passage in the Custom Text editor to train real-world muscle memory.';
  }

  if (mode === 'book') {
    return getBookChapter(options?.bookId, options?.bookChapterIndex ?? 0).chapter.text;
  }

  if (mode === 'contest') {
    return generateContestPrompt(options?.contestCadence ?? 'daily', options?.language ?? 'en')
      .prompt;
  }

  if (isCodeDrillMode(mode)) {
    const pool = CODE_SNIPPETS_BY_MODE[mode];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const wordCount = mode === '15s' ? 40 : mode === '30s' ? 75 : mode === '60s' ? 130 : 50;
  return generateMoreWords(wordCount, mode, weakChars, weakBigrams, options).join(' ');
}
