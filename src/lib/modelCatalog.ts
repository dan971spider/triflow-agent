import { CapabilityDelta, PipelineStep, ProviderId } from "@/types/agent";

/**
 * 2026/12 三巨頭官方最新前線模型基準快照
 * Snapshot Verification Baseline: 2026-12-22
 */
export const SNAPSHOT_VERIFIED_DATE = "2026-12-22";

/**
 * ⚠️ 底層執行模型路由常數（固定維持分層路由，絕不由外部爬蟲自動覆寫）
 */
export const DEFAULT_GEMINI_FAST_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_MAIN_MODEL = "gemini-helium";

/**
 * 模型層三段容錯備援鏈（避免單一帳號權限或端點 404/403/429 導致中斷）
 */
export const GEMINI_MAIN_FAILOVER_CHAIN = [
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
] as const;

export const GEMINI_FAST_FAILOVER_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-4-hydrogen",
] as const;

export interface FrontierModelEntry {
  name: string;
  apiId?: string;
  releaseBadge: string;
  isDecemberNew?: boolean;
  tierLabel: string;
  highlights: string;
  freeTierAvailable?: boolean;
}

export interface ProviderCatalogSnapshot {
  provider: ProviderId;
  brandName: string;
  vendorName: string;
  flagshipSummary: string;
  models: FrontierModelEntry[];
  multimodalAndTools: string[];
  deprecationNotice: string;
  officialUrl: string;
}

export const FRONTIER_MODEL_CATALOG: Record<ProviderId, ProviderCatalogSnapshot> = {
  gemini: {
    provider: "gemini",
    brandName: "Gemini",
    vendorName: "Google DeepMind",
    flagshipSummary:
      "Gemini Helium（12/18 最新發布・1M 上下文免費可用）領軍，搭配 Gemini 4 Carbon / Neon 旗艦推理與 Nano Banana 3 多模態生態。",
    models: [
      {
        name: "Gemini Helium",
        apiId: "gemini-helium",
        releaseBadge: "NEW 2026/12",
        isDecemberNew: true,
        tierLabel: "高速寫扣・多子代理首選",
        highlights:
          "2026/12/18 剛發布！1M 超長上下文、高速高效程式開發與多代理編排主力，免費與付費 Gemini App 皆可使用。",
        freeTierAvailable: true,
      },
      {
        name: "Gemini 4 Carbon / Neon",
        apiId: "gemini-4-carbon / gemini-4-neon",
        releaseBadge: "2026/11 旗艦",
        tierLabel: "頂級推理與複雜工程",
        highlights:
          "2026/11 發布之重裝推理雙旗艦，專攻超大型系統架構推演與跨學科深度研究。",
      },
      {
        name: "Gemini 4 Hydrogen",
        apiId: "gemini-4-hydrogen",
        releaseBadge: "2026 主力",
        tierLabel: "高吞吐穩定主力",
        highlights:
          "高穩定度企業級通用主力與 API 自動容錯首選備援節點。",
        freeTierAvailable: true,
      },
      {
        name: "Gemini 3.5 Flash-Lite",
        apiId: "gemini-3.5-flash-lite",
        releaseBadge: "極速路由",
        tierLabel: "低延遲輕量分流",
        highlights:
          "毫秒級意圖診斷（Triage）、分類與高併發低成本閘門路由模型。",
        freeTierAvailable: true,
      },
    ],
    multimodalAndTools: [
      "Nano Banana 3（2026/12/08 生圖與精準視覺編修）",
      "Gemini Omni 1.2 Flash（高動態影片生成）",
      "Lyria 4（專業配樂與音效合成）",
      "Gemini 4 Live / Live Duplex 1（全雙工即時語音視訊）",
      "Gemini Canvas / Deep Research",
    ],
    deprecationNotice:
      "已棄用退役警示：gemini-2.5-flash 已於 2026/12/01 正式棄用；gemini-4-argon 已於 2026/12/15 棄用（1.5/2.0 更早已停用）。",
    officialUrl: "https://ai.google.dev/gemini-api/docs/models",
  },
  chatgpt: {
    provider: "chatgpt",
    brandName: "ChatGPT",
    vendorName: "OpenAI",
    flagshipSummary:
      "GPT-6.3 Astra（12/11 發布旗艦深度推理）與 GPT-6.2 Sol（高速低成本多步驟執行）雙核心驅動。",
    models: [
      {
        name: "GPT-6.3 Astra",
        apiId: "gpt-6.3-astra",
        releaseBadge: "NEW 2026/12",
        isDecemberNew: true,
        tierLabel: "旗艦深度推理・研究與寫扣",
        highlights:
          "2026/12/11 最新發布！專精高難度系統紅隊審查、複雜演算法開發與深度研究推理。",
      },
      {
        name: "GPT-6.2 Sol",
        apiId: "gpt-6.2-sol",
        releaseBadge: "2026/11 主力",
        tierLabel: "高速低成本多步驟任務",
        highlights:
          "2026/11 發布，針對高頻率多步驟工作流、表格化分鏡轉換與免費／輕量配額最佳化。",
        freeTierAvailable: true,
      },
      {
        name: "GPT-6.2 Astra / GPT-6.1 Terra / GPT-6 Luna",
        apiId: "gpt-6.2-astra / gpt-6.1-terra",
        releaseBadge: "2026 現役",
        tierLabel: "全能對話與跨模態協作",
        highlights:
          "支援穩定日常協作、結構化簡報精修與跨任務穩定輸出。",
        freeTierAvailable: true,
      },
    ],
    multimodalAndTools: [
      "ChatGPT Responses（新一代工具鏈代理介面）",
      "ChatGPT Canvas（雙欄局部精修與表格批次轉換）",
      "Deep Research Agents",
    ],
    deprecationNotice:
      "退役預告：GPT-5.6 Sol / Terra 將於 2026/12/23 退役；舊世代 GPT-4o、GPT-4.5、o1、o3 均已淘汰。",
    officialUrl: "https://platform.openai.com/docs/models",
  },
  claude: {
    provider: "claude",
    brandName: "Claude",
    vendorName: "Anthropic",
    flagshipSummary:
      "2026/12/21 最新發布 Claude Opus 5.6 與 Sonnet 5.6 雙主力領軍，結合 Fable 5.2 長程推理旗艦、Haiku 5.5 與 Claude Conjectures。",
    models: [
      {
        name: "Claude Opus 5.6",
        apiId: "claude-opus-5-6",
        releaseBadge: "NEW 2026/12",
        isDecemberNew: true,
        tierLabel: "長程寫扣・視覺推理與知識工作主力",
        highlights:
          "2026/12/21 最新發布！大型多檔案長程寫扣、高精準視覺推理與深度知識工作推薦主力。",
      },
      {
        name: "Claude Sonnet 5.6",
        apiId: "claude-sonnet-5-6",
        releaseBadge: "NEW 2026/12",
        isDecemberNew: true,
        tierLabel: "速度與智慧最佳平衡",
        highlights:
          "2026/12/21 同步發布！極致自然的台灣繁體中文語感，免費與付費層皆宜的高效率創作與開發主力。",
        freeTierAvailable: true,
      },
      {
        name: "Claude Fable 5.2",
        apiId: "claude-fable-5-2",
        releaseBadge: "2026/11 旗艦",
        tierLabel: "最強長程 Agent 與複雜推理",
        highlights:
          "2026/11 發布，專為跨多階段自主規劃、深度架構決策與高複雜度推理打造。",
      },
      {
        name: "Claude Haiku 5.5",
        apiId: "claude-haiku-5-5",
        releaseBadge: "極速輕量",
        tierLabel: "極速分類・擷取與路由",
        highlights:
          "超高吞吐結構化資料抽取與即時子代理分派。",
        freeTierAvailable: true,
      },
    ],
    multimodalAndTools: [
      "Claude Conjectures（2026/12/18 最新發布・科學探索與假設推演）",
      "Claude Code + MCP Tunnels（跨本地與雲端工具鏈開發）",
      "Managed Agents（受控長程代理執行環境）",
      "Claude Artifacts / Projects / Writing Styles",
    ],
    deprecationNotice:
      "世代交替：舊款 Claude 3.5 / 3.7 與 Claude 4 / 4.5 已退役，Opus / Sonnet 已於 12/21 升級至 5.6 世代。",
    officialUrl: "https://docs.anthropic.com/en/docs/about-claude/models/overview",
  },
};

/**
 * 為 LLM System Prompt 產生精簡的 2026/12 最新模型基準錨點文字
 */
export function buildFrontierCatalogPromptContext(todayIso: string): string {
  return `【📅 時間錨點與 2026 年 12 月最新模型硬性基準（驗證基準日：${SNAPSHOT_VERIFIED_DATE}，今日：${todayIso}）】
今天是 ${todayIso}（2026 年 12 月）。你必須 100% 採用並推薦截至 2026 年 12 月的最新現役模型與功能：
1. OpenAI (ChatGPT) 現役主力：
   - GPT-6.3 Astra（2026/12/11 最新發布，旗艦深度推理、程式開發與研究）
   - GPT-6.2 Sol（2026/11 發布，高速低成本多步驟任務，免費與輕量首選）
   - GPT-6.2 Astra、GPT-6.1 Terra、GPT-6 Luna；功能入口：ChatGPT Responses、ChatGPT Canvas
2. Google (Gemini) 現役主力：
   - Gemini Helium（API: gemini-helium，2026/12/18 最新發布！1M 上下文，高速寫扣與多子代理首選，免費與付費 Gemini App 皆可用）
   - Gemini 4 Carbon / Gemini 4 Neon（2026/11 頂級推理與複雜工程旗艦）、Gemini 4 Hydrogen、Gemini 3.5 Flash-Lite
   - 最新多模態與入口：Nano Banana 3（2026/12/08 生圖編修）、Gemini Omni 1.2 Flash（影片生成）、Lyria 4（音樂）、Gemini 4 Live / Live Duplex 1（即時語音視訊）、Gemini Canvas、Deep Research
3. Anthropic (Claude) 現役主力：
   - Claude Opus 5.6（API: claude-opus-5-6，2026/12/21 最新發布！長程寫扣、視覺推理與知識工作推薦主力）
   - Claude Sonnet 5.6（API: claude-sonnet-5-6，2026/12/21 最新發布！速度與智慧最佳平衡，免費層亦可用）
   - Claude Fable 5.2（2026/11 最強長程 Agent 與複雜推理）、Claude Haiku 5.5（claude-haiku-5-5）
   - 最新功能入口：Claude Conjectures（2026/12/18 科學探索）、Managed Agents、Claude Code + MCP Tunnels、Artifacts

【🚫 嚴格禁令（Critic Freshness Gate 黑名單）】
絕對禁止將以下已退役或舊世代模型作為主力推薦：GPT-4o、GPT-4.5、o1、o3、GPT-5.6（12/23 退役）、Claude 3.5、Claude 3.7、Claude 4、Claude 4.5、Gemini 1.5、Gemini 2.0、Gemini 2.5（12/1 已棄用）、Gemini 4 Argon（12/15 已棄用）。`;
}

/**
 * Critic 第 5 條硬性紅線：程式確定性過時模型黑名單掃描器（Deterministic Freshness Gate）
 */
interface DeprecatedRule {
  label: string;
  regex: RegExp;
  replacement: string;
}

const DEPRECATED_MODEL_RULES: DeprecatedRule[] = [
  {
    label: "GPT-4o / GPT-4.5",
    regex: /\bgpt-4(?:o|\.5|\b)/i,
    replacement: "GPT-6.3 Astra 或 GPT-6.2 Sol",
  },
  {
    label: "OpenAI o1 / o3",
    regex: /\b(?:openai\s+)?o[13](?:-(?:mini|pro|preview|high))?\b/i,
    replacement: "GPT-6.3 Astra",
  },
  {
    label: "GPT-5.6 (即將退役)",
    regex: /\bgpt-5\.6\b/i,
    replacement: "GPT-6.2 Sol 或 GPT-6.3 Astra",
  },
  {
    label: "Claude 3.5 / 3.7",
    regex:
      /\bclaude[-\s]*(?:(?:sonnet|opus|haiku)[-\s]*)?3(?:\.5|\.7)?\b/i,
    replacement: "Claude Sonnet 5.6 或 Claude Opus 5.6",
  },
  {
    label: "Claude 4 / 4.5",
    regex:
      /\bclaude[-\s]*(?:(?:sonnet|opus|haiku)[-\s]*)?4(?:\.5)?\b/i,
    replacement: "Claude Opus 5.6、Claude Sonnet 5.6 或 Claude Fable 5.2",
  },
  {
    label: "Gemini 1.5 / 2.0 / 2.5",
    regex: /\bgemini[-\s]*(?:1\.5|2\.0|2\.5)\b/i,
    replacement: "Gemini Helium 或 Gemini 4 Carbon / Hydrogen",
  },
  {
    label: "Gemini 4 Argon (已棄用)",
    regex: /\bgemini[-\s]*4[-\s]*argon\b/i,
    replacement: "Gemini Helium 或 Gemini 4 Carbon",
  },
];

export interface FreshnessScanResult {
  freshnessPassed: boolean;
  detectedDeprecatedModels: string[];
  issuesToFix: string[];
}

export function scanPlanForDeprecatedModels(plan: {
  summary?: string;
  pipeline?: Partial<PipelineStep>[];
  capabilityDeltas?: Partial<CapabilityDelta>[];
}): FreshnessScanResult {
  const textsToInspect: string[] = [];

  if (plan.summary) {
    textsToInspect.push(plan.summary);
  }

  for (const step of plan.pipeline ?? []) {
    textsToInspect.push(
      step.recommendedModel ?? "",
      step.exactFeature ?? "",
      step.title ?? "",
      step.whyThisTool ?? "",
      step.freeTierTip ?? "",
      step.readyPrompt ?? ""
    );
  }

  for (const delta of plan.capabilityDeltas ?? []) {
    textsToInspect.push(delta.featureName ?? "", delta.newWay ?? "");
  }

  const combined = textsToInspect.join("\n");
  const detectedSet = new Set<string>();
  const replacementNotes: string[] = [];

  for (const rule of DEPRECATED_MODEL_RULES) {
    const match = combined.match(rule.regex);
    if (match) {
      detectedSet.add(`${rule.label}（命中：「${match[0]}」）`);
      replacementNotes.push(`${rule.label} → 請升級為 ${rule.replacement}`);
    }
  }

  const detectedDeprecatedModels = Array.from(detectedSet);
  if (detectedDeprecatedModels.length === 0) {
    return {
      freshnessPassed: true,
      detectedDeprecatedModels: [],
      issuesToFix: [],
    };
  }

  return {
    freshnessPassed: false,
    detectedDeprecatedModels,
    issuesToFix: [
      `【Freshness Gate 過時模型攔截】偵測到已退役／舊世代模型：${detectedDeprecatedModels.join(
        "、"
      )}。請立即全數替換為 2026/12 最新世代模型（${replacementNotes.join("；")}）。`,
    ],
  };
}

export function formatTaipeiTimestamp(date: Date = new Date()): string {
  const taipeiMs = date.getTime() + 8 * 60 * 60 * 1000;
  const iso = new Date(taipeiMs).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function getTodayDateString(date: Date = new Date()): string {
  const taipeiMs = date.getTime() + 8 * 60 * 60 * 1000;
  return new Date(taipeiMs).toISOString().slice(0, 10);
}
