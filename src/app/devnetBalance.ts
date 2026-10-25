import { PublicKey } from "@solana/web3.js";
import { verifyAppDevnetGenesis, RPC_TIMEOUT_MS, type GenesisRpc } from "../domain/genesisLive";
import { isTimeoutError, withTimeout } from "../domain/timeout";

/**
 * A balance is a read-only observation from the application-owned DevNet RPC.
 * It is neither a policy decision, a verified identity, nor an authorization
 * to sign or spend. Never substitute a wallet-provided RPC endpoint.
 */
export type DevnetBalanceStatus = "disconnected" | "checking" | "available" | "unavailable";

export interface DevnetBalanceSnapshot {
  readonly status: DevnetBalanceStatus;
  readonly publicKey: string | null;
  readonly lamports: number | null;
  readonly amountSol: string | null;
  readonly note: string;
}

export interface DevnetBalanceRpc extends GenesisRpc {
  getBalance(publicKey: PublicKey): Promise<number>;
}

export const DISCONNECTED_BALANCE: DevnetBalanceSnapshot = Object.freeze({
  status: "disconnected",
  publicKey: null,
  lamports: null,
  amountSol: null,
  note: "Connect Phantom to read its DevNet SOL balance.",
});

export function checkingDevnetBalance(publicKey: string): DevnetBalanceSnapshot {
  return Object.freeze({
    status: "checking",
    publicKey,
    lamports: null,
    amountSol: null,
    note: "Checking the app DevNet RPC and reading SOL balance.",
  });
}

function unavailable(publicKey: string, reason: string): DevnetBalanceSnapshot {
  return Object.freeze({
    status: "unavailable",
    publicKey,
    lamports: null,
    amountSol: null,
    note: reason,
  });
}

/** Exact decimal conversion without floating point arithmetic or rounding. */
export function formatLamportsSol(lamports: number): string {
  if (!Number.isSafeInteger(lamports) || lamports < 0) {
    throw new Error("invalid lamports");
  }
  const whole = BigInt(lamports) / 1_000_000_000n;
  const rest = (BigInt(lamports) % 1_000_000_000n).toString().padStart(9, "0").replace(/0+$/, "");
  return rest === "" ? whole.toString() : `${whole}.${rest}`;
}

/**
 * Verify DevNet genesis immediately before a read. Bad keys, wrong network,
 * failed requests and malformed balances remain unavailable, never zero.
 * No wallet permission or signing request occurs.
 */
export async function readDevnetBalance(
  publicKey: string,
  rpc: DevnetBalanceRpc,
  timeoutMs: number = RPC_TIMEOUT_MS,
): Promise<DevnetBalanceSnapshot> {
  let key: PublicKey;
  try {
    key = new PublicKey(publicKey);
    if (key.toBase58() !== publicKey) {
      return unavailable(publicKey, "Invalid Phantom public key. No balance was read.");
    }
  } catch {
    return unavailable(publicKey, "Invalid Phantom public key. No balance was read.");
  }
  const genesis = await verifyAppDevnetGenesis(rpc, timeoutMs);
  if (!genesis.ok) {
    return unavailable(publicKey, "DevNet network check failed. No balance was read.");
  }
  let lamports: number;
  try {
    lamports = await withTimeout(rpc.getBalance(key), timeoutMs);
  } catch (error) {
    return unavailable(publicKey, isTimeoutError(error)
      ? "DevNet balance request timed out. Balance unavailable."
      : "DevNet balance request failed. Balance unavailable.");
  }
  if (!Number.isSafeInteger(lamports) || lamports < 0) {
    return unavailable(publicKey, "DevNet RPC returned an invalid balance.");
  }
  return Object.freeze({
    status: "available",
    publicKey,
    lamports,
    amountSol: formatLamportsSol(lamports),
    note: "Read-only DevNet balance. Not a mainnet or token balance.",
  });
}

export function devnetBalanceLine(snapshot: DevnetBalanceSnapshot): string {
  if (snapshot.status !== "available") {
    return `DevNet SOL balance: unavailable. ${snapshot.note}`;
  }
  return `DevNet SOL balance: ${snapshot.amountSol} SOL. Read only. Not mainnet.`;
}
