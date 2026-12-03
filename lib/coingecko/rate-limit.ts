/**
 * In-process sliding window. On Fluid Compute this limits one instance, not
 * the whole deployment. It exists to stay under the Analyst plan's 500 RPM
 * before we ever call CoinGecko.
 */
export class SlidingWindowRateLimiter {
  private readonly hits: number[] = [];

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  tryAcquire(): boolean {
    const current = this.now();
    while (this.hits.length > 0 && current - (this.hits[0] ?? 0) >= this.windowMs) {
      this.hits.shift();
    }
    if (this.hits.length >= this.limit) return false;
    this.hits.push(current);
    return true;
  }
}
