import { NextRequest, NextResponse } from "next/server";
import { countChars, executeGuardedAgentRoute } from "@/lib/guard";
import { generateMarkdownWithModelFailover } from "@/lib/gemini";
import { buildFallbackExecute } from "@/lib/fallback-scenarios";
import { buildFrontierCatalogPromptContext } from "@/lib/modelCatalog";
import { ExecuteRequest, ExecuteResponse } from "@/types/agent";

type ExecuteCorePayload = Omit<ExecuteResponse, "meta">;

export async function POST(req: NextRequest) {
  let body: Partial<ExecuteRequest>;
  try {
    body = (await req.json()) as Partial<ExecuteRequest>;
  } catch {
    return NextResponse.json(
      { error: "無效的 JSON 請求格式。" },
      { status: 400 }
    );
  }

  const project = typeof body.project === "string" ? body.project.trim() : "";
  const stepTitle =
    typeof body.stepTitle === "string" && body.stepTitle.trim()
      ? body.stepTitle.trim()
      : "Step 1 核心藍圖與規格產出";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const demoMode = Boolean(body.demoMode);

  const execReq: ExecuteRequest = {
    project,
    stepTitle,
    prompt,
    demoMode,
    apiKey: body.apiKey,
  };

  return executeGuardedAgentRoute<ExecuteCorePayload>({
    req,
    tier: "main", // 核心執行節點：預設 gemini-helium -> gemini-4-hydrogen -> gemini-3.5-flash-lite
    inputValidation: {
      project: body.project,
      requireProject: true,
      prompt: body.prompt,
      requirePrompt: true,
    },
    userApiKey: body.apiKey,
    demoMode,
    simulatedDelayMs: 620,
    runFallback: () => buildFallbackExecute(execReq),
    runLive: async ({ apiKey, candidateModels }) => {
      const today = new Date().toISOString().slice(0, 10);
      const fullPrompt = `今天是 ${today}。你是「TriFlow Agent」階段 4 實戰執行沙盒引擎。
${buildFrontierCatalogPromptContext(today)}

請使用「台灣專業繁體中文」（語氣俐落自然、排版清晰好讀，善用 Markdown 標題、表格、檢核清單與程式碼／交接區塊），針對以下專案與第一步指令，直接產出「可立即帶走使用的高完成度第一步具體成品」：

- 專案背景：${project}
- 當前執行步驟：${stepTitle}
- 執行指令：
${prompt}

注意：請直接輸出成品 Markdown 內容本身，切勿引用已退役舊模型，並在結尾附上一段可無損貼給下一棒 2026/12 最新模型的【下一步交接摘要】。`;

      const { markdown, actualModelId, triedModels } =
        await generateMarkdownWithModelFailover({
          apiKey,
          candidateModels,
          prompt: fullPrompt,
          temperature: 0.45,
        });

      if (!markdown || countChars(markdown) < 80) {
        return null;
      }

      const wordCount = countChars(markdown.replace(/\s+/g, ""));
      return {
        actualModelId,
        triedModels,
        payload: {
          deliverableMarkdown: markdown,
          executionSummary: `已由 [${actualModelId}] 即時完成「${stepTitle}」實戰沙盒產出（共 ${wordCount} 字結構化成品）。`,
          wordCount,
        },
      };
    },
  });
}
