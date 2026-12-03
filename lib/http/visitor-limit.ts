/**
 * Separate from the CoinGecko limiter. A public demo must not let one client
 * spend the whole Analyst budget. Thirty requests a minute, in this process.
 */
class KeyedSlidingWindow {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000,
  ) {}

  tryAcquire(key: string): boolean {
    const current = Date.now();
    const fresh = (this.hits.get(key) ?? []).filter((hit) => current - hit < this.windowMs);
    if (fresh.length >= this.limit) {
      this.hits.set(key, fresh);
      return false;
    }
    fresh.push(current);
    this.hits.delete(key);
    this.hits.set(key, fresh);
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
    return true;
  }
}

const visitors = new KeyedSlidingWindow(30, 60_000);

export function allowVisitor(request: Request): boolean {
  return visitors.tryAcquire(clientKey(request));
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first.slice(0, 64);
  return "local";
}
