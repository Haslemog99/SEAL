import { isSolanaAddress } from "@/lib/solana/address";

export class InputError extends Error {
  readonly code = "INVALID_INPUT" as const;

  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export function requireSolanaAddress(value: string, label: string): string {
  const trimmed = value.trim();
  if (!isSolanaAddress(trimmed)) {
    throw new InputError(`${label} must be a Solana address (base58, 32 bytes).`);
  }
  return trimmed;
}
