import { unstable_cache } from "next/cache";
import {
  DetectedModelCandidate,
  ProviderId,
  VendorRadarStatus,
} from "@/types/agent";
import {
  formatTaipeiTimestamp,
  FRONTIER_MODEL_CATALOG,
  ProviderCatalogSnapshot,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";

export const RADAR_CACHE_TTL_SECONDS = 3600;
const PER_SOURCE_TIMEOUT_MS = 4500;
const MAX_CANDIDATES_PER_VENDOR = 3;

/**
 * 嚴格限定三巨頭官方白名單 URL（絕不爬取論壇、社群或第三方內容農場）
 */
export const OFFICIAL_WHITELIST_SOURCES: Record<
  ProviderId,
  readonly { label: string; url: string }[]
> = {
  chatgpt: [
    {
      label: "OpenAI Official Models Overview",
      url: "https://platform.openai.com/docs/models",
    },
    {
      label: "OpenAI Official Changelog",
      url: "https://platform.openai.com/docs/changelog",
    },
  ],
  gemini: [
    {
      label: "Google Gemini API Models",
      url: "https://ai.google.dev/gemini-api/docs/models",
    },
    {
      label: "Google Gemini API Changelog",
      url: "https://ai.google.dev/gemini-api/docs/changelog",
    },
  ],
  claude: [
    {
      label: "Anthropic Claude Models Overview",
      url: "https://docs.anthropic.com/en/docs/about-claude/models/overview",
    },
    {
      label: "Anthropic Release Notes",
      url: "https://docs.anthropic.com/en/release-notes/overview",
    },
  ],
} as const;

export interface OfficialModelRadarPayload {
  baselineUpdatedAt: string;
  checkedAt: string;
  checkedAtEpochMs: number;
  nextRefreshInSeconds: number;
  vendorStatuses: Record<ProviderId, VendorRadarStatus>;
  verifiedCatalog: Record<ProviderId, ProviderCatalogSnapshot>;
  detectedCandidates: DetectedModelCandidate[];
  refreshedManually?: boolean;
}

const TRAILING_PROSE_STOPWORDS = new Set<string>([
  "model",
  "models",
  "api",
  "apis",
  "and",
  "or",
  "with",
  "for",
  "from",
  "into",
  "the",
  "is",
  "are",
  "was",
  "were",
  "has",
  "have",
  "in",
  "on",
  "at",
  "to",
  "by",
  "of",
  "as",
  "pricing",
  "release",
  "releases",
  "released",
  "docs",
  "documentation",
  "overview",
  "guide",
  "guides",
  "series",
  "family",
  "support",
  "supports",
  "deprecated",
  "deprecation",
  "retirement",
  "tokens",
  "token",
  "context",
  "window",
  "input",
  "output",
  "endpoint",
  "endpoints",
  "snapshot",
  "snapshots",
  "version",
  "versions",
  "update",
  "updates",
  "notes",
  "changelog",
  "preview",
  "beta",
  "alpha",
  "only",
  "tier",
  "plan",
  "free",
  "plus",
  "team",
  "enterprise",
]);

const LEGACY_BLACKLIST_REGEX =
  /\b(?:gpt-[1-4](?:\.\d+|o)?|gpt-5(?:\.[0-6])?|o[134](?:-(?:mini|pro|preview|high))?|claude\s+(?:opus|sonnet|haiku)\s+(?:[1-4](?:\.\d+)?|5(?:\.[0-5])?)|claude\s+fable\s+(?:[1-4](?:\.\d+)?|5\.[01])|gemini\s+(?:[12](?:\.\d+)?|3(?:\.0)?)\b|gemini\s+4\s+argon)\b/i;

function normalizeModelKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildKnownCatalogModelSet(): Set<string> {
  const set = new Set<string>();

  for (const provider of ["gemini", "chatgpt", "claude"] as const) {
    const snap = FRONTIER_MODEL_CATALOG[provider];
    for (const entry of snap.models) {
      set.add(normalizeModelKey(entry.name));
      // Expand slash-combined names like "Gemini 4 Carbon / Neon" or "GPT-6.2 Astra / GPT-6.1 Terra / GPT-6 Luna"
      const slashParts = entry.name.split("/").map((p) => p.trim());
      if (slashParts.length > 1) {
        const firstTokens = slashParts[0].split(/\s+/);
        const prefix =
          firstTokens.length >= 2
            ? firstTokens.slice(0, -1).join(" ")
            : firstTokens[0];
        for (const part of slashParts) {
          if (/^(?:gpt|gemini|claude)\b/i.test(part)) {
            set.add(normalizeModelKey(part));
          } else {
            set.add(normalizeModelKey(`${prefix} ${part}`));
          }
        }
      }
      if (entry.apiId) {
        for (const idPart of entry.apiId.split("/")) {
          set.add(normalizeModelKey(idPart));
        }
      }
    }

    for (const tool of snap.multimodalAndTools) {
      const baseName = tool.split("（")[0]?.split("(")[0]?.trim();
      if (baseName) {
        set.add(normalizeModelKey(baseName));
      }
    }
  }

  // Explicit aliases of already-cataloged or superseded versions so historical changelog lines never false-trigger
  const explicitKnownAliases = [
    "gpt 6",
    "gpt 6.0",
    "gpt 6.1",
    "gpt 6.1 terra",
    "gpt 6.2",
    "gpt 6.2 sol",
    "gpt 6.2 astra",
    "gpt 6.3",
    "gpt 6.3 astra",
    "gpt 6 luna",
    "gemini helium",
    "gemini 4",
    "gemini 4 carbon",
    "gemini 4 neon",
    "gemini 4 hydrogen",
    "gemini 3.5 flash lite",
    "gemini 3.5 flash",
    "gemini omni 1.2 flash",
    "gemini omni 1.2",
    "gemini 4 live",
    "claude opus 5.6",
    "claude sonnet 5.6",
    "claude opus 5.5",
    "claude sonnet 5.5",
    "claude haiku 5.5",
    "claude fable 5.2",
  ];
  for (const alias of explicitKnownAliases) {
    set.add(normalizeModelKey(alias));
  }

  return set;
}

const KNOWN_CATALOG_MODELS = buildKnownCatalogModelSet();

/**
 * 嚴格剝離 <script>、<style>、<noscript>、HTML 註解與所有標籤，僅保留乾淨純文字
 */
export function stripHtmlToPlainText(rawHtml: string): string {
  if (!rawHtml) return "";
  return rawHtml
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&ndash;|&mdash;/gi, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeCandidateName(provider: ProviderId, rawMatch: string): string | null {
  let cleaned = rawMatch.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;

  // Strip trailing prose stopword if captured by optional suffix group
  const tokens = cleaned.split(" ");
  if (tokens.length >= 2) {
    const lastLower = tokens[tokens.length - 1]
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    if (TRAILING_PROSE_STOPWORDS.has(lastLower)) {
      tokens.pop();
      cleaned = tokens.join(" ").trim();
    }
  }

  // Reject bare prefix without version/codename
  if (/^(?:GPT|Gemini|Claude)$/i.test(cleaned)) return null;
  if (/^Gemini\s+[3-9](?:\.\d+)?$/i.test(cleaned)) return null;

  // Reject deprecated / historical generations
  if (LEGACY_BLACKLIST_REGEX.test(cleaned)) return null;

  if (provider === "chatgpt") {
    const verMatch = cleaned.match(/^GPT-(\d+)(?:\.(\d+))?/i);
    if (!verMatch) return null;
    const major = Number(verMatch[1]);
    const minor = verMatch[2] !== undefined ? Number(verMatch[2]) : 0;
    if (major < 6) return null;
    // Bare GPT-6.0..6.3 without a new codename are already in baseline
    if (major === 6 && minor <= 3 && tokens.length === 1) return null;
  }

  if (provider === "gemini") {
    const verMatch = cleaned.match(/^Gemini\s+(\d+)(?:\.(\d+))?/i);
    if (verMatch) {
      const major = Number(verMatch[1]);
      const minor = verMatch[2] !== undefined ? Number(verMatch[2]) : 0;
      if (major < 3 || (major === 3 && minor < 5)) return null;
    }
  }

  if (provider === "claude") {
    const claudeMatch = cleaned.match(
      /^Claude\s+(Opus|Sonnet|Haiku|Fable)\s+(\d+)(?:\.(\d+))?$/i
    );
    if (!claudeMatch) return null;
    const family = claudeMatch[1].toLowerCase();
    const major = Number(claudeMatch[2]);
    const minor = claudeMatch[3] !== undefined ? Number(claudeMatch[3]) : 0;
    const numericVer = major + minor / 10;
    if (family === "fable" && numericVer <= 5.2) return null;
    if (family === "haiku" && numericVer <= 5.5) return null;
    if ((family === "opus" || family === "sonnet") && numericVer <= 5.6) {
      return null;
    }
  }

  // Filter out anything already present in verified catalog
  if (KNOWN_CATALOG_MODELS.has(normalizeModelKey(cleaned))) {
    return null;
  }

  return cleaned;
}

function getVendorRegexes(provider: ProviderId): RegExp[] {
  if (provider === "chatgpt") {
    return [/\bGPT-\d+(?:\.\d+)?(?:\s+[A-Z][a-z]+)?\b/g];
  }
  if (provider === "gemini") {
    return [
      /\bGemini\s+(?:[3-9](?:\.\d+)?\s+[A-Za-z-]+|Helium|Carbon|Neon|Hydrogen|Xenon|Krypton|Radon|Lithium|Omni\s+\d+(?:\.\d+)?(?:\s+Flash)?)\b/g,
    ];
  }
  return [/\bClaude\s+(?:Opus|Sonnet|Haiku|Fable)\s+\d+(?:\.\d+)?\b/g];
}

function buildEvidenceSnippet(
  plainText: string,
  matchIndex: number,
  matchLength: number
): string {
  const radius = 80;
  const start = Math.max(0, matchIndex - radius);
  const end = Math.min(plainText.length, matchIndex + matchLength + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < plainText.length ? "…" : "";
  return `${prefix}${plainText.slice(start, end).trim()}${suffix}`;
}

/**
 * 從已清理之官方網頁純文字中擷取「尚未收錄於基準清單」的新模型候選（每家最多 3 筆）
 */
export function extractNewCandidatesFromPlainText(params: {
  provider: ProviderId;
  plainText: string;
  sourceUrl: string;
  detectedAt: string;
  existingNormalizedSet?: Set<string>;
}): DetectedModelCandidate[] {
  const {
    provider,
    plainText,
    sourceUrl,
    detectedAt,
    existingNormalizedSet = new Set<string>(),
  } = params;

  const found: DetectedModelCandidate[] = [];
  const regexes = getVendorRegexes(provider);

  for (const rx of regexes) {
    rx.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rx.exec(plainText)) !== null) {
      const sanitized = sanitizeCandidateName(provider, match[0]);
      if (!sanitized) continue;

      const normKey = normalizeModelKey(sanitized);
      if (existingNormalizedSet.has(normKey)) continue;

      existingNormalizedSet.add(normKey);
      found.push({
        provider,
        modelName: sanitized,
        sourceUrl,
        evidenceSnippet: buildEvidenceSnippet(
          plainText,
          match.index,
          match[0].length
        ),
        detectedAt,
        status: "pending_verification",
      });

      if (found.length >= MAX_CANDIDATES_PER_VENDOR) {
        return found;
      }
    }
  }

  return found;
}

async function fetchSingleOfficialPage(url: string): Promise<{
  url: string;
  ok: boolean;
  httpStatus?: number;
  plainText: string;
}> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; TriFlowOfficialModelRadar/1.0; +https://vercel.com)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,zh-TW;q=0.8",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(PER_SOURCE_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { url, ok: false, httpStatus: res.status, plainText: "" };
    }

    const rawHtml = await res.text();
    const plainText = stripHtmlToPlainText(rawHtml);
    return {
      url,
      ok: plainText.length >= 60,
      httpStatus: res.status,
      plainText,
    };
  } catch {
    return { url, ok: false, plainText: "" };
  }
}

/**
 * 並行巡檢三家官方白名單發布頁（單點 4.5s 超時隔離，絕不因單一官網 403/429 拋錯中斷）
 */
export async function runOfficialModelRadarScan(options?: {
  refreshedManually?: boolean;
}): Promise<OfficialModelRadarPayload> {
  const now = new Date();
  const checkedAt = formatTaipeiTimestamp(now);
  const checkedAtEpochMs = now.getTime();
  const providers: ProviderId[] = ["gemini", "chatgpt", "claude"];

  const vendorTasks = providers.map(async (provider) => {
    const whitelist = OFFICIAL_WHITELIST_SOURCES[provider];
    const catalogEntry = FRONTIER_MODEL_CATALOG[provider];

    const pageResults = await Promise.allSettled(
      whitelist.map((src) => fetchSingleOfficialPage(src.url))
    );

    const seenForVendor = new Set<string>();
    const vendorCandidates: DetectedModelCandidate[] = [];
    let anyLive = false;
    let liveCheckedUrl: string | undefined;
    let lastHttpStatus: number | undefined;

    for (const settled of pageResults) {
      if (settled.status !== "fulfilled") continue;
      const page = settled.value;
      if (page.httpStatus !== undefined) {
        lastHttpStatus = page.httpStatus;
      }
      if (!page.ok) continue;

      anyLive = true;
      if (!liveCheckedUrl) liveCheckedUrl = page.url;

      if (vendorCandidates.length < MAX_CANDIDATES_PER_VENDOR) {
        const extracted = extractNewCandidatesFromPlainText({
          provider,
          plainText: page.plainText,
          sourceUrl: page.url,
          detectedAt: checkedAt,
          existingNormalizedSet: seenForVendor,
        });
        for (const item of extracted) {
          if (vendorCandidates.length < MAX_CANDIDATES_PER_VENDOR) {
            vendorCandidates.push(item);
          }
        }
      }
    }

    const vendorStatus: VendorRadarStatus = anyLive
      ? {
          provider,
          brandName: catalogEntry.brandName,
          status: "live",
          statusLabel: "🟢 官方直連",
          officialUrl: catalogEntry.officialUrl,
          checkedUrl: liveCheckedUrl,
          httpStatus: 200,
          note: "官方發布頁直連巡檢完成",
        }
      : {
          provider,
          brandName: catalogEntry.brandName,
          status: "fallback",
          statusLabel: "🟡 沿用基準快照",
          officialUrl: catalogEntry.officialUrl,
          httpStatus: lastHttpStatus,
          note: "來源受限・沿用基準快照",
        };

    return {
      provider,
      vendorStatus,
      vendorCandidates,
    };
  });

  const settledVendors = await Promise.allSettled(vendorTasks);

  const vendorStatuses: Record<ProviderId, VendorRadarStatus> = {
    gemini: {
      provider: "gemini",
      brandName: FRONTIER_MODEL_CATALOG.gemini.brandName,
      status: "fallback",
      statusLabel: "🟡 沿用基準快照",
      officialUrl: FRONTIER_MODEL_CATALOG.gemini.officialUrl,
      note: "來源受限・沿用基準快照",
    },
    chatgpt: {
      provider: "chatgpt",
      brandName: FRONTIER_MODEL_CATALOG.chatgpt.brandName,
      status: "fallback",
      statusLabel: "🟡 沿用基準快照",
      officialUrl: FRONTIER_MODEL_CATALOG.chatgpt.officialUrl,
      note: "來源受限・沿用基準快照",
    },
    claude: {
      provider: "claude",
      brandName: FRONTIER_MODEL_CATALOG.claude.brandName,
      status: "fallback",
      statusLabel: "🟡 沿用基準快照",
      officialUrl: FRONTIER_MODEL_CATALOG.claude.officialUrl,
      note: "來源受限・沿用基準快照",
    },
  };

  const detectedCandidates: DetectedModelCandidate[] = [];

  for (const item of settledVendors) {
    if (item.status !== "fulfilled") continue;
    vendorStatuses[item.value.provider] = item.value.vendorStatus;
    detectedCandidates.push(...item.value.vendorCandidates);
  }

  return {
    baselineUpdatedAt: SNAPSHOT_VERIFIED_DATE,
    checkedAt,
    checkedAtEpochMs,
    nextRefreshInSeconds: RADAR_CACHE_TTL_SECONDS,
    vendorStatuses,
    verifiedCatalog: FRONTIER_MODEL_CATALOG,
    detectedCandidates,
    refreshedManually: options?.refreshedManually,
  };
}

/**
 * Next.js 1 小時自動增量快取封裝（key: ['official-model-radar-v1'], revalidate: 3600）
 * 供 GET /api/models/latest 與 /api/agent/plan 唯讀參考共用，零資料庫依賴、零多餘 Git Commit。
 */
export const getCachedOfficialModelRadar = unstable_cache(
  async (): Promise<OfficialModelRadarPayload> => {
    return runOfficialModelRadarScan({ refreshedManually: false });
  },
  ["official-model-radar-v1"],
  {
    revalidate: RADAR_CACHE_TTL_SECONDS,
    tags: ["official-model-radar-v1"],
  }
);

