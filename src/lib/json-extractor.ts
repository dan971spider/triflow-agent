/**
 * Shared Robust JSON Regex & Balanced-Brace Extractor
 *
 * Why needed:
 * Google Search Grounding (`tools: [{ googleSearch: {} }]`) in `@google/genai`
 * cannot be combined with `responseMimeType: "application/json"` (causes 400).
 * Grounded LLM outputs frequently wrap JSON in markdown fences, explanatory prose,
 * or include minor formatting quirks like trailing commas.
 */

function sanitizeJsonCandidate(candidate: string): string {
  // Remove UTF-8 BOM and zero-width characters
  let cleaned = candidate.replace(/^\uFEFF/, "").trim();

  // Remove trailing commas before closing } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");

  // Escape raw control characters inside JSON string literals
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        out += "\\r";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
    }
    out += ch;
  }

  return out;
}

function extractBalancedJsonObjects(text: string): string[] {
  const results: string[] = [];
  let depth = 0;
  let startIndex = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") {
      if (depth === 0) {
        startIndex = i;
      }
      depth++;
    } else if (ch === "}") {
      if (depth > 0) {
        depth--;
        if (depth === 0 && startIndex !== -1) {
          results.push(text.slice(startIndex, i + 1));
          startIndex = -1;
        }
      }
    }
  }

  return results;
}

function tryParseCandidate<T>(
  candidate: string,
  validator?: (val: unknown) => val is T
): T | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  const attempts = [trimmed, sanitizeJsonCandidate(trimmed)];
  for (const attempt of attempts) {
    try {
      const parsed: unknown = JSON.parse(attempt);
      if (!validator || validator(parsed)) {
        return parsed as T;
      }
    } catch {
      // Continue to next candidate
    }
  }
  return null;
}

export function extractJsonFromText<T>(
  rawText: string,
  validator?: (val: unknown) => val is T
): T | null {
  if (!rawText || typeof rawText !== "string") return null;

  // 1. Try direct JSON parse
  const direct = tryParseCandidate<T>(rawText, validator);
  if (direct !== null) return direct;

  // 2. Try fenced markdown blocks ```json ... ``` or ``` ... ```
  const fenceRegex = /```(?:json|JSON)?\s*([\s\S]*?)```/g;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fenceRegex.exec(rawText)) !== null) {
    const fencedContent = fenceMatch[1];
    const parsedFence = tryParseCandidate<T>(fencedContent, validator);
    if (parsedFence !== null) return parsedFence;
  }

  // 3. Try balanced `{ ... }` objects from largest/first valid match
  const balancedObjects = extractBalancedJsonObjects(rawText);
  // Sort by length descending so outer root JSON object is tested before small inner fragments
  const sortedBalanced = [...balancedObjects].sort((a, b) => b.length - a.length);
  for (const candidate of sortedBalanced) {
    const parsedObj = tryParseCandidate<T>(candidate, validator);
    if (parsedObj !== null) return parsedObj;
  }

  // 4. Greedy regex fallback `{ ... }`
  const greedyMatch = rawText.match(/\{[\s\S]*\}/);
  if (greedyMatch) {
    const parsedGreedy = tryParseCandidate<T>(greedyMatch[0], validator);
    if (parsedGreedy !== null) return parsedGreedy;
  }

  return null;
}
