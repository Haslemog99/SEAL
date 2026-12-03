import { getCoinGeckoClient } from "@/lib/coingecko/singleton";
import { demoHttpStatus, runDemoCapture } from "@/lib/demo/run-demo";
import { errorResponse, guard } from "@/lib/http/handle";
import { json } from "@/lib/http/json";
import { InputError } from "@/lib/validation/input-error";

export async function POST(request: Request) {
  const blocked = await guard(request);
  if (blocked) return blocked;
  try {
    const mint = await readMint(request);
    const result = await runDemoCapture(getCoinGeckoClient(), mint);
    return json(result, demoHttpStatus(result));
  } catch (error) {
    return errorResponse(error);
  }
}

async function readMint(request: Request): Promise<string> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new InputError("Request body must be JSON with a mint string.");
  }
  if (!isMintBody(body)) {
    throw new InputError("Request body must be JSON with a mint string.");
  }
  return body.mint;
}

function isMintBody(value: unknown): value is { mint: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "mint" in value &&
    typeof value.mint === "string"
  );
}
