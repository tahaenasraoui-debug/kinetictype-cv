import type { DrillMode, DrillOptions } from '../types';
import { getWordsForLanguage } from './languageWords';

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

  if (mode === 'code_ts') {
    return TS_RUST_SNIPPETS[Math.floor(Math.random() * TS_RUST_SNIPPETS.length)];
  }

  if (mode === 'code_py') {
    return PYTHON_SNIPPETS[Math.floor(Math.random() * PYTHON_SNIPPETS.length)];
  }

  const wordCount = mode === '15s' ? 40 : mode === '30s' ? 75 : mode === '60s' ? 130 : 50;
  return generateMoreWords(wordCount, mode, weakChars, weakBigrams, options).join(' ');
}
