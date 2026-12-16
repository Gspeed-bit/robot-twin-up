/**
 * Saving and loading recordings as files, so a motion can be shared, kept,
 * or analysed elsewhere (CSV opens in Excel, pandas, MATLAB…).
 *
 * JSON keeps a small header (format name + version) so a future version of the
 * app can recognise and migrate old files. CSV is just a header row and numbers.
 * Imports are treated as untrusted input: every row goes through parseFrame
 * (the same validation as the live stream), so a bad file can't break the arm.
 */
import { JOINT_NAMES, parseFrame, type Frame } from "./joints";

export const FILE_FORMAT = "robot-twin-recording";
export const FILE_VERSION = 1;
/** Imports longer than this are refused, to keep memory and the scrubber sane. */
export const MAX_IMPORT_MS = 10 * 60_000;

const COLUMNS = ["t", ...JOINT_NAMES] as const;
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
/** 0.01° is far below what you can see; rounding keeps files ~3× smaller. */
const compact = (f: Frame) => ({
  t: round(f.t, 1),
  base: round(f.base, 2),
  shoulder: round(f.shoulder, 2),
  elbow: round(f.elbow, 2),
  wrist: round(f.wrist, 2),
});

export function toJSON(frames: Frame[]): string {
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, units: { t: "ms", angles: "deg" }, frames: frames.map(compact) });
}

export function toCSV(frames: Frame[]): string {
  const rows = frames.map(compact).map((f) => COLUMNS.map((c) => f[c]).join(","));
  return [COLUMNS.join(","), ...rows].join("\n") + "\n";
}

export type ImportResult = { ok: true; frames: Frame[] } | { ok: false; error: string };

/** Reads a JSON or CSV recording (detected from the content, not the file name). */
export function parseRecording(text: string): ImportResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: "The file is empty" };
  const raw = trimmed.startsWith("{") || trimmed.startsWith("[") ? rowsFromJSON(trimmed) : rowsFromCSV(trimmed);
  if (typeof raw === "string") return { ok: false, error: raw };

  const frames: Frame[] = [];
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i] as Record<string, unknown> | null;
    // A row without a time would get "now" from parseFrame, which makes no sense in a file
    if (!row || typeof row.t !== "number" || !Number.isFinite(row.t)) return { ok: false, error: `Row ${i + 1} has no valid time` };
    const f = parseFrame(row);
    if (!f) return { ok: false, error: `Row ${i + 1} is missing a joint angle` };
    frames.push(f);
  }
  if (frames.length < 2) return { ok: false, error: "A recording needs at least 2 frames" };
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].t < frames[i - 1].t) return { ok: false, error: `Times go backwards at row ${i + 1}` };
  }
  // Start the clock at 0, whatever the file used (e.g. epoch times from the live stream)
  const t0 = frames[0].t;
  const shifted = frames.map((f) => ({ ...f, t: f.t - t0 }));
  if (shifted[shifted.length - 1].t > MAX_IMPORT_MS) return { ok: false, error: "The recording is longer than 10 minutes" };
  return { ok: true, frames: shifted };
}

function rowsFromJSON(text: string): unknown[] | string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return "The file isn't valid JSON";
  }
  // Accept our own format, or a bare array of frames
  if (Array.isArray(data)) return data;
  const d = data as { format?: unknown; version?: unknown; frames?: unknown };
  if (d.format !== FILE_FORMAT) return "This JSON isn't a Robot Twin recording";
  if (typeof d.version !== "number" || d.version > FILE_VERSION) return "This recording was made by a newer version";
  return Array.isArray(d.frames) ? d.frames : "The recording has no frames";
}

function rowsFromCSV(text: string): unknown[] | string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  for (const c of ["t", "base", "shoulder", "elbow"]) {
    if (!header.includes(c)) return `The CSV needs a "${c}" column`;
  }
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row: Record<string, number> = {};
    header.forEach((h, i) => {
      if (cells[i] !== undefined && cells[i].trim() !== "") row[h] = Number(cells[i]);
    });
    return row;
  });
}

/** "robot-twin-2026-12-16-1405.json" */
export function fileName(ext: "json" | "csv", now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `robot-twin-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.${ext}`;
}
