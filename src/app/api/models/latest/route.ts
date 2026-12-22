import { NextRequest, NextResponse } from "next/server";
import {
  checkSlidingWindowLimit,
  getClientIp,
  verifySameOrigin,
} from "@/lib/guard";
import {
  getCachedOfficialModelRadar,
  OfficialModelRadarPayload,
  RADAR_CACHE_TTL_SECONDS,
  runOfficialModelRadarScan,
} from "@/lib/officialModelRadar";

export const revalidate = 3600;

function withDynamicCountdown(payload: OfficialModelRadarPayload) {
  const elapsedSec = Math.max(
    0,
    Math.floor((Date.now() - payload.checkedAtEpochMs) / 1000)
  );
  const nextRefreshInSeconds = Math.max(
    60,
    Math.min(RADAR_CACHE_TTL_SECONDS, RADAR_CACHE_TTL_SECONDS - elapsedSec)
  );

  return {
    baselineUpdatedAt: payload.baselineUpdatedAt,
    checkedAt: payload.checkedAt,
    nextRefreshInSeconds,
    vendorStatuses: payload.vendorStatuses,
    verifiedCatalog: payload.verifiedCatalog,
    detectedCandidates: payload.detectedCandidates,
    refreshedManually: Boolean(payload.refreshedManually),
  };
}

export async function GET(req: NextRequest) {
  const isManualRefresh = req.nextUrl.searchParams.get("refresh") === "1";

  if (isManualRefresh) {
    // Protect manual ?refresh=1 with guard.ts origin & sliding-window rate limit
    const originCheck = verifySameOrigin(req);
    if (!originCheck.allowed) {
      return NextResponse.json(
        { error: originCheck.errorMessage },
        { status: 403 }
      );
    }

    const clientIp = getClientIp(req);
    const quota = checkSlidingWindowLimit(clientIp, false);

    if (!quota.withinQuota) {
      // Gracefully return 1h cached snapshot without re-hitting upstream on rate-limit
      const cached = await getCachedOfficialModelRadar();
      return NextResponse.json(
        {
          ...withDynamicCountdown(cached),
          rateLimitedRefresh: true,
        },
        {
          headers: {
            "Cache-Control": "private, no-store",
          },
        }
      );
    }

    const freshPayload = await runOfficialModelRadarScan({
      refreshedManually: true,
    });
    return NextResponse.json(withDynamicCountdown(freshPayload), {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  }

  const cachedPayload = await getCachedOfficialModelRadar();
  return NextResponse.json(withDynamicCountdown(cachedPayload), {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600",
    },
  });
}
