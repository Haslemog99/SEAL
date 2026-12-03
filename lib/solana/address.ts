const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Decode a base58 string. Returns null when a character is outside the alphabet. */
export function decodeBase58(input: string): Uint8Array | null {
  if (input.length === 0) return null;

  let zeros = 0;
  while (zeros < input.length && input[zeros] === "1") zeros += 1;

  const size = Math.ceil((input.length * Math.log(58)) / Math.log(256)) + 1;
  const bytes = new Uint8Array(size);

  for (let i = zeros; i < input.length; i += 1) {
    const value = BASE58_ALPHABET.indexOf(input[i] ?? "");
    if (value === -1) return null;

    let carry = value;
    for (let j = size - 1; j >= 0; j -= 1) {
      carry += 58 * (bytes[j] ?? 0);
      bytes[j] = carry % 256;
      carry = Math.floor(carry / 256);
    }
    if (carry !== 0) return null;
  }

  let start = 0;
  while (start < bytes.length && bytes[start] === 0) start += 1;

  const decoded = new Uint8Array(zeros + (bytes.length - start));
  decoded.set(bytes.subarray(start), zeros);
  return decoded;
}

/**
 * A Solana account address is a 32-byte ed25519 public key, base58 encoded.
 * Mint, pool, and wallet addresses all use this shape.
 */
export function isSolanaAddress(value: string): boolean {
  if (typeof value !== "string") return false;
  if (value.length < 32 || value.length > 44) return false;
  const decoded = decodeBase58(value);
  return decoded !== null && decoded.length === 32;
}

/** Public USDC mint. Safe to show as a sample; it is not a secret. */
export const EXAMPLE_SOLANA_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
