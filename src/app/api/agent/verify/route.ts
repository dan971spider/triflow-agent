import { NextRequest, NextResponse } from "next/server";
import { executeGuardedAgentRoute } from "@/lib/guard";
import { generateJsonWithModelFailover } from "@/lib/gemini";
import { buildFallbackVerify } from "@/lib/fallback-scenarios";
import {
  buildFrontierCatalogPromptContext,
  scanPlanForDeprecatedModels,
} from "@/lib/modelCatalog";
import { CriticCheck, VerifyRequest, VerifyResponse } from "@/types/agent";

type VerifyCorePayload = Omit<VerifyResponse, "meta">;

interface RawVerifyJson {
  passed: boolean;
  score: number;
  freshnessPassed?: boolean;
  checks: CriticCheck[];
  issuesToFix: string[];
}

function isRawVerifyJson(val: unknown): val is RawVerifyJson {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.passed === "boolean" &&
    typeof obj.score === "number" &&
    Array.isArray(obj.checks) &&
    obj.checks.length >= 4 &&
    Array.isArray(obj.issuesToFix)
  );
}

export async function POST(req: NextRequest) {
  let body: Partial<VerifyRequest>;
  try {
    body = (await req.json()) as Partial<VerifyRequest>;
  } catch {
    return NextResponse.json(
      { error: "無效的 JSON 請求格式。" },
      { status: 400 }
    );
  }

  if (!body.plan || !Array.isArray(body.plan.pipeline)) {
    return NextResponse.json(
      { error: "缺少待審查的 plan 工作流資料。" },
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
  const attempt =
    typeof body.attempt === "number" && body.attempt >= 1
      ? Math.min(3, Math.floor(body.attempt))
      : 1;
  const strictMode = Boolean(body.strictMode);
  const demoMode = Boolean(body.demoMode);

  const verifyReq: VerifyRequest = {
    role,
    budget,
    project,
    plan: body.plan,
    attempt,
    strictMode,
    demoMode,
    apiKey: body.apiKey,
  };

  return executeGuardedAgentRoute<VerifyCorePayload>({
    req,
    tier: "main", // 核心審查節點：預設 gemini-helium -> gemini-4-hydrogen -> gemini-3.5-flash-lite
    inputValidation: {
      project: body.project,
      requireProject: true,
    },
    userApiKey: body.apiKey,
    demoMode,
    simulatedDelayMs: 500,
    runFallback: () => buildFallbackVerify(verifyReq),
    runLive: async ({ apiKey, candidateModels }) => {
      // Layer 1: Deterministic Blacklist Freshness Gate (runs unconditionally!)
      const freshnessScan = scanPlanForDeprecatedModels(body.plan!);
      const today = new Date().toISOString().slice(0, 10);

      const strictRubric =
        strictMode && attempt === 1
          ? `【🔥 嚴格審查模式（Strict Critic Mode）已開啟 — 第 1 輪初審】
請採取極高標準進行挑剔審查！只要發現以下任一瑕疵，請扣分至 72~79 分（passed: false），並於 issuesToFix 開出明確修改工單以觸發自動重修：
- freeTierTip 未明確點出免費最新平替（如 Gemini App 免費版 Helium 1M 視窗、Claude Sonnet 5.6 滾動配額、GPT-6.2 Sol Canvas 局部微調）與單輪批次技巧（扣 15 分）
- readyPrompt 未明確包含結構化【跨模型交接輸出契約】（扣 12 分）`
          : `【審查標準（目前為第 ${attempt} 輪審查）】
總分 >= 85 且 5 大紅線全數合規即判定 passed: true。若為第 2 輪以上重修且已針對過時模型、免費額度細節與跨模型交接結構完成強化，請給予 88~96 分肯定。`;

      const compactPlanJson = JSON.stringify(
        {
          summary: body.plan?.summary,
          capabilityDeltas: body.plan?.capabilityDeltas,
          roiMetrics: body.plan?.roiMetrics,
          pipeline: body.plan?.pipeline,
        },
        null,
        2
      );

      const prompt = `今天是 ${today}。你是「TriFlow Agent」階段 3 獨立品質審查 Critic Agent（台灣繁體中文）。
請嚴格審查以下跨模型工作流方案是否符合使用者條件與 **5 大硬性紅線**：

${buildFrontierCatalogPromptContext(today)}

【使用者條件】
- 角色：${role}
- 預算限制：${budget}
- 專案任務：${project}

${strictRubric}

【必查 5 大硬性紅線】
1. 預算合規與免費最新平替：零元免費黨不可被迫使用純高價付費模型，必須標明免費最新平替（如 Gemini App 免費版 Helium、Claude Sonnet 5.6 免費層、GPT-6.2 Sol 免費層）。
2. 真・跨模型互補分工：至少善用 2~3 家不同模型強項，不可全塞同一家。
3. 官方功能入口與具體性：是否點出 2026/12 具體功能入口（如 Gemini Canvas、Claude Code + MCP Tunnels、ChatGPT Responses / Canvas、Nano Banana 3、Claude Conjectures）。
4. Prompt 跨模型交接可執行度：readyPrompt 是否具備清楚結構化交接契約。
5. 反過時檢查（Freshness Gate）：絕對不可推薦已退役舊模型（GPT-4o、o1、o3、GPT-5.6、Claude 3.5/3.7/4/4.5、Gemini 1.5/2.0/2.5、Gemini 4 Argon）；若違反，總分必須壓在 70 分以下且 passed 為 false！

【待審工作流 JSON】
${compactPlanJson}

請「只輸出純 JSON 物件」，結構嚴格如下：
{
  "passed": boolean,
  "score": 0到100整數,
  "freshnessPassed": boolean,
  "checks": [
    { "criterion": "1. 預算合規與免費最新平替", "passed": boolean, "note": "具體審查評語" },
    { "criterion": "2. 真・跨模型互補分工", "passed": boolean, "note": "具體審查評語" },
    { "criterion": "3. 官方功能入口與具體性", "passed": boolean, "note": "具體審查評語" },
    { "criterion": "4. Prompt 跨模型交接可執行度", "passed": boolean, "note": "具體審查評語" },
    { "criterion": "5. 反過時模型檢查（Freshness Gate · 2026/12 紅線）", "passed": boolean, "note": "具體審查評語" }
  ],
  "issuesToFix": ["若未通過，列出具體重修指示；若通過則為空陣列 []"]
}`;

      const { data, actualModelId, triedModels } =
        await generateJsonWithModelFailover<RawVerifyJson>({
          apiKey,
          candidateModels,
          prompt,
          useGoogleSearch: false,
          temperature: 0.2,
          validator: isRawVerifyJson,
        });

      if (!data) return null;

      let clampedScore = Math.max(0, Math.min(100, Math.round(data.score)));
      const checks: CriticCheck[] = data.checks.slice(0, 5).map((c, idx) => ({
        criterion: String(c.criterion ?? `檢查項目 ${idx + 1}`).trim(),
        passed: Boolean(c.passed),
        note: String(c.note ?? "").trim() || "已完成檢查",
      }));

      // Ensure 5th check exists even if LLM returned 4
      if (checks.length < 5) {
        checks.push({
          criterion: "5. 反過時模型檢查（Freshness Gate · 2026/12 紅線）",
          passed: freshnessScan.freshnessPassed,
          note: freshnessScan.freshnessPassed
            ? "通過！未偵測到已退役舊世代模型。"
            : `偵測到過時模型：${freshnessScan.detectedDeprecatedModels.join("、")}`,
        });
      }

      const aiFreshnessOk = data.freshnessPassed !== false;
      const finalFreshnessPassed =
        freshnessScan.freshnessPassed && aiFreshnessOk;

      // Enforce deterministic Freshness Gate hard ceiling (< 70) when deprecated models found
      if (!freshnessScan.freshnessPassed) {
        clampedScore = Math.min(clampedScore, 66);
        checks[4] = {
          criterion: "5. 反過時模型檢查（Freshness Gate · 2026/12 紅線）",
          passed: false,
          note: `確定性黑名單攔截！偵測到過時／已退役模型：${freshnessScan.detectedDeprecatedModels.join(
            "、"
          )}，強制壓低總分至 70 分以下並退回重修。`,
        };
      }

      const providersUsed = new Set(
        (body.plan?.pipeline ?? []).map((p) => p.provider)
      );
      const multiModelOk = providersUsed.size >= 2;
      const finalPassed =
        finalFreshnessPassed &&
        clampedScore >= 85 &&
        multiModelOk &&
        data.passed;

      const aiIssues = Array.isArray(data.issuesToFix)
        ? data.issuesToFix
            .filter(
              (x): x is string => typeof x === "string" && Boolean(x.trim())
            )
            .slice(0, 3)
        : [];

      const mergedIssues = [
        ...freshnessScan.issuesToFix,
        ...aiIssues,
      ].slice(0, 4);

      if (!finalPassed && mergedIssues.length === 0) {
        mergedIssues.push(
          "請確保 100% 採用 2026/12 最新模型與免費平替，並在每步 readyPrompt 補上【跨模型交接輸出契約】。"
        );
      }

      return {
        actualModelId,
        triedModels,
        payload: {
          passed: finalPassed,
          score: !freshnessScan.freshnessPassed
            ? Math.min(68, clampedScore)
            : finalPassed
            ? Math.max(85, clampedScore)
            : Math.min(84, clampedScore),
          freshnessPassed: finalFreshnessPassed,
          detectedDeprecatedModels: freshnessScan.detectedDeprecatedModels,
          checks,
          issuesToFix: finalPassed ? [] : mergedIssues,
        },
      };
    },
  });
}
