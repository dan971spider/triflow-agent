import { NextResponse } from "next/server";
import { resolveTieredGeminiConfig } from "@/lib/guard";
import { SNAPSHOT_VERIFIED_DATE } from "@/lib/modelCatalog";

export async function GET() {
  const fastCfg = resolveTieredGeminiConfig("fast");
  const mainCfg = resolveTieredGeminiConfig("main");

  return NextResponse.json({
    hasServerApiKey: Boolean(mainCfg.apiKey),
    fastModel: fastCfg.requestedModel,
    mainModel: mainCfg.requestedModel,
    failoverChain: mainCfg.candidateModels,
    snapshotVerifiedDate: SNAPSHOT_VERIFIED_DATE,
  });
}
