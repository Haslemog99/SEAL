import { describe, expect, it } from "vitest";

import { decodeBase58, isSolanaAddress } from "@/lib/solana/address";
import { requireSolanaAddress } from "@/lib/validation/input-error";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WSOL_MINT = "So11111111111111111111111111111111111111112";
const PUMP_MINT = "Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump";

describe("solana addresses", () => {
  it("accepts 32-byte base58 mints", () => {
    for (const mint of [USDC_MINT, WSOL_MINT, PUMP_MINT]) {
      expect(isSolanaAddress(mint)).toBe(true);
      expect(decodeBase58(mint)?.length).toBe(32);
    }
  });

  it("trims in the route helper and rejects malformed input", () => {
    expect(requireSolanaAddress(`  ${USDC_MINT}\n`, "Mint")).toBe(USDC_MINT);
    expect(isSolanaAddress(` ${USDC_MINT}`)).toBe(false);
    expect(isSolanaAddress("")).toBe(false);
    expect(isSolanaAddress("0OIl")).toBe(false);
    expect(isSolanaAddress("not-a-mint")).toBe(false);
    expect(isSolanaAddress("1".repeat(31))).toBe(false);
    expect(isSolanaAddress("1".repeat(33))).toBe(false);
    expect(isSolanaAddress("1".repeat(32))).toBe(true);
  });
});
