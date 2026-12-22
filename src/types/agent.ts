export type ProviderId = "chatgpt" | "gemini" | "claude";

export type ProviderLabel = "ChatGPT" | "Gemini" | "Claude";

export type ExecutionMode = "live" | "demo" | "fallback";

export type ModelTier = "fast" | "main";

export type FallbackReason =
  | "DEMO_MODE"
  | "NO_API_KEY"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "JSON_PARSE_FALLBACK";

export interface AgentResponseMeta {
  mode: ExecutionMode;
  reason?: FallbackReason;
  reasonText?: string;
  tier: ModelTier;
  requestedModel: string;
  modelId: string;
  model: string;
  failoverChainTried?: string[];
  verifiedAt: string;
  latencyMs: number;
  usingCustomKey?: boolean;
}

export interface TriageQuestion {
  id: string;
  question: string;
  quickOptions: string[];
}

export interface TriageRequest {
  role: string;
  budget: string;
  project: string;
  strictMode?: boolean;
  demoMode?: boolean;
  apiKey?: string;
}

export interface TriageResponse {
  needsClarification: boolean;
  reason: string;
  questions: TriageQuestion[];
  normalizedGoal: string;
  meta: AgentResponseMeta;
}

export interface CapabilityDelta {
  tool: ProviderLabel;
  featureName: string;
  oldWay: string;
  newWay: string;
  whyItMatters: string;
}

export interface RoiMetrics {
  savedHoursPerWeek: string;
  recommendedStackCost: string;
  freeAlternativeNote: string;
  efficiencyBoostPercent: number;
}

export interface PipelineStep {
  stepNumber: number;
  title: string;
  provider: ProviderId;
  recommendedModel: string;
  releaseTag: string;
  exactFeature: string;
  whyThisTool: string;
  freeTierTip: string;
  readyPrompt: string;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface PlanRequest {
  role: string;
  budget: string;
  project: string;
  clarifications?: string;
  previousIssues?: string[];
  attempt: number;
  strictMode?: boolean;
  demoMode?: boolean;
  apiKey?: string;
}

export interface PlanResponse {
  summary: string;
  capabilityDeltas: CapabilityDelta[];
  roiMetrics: RoiMetrics;
  pipeline: PipelineStep[];
  step1ExecutionPrompt: string;
  sources: GroundingSource[];
  searchQueries?: string[];
  verifiedAt: string;
  meta: AgentResponseMeta;
}

export interface CriticCheck {
  criterion: string;
  passed: boolean;
  note: string;
}

export interface VerifyRequest {
  role: string;
  budget: string;
  project: string;
  plan: Omit<PlanResponse, "meta">;
  attempt: number;
  strictMode: boolean;
  demoMode?: boolean;
  apiKey?: string;
}

export interface VerifyResponse {
  passed: boolean;
  score: number;
  freshnessPassed: boolean;
  detectedDeprecatedModels?: string[];
  checks: CriticCheck[];
  issuesToFix: string[];
  meta: AgentResponseMeta;
}

export interface ExecuteRequest {
  project: string;
  stepTitle: string;
  prompt: string;
  demoMode?: boolean;
  apiKey?: string;
}

export interface ExecuteResponse {
  deliverableMarkdown: string;
  executionSummary: string;
  wordCount: number;
  meta: AgentResponseMeta;
}

export interface ModelPulseResponse {
  snapshotDate: string;
  verifiedAt: string;
  headline: string;
  providerNotes: Record<ProviderId, string>;
  sources: GroundingSource[];
  meta: AgentResponseMeta;
}

export interface DetectedModelCandidate {
  provider: ProviderId;
  modelName: string;
  sourceUrl: string;
  evidenceSnippet: string;
  detectedAt: string;
  status: "pending_verification";
}

export interface VendorRadarStatus {
  provider: ProviderId;
  brandName: string;
  status: "live" | "fallback";
  statusLabel: string;
  officialUrl: string;
  checkedUrl?: string;
  httpStatus?: number;
  note: string;
}

export type AgentPhase =
  | "IDLE"
  | "TRIAGE"
  | "CLARIFY"
  | "PLANNING"
  | "VERIFYING"
  | "EXECUTING"
  | "COMPLETED"
  | "STOPPED";

export type TraceNodeStatus =
  | "running"
  | "success"
  | "warning"
  | "waiting"
  | "stopped";

export interface TraceEntry {
  id: string;
  tag: string;
  title: string;
  detail: string;
  status: TraceNodeStatus;
  durationMs?: number;
  toolBadge?: string;
  modelBadge?: string;
  scoreBadge?: string;
  timestamp: string;
}
