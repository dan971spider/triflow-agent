import { NextRequest, NextResponse } from "next/server";
import { countChars, executeGuardedAgentRoute } from "@/lib/guard";
import { generateJsonWithModelFailover } from "@/lib/gemini";
import { buildFallbackTriage } from "@/lib/fallback-scenarios";
import { TriageQuestion, TriageRequest, TriageResponse } from "@/types/agent";

type TriageCorePayload = Omit<TriageResponse, "meta">;

function isTriagePayload(val: unknown): val is TriageCorePayload {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.needsClarification === "boolean" &&
    typeof obj.reason === "string" &&
    Array.isArray(obj.questions) &&
    typeof obj.normalizedGoal === "string"
  );
}

function normalizeQuestions(
  raw: TriageQuestion[],
  fallback: TriageQuestion[]
): TriageQuestion[] {
  const cleaned = raw
    .filter((q) => q && typeof q.question === "string" && q.question.trim())
    .slice(0, 2)
    .map((q, idx) => {
      const opts = Array.isArray(q.quickOptions)
        ? q.quickOptions
            .filter(
              (o): o is string => typeof o === "string" && Boolean(o.trim())
            )
            .slice(0, 3)
        : [];
      const backupOpts = fallback[idx]?.quickOptions ?? [
        "以零預算免費方案優先完成",
        "重視邏輯嚴謹與可直接交付排版",
        "3 天內快速產出可執行初稿",
      ];
      while (opts.length < 3) {
        opts.push(backupOpts[opts.length] ?? `選項 ${opts.length + 1}`);
      }
      return {
        id:
          typeof q.id === "string" && q.id.trim()
            ? q.id.trim()
            : `q_${idx + 1}`,
        question: q.question.trim(),
        quickOptions: opts,
      };
    });

  return cleaned.length > 0 ? cleaned : fallback.slice(0, 2);
}

export async function POST(req: NextRequest) {
  let body: Partial<TriageRequest>;
  try {
    body = (await req.json()) as Partial<TriageRequest>;
  } catch {
    return NextResponse.json(
      { error: "無效的 JSON 請求格式。" },
      { status: 400 }
    );
  }

  const role =
    typeof body.role === "string" && body.role.trim()
      ? body.role.trim()
      : "專業工作者";
  const budget =
    typeof body.budget === "string" && body.budget.trim()
      ? body.budget.trim()
      : "零元免費黨 ($0/月)";
  const project = typeof body.project === "string" ? body.project.trim() : "";
  const strictMode = Boolean(body.strictMode);
  const demoMode = Boolean(body.demoMode);

  const triageReq: TriageRequest = {
    role,
    budget,
    project,
    strictMode,
    demoMode,
    apiKey: body.apiKey,
  };

  return executeGuardedAgentRoute<TriageCorePayload>({
    req,
    tier: "fast", // 輕量分流節點：預設 gemini-3.5-flash-lite
    inputValidation: {
      project: body.project,
      requireProject: true,
    },
    userApiKey: body.apiKey,
    demoMode,
    simulatedDelayMs: 440,
    runFallback: () => buildFallbackTriage(triageReq),
    runLive: async ({ apiKey, candidateModels }) => {
      const isTooShort = countChars(project) < 20;
      const fallbackRef = buildFallbackTriage(triageReq);
      const today = new Date().toISOString().slice(0, 10);

      const prompt = `今天是 ${today}。你是「TriFlow Agent」的階段 1 輕量高速意圖診斷 Agent（台灣繁體中文，用語自然俐落）。
請診斷使用者的專案需求是否足夠具體，能否直接編排 2026 年 12 月最新三巨頭（ChatGPT GPT-6.3 Astra / 6.2 Sol × Gemini Helium / 4 Carbon × Claude Opus 5.6 / Sonnet 5.6 / Fable 5.2）跨模型工作流。

【使用者背景】
- 職業角色：${role}
- 預算／現有訂閱：${budget}
- 專案描述（共 ${countChars(project)} 字）：${project}

【硬性診斷規則】
1. 若專案描述少於 20 字（目前為 ${countChars(project)} 字，${
        isTooShort ? "必須判定為 true！" : "請依內容具體度判斷"
      }），或缺乏「明確產出格式／目標領域／關鍵限制條件」，needsClarification 必須為 true。
2. 若描述已包含明確交付標的與足夠脈絡，needsClarification 設為 false，且 questions 回傳空陣列 []。
3. 當 needsClarification 為 true 時，請設計最多 2 題最關鍵的補問（questions），每題必須附上 3 個具體好點選的 quickOptions 快選按鈕文字（每個選項 8~18 字）。

請「只輸出純 JSON 物件」，不要加任何額外說明文字，格式嚴格如下：
{
  "needsClarification": boolean,
  "reason": "一句話簡短說明為何需要補問，或為何已足夠具體可直接規劃",
  "questions": [
    {
      "id": "q1",
      "question": "問題標題",
      "quickOptions": ["快選選項1", "快選選項2", "快選選項3"]
    }
  ],
  "normalizedGoal": "正規化後的一句話任務目標摘要"
}`;

      const { data, actualModelId, triedModels } =
        await generateJsonWithModelFailover<TriageCorePayload>({
          apiKey,
          candidateModels,
          prompt,
          useGoogleSearch: false,
          temperature: 0.25,
          validator: isTriagePayload,
        });

      if (!data) return null;

      const forcedClarify = isTooShort ? true : data.needsClarification;
      const finalQuestions = forcedClarify
        ? normalizeQuestions(data.questions, fallbackRef.questions)
        : [];

      return {
        actualModelId,
        triedModels,
        payload: {
          needsClarification: forcedClarify,
          reason:
            forcedClarify && !data.needsClarification
              ? fallbackRef.reason
              : data.reason.trim() || fallbackRef.reason,
          questions: finalQuestions,
          normalizedGoal:
            data.normalizedGoal.trim() || fallbackRef.normalizedGoal,
        },
      };
    },
  });
}
