import type { Score } from '../model/types';
import { parseDsl, serializeScore, type ParseError } from '../model/dsl';

const SCORE_KEY = 'guitar-sheet:score:v1';

export function isScore(value: unknown): value is Score {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.version === 1 && Array.isArray(v.measures);
}

export function loadSaved(): Score | null {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isScore(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveScore(score: Score): void {
  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(score));
  } catch {
    /* Ignore failures such as private browsing. */
  }
}

function b64urlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(text: string): string {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '='));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Share link: the DSL is base64url-encoded into the URL hash. */
export function shareUrl(score: Score): string {
  const url = new URL(window.location.href);
  url.hash = `d=${b64urlEncode(serializeScore(score))}`;
  return url.toString();
}

/** Result of reading a `#d=` share link; `score` is null when the link cannot be restored. */
export interface HashLoad {
  score: Score | null;
  /** Decoded score text, or null when decoding itself failed (e.g. truncated base64). */
  dsl: string | null;
  /** Parse errors found in the decoded text. */
  errors: ParseError[];
}

export function loadFromHash(): HashLoad | null {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.startsWith('d=')) return null;
  let dsl: string;
  try {
    dsl = b64urlDecode(hash.slice(2));
  } catch {
    return { score: null, dsl: null, errors: [] };
  }
  const result = parseDsl(dsl);
  if (result.errors.length > 0) return { score: null, dsl, errors: result.errors };
  return { score: result.score, dsl, errors: [] };
}
