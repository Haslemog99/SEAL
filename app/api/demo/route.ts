import { getCoinGeckoClient } from "@/lib/coingecko/singleton";
import { buildSampleDemo } from "@/lib/demo/sample";
import { demoHttpStatus, runDemoCapture } from "@/lib/demo/run-demo";
import { errorResponse, guard } from "@/lib/http/handle";
import { json } from "@/lib/http/json";
import { requireSolanaAddress, InputError } from "@/lib/validation/input-error";

export async function POST(request: Request) {
  const blocked = await guard(request);
  if (blocked) return blocked;
  try {
    const body = await readBody(request);
    const mint = requireSolanaAddress(body.mint, "Mint");
    if (body.sample) return json(buildSampleDemo(mint));
    const result = await runDemoCapture(getCoinGeckoClient(), mint);
    return json(result, demoHttpStatus(result));
  } catch (error) {
    return errorResponse(error);
  }
}

async function readBody(request: Request): Promise<{ mint: string; sample: boolean }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new InputError("Request body must be JSON with a mint string.");
  }
  if (!isDemoBody(body)) {
    throw new InputError("Request body must be JSON with a mint string.");
  }
  return { mint: body.mint, sample: body.sample === true };
}

function isDemoBody(value: unknown): value is { mint: string; sample?: boolean } {
  if (typeof value !== "object" || value === null || !("mint" in value)) return false;
  const record = value as { mint: unknown; sample?: unknown };
  if (typeof record.mint !== "string") return false;
  return record.sample === undefined || typeof record.sample === "boolean";
}
