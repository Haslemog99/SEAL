// Vitest loads the Node condition of `server-only`, which throws.
// Next.js replaces that module in server bundles. Tests use this empty stub.
export {};
