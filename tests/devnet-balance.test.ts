import { describe, expect, it, vi } from "vitest";
import type { PublicKey } from "@solana/web3.js";
import { DEVNET_GENESIS_HASH } from "../src/domain/networkAuthority";
import {
  DISCONNECTED_BALANCE,
  checkingDevnetBalance,
  devnetBalanceLine,
  formatLamportsSol,
  readDevnetBalance,
} from "../src/app/devnetBalance";
import { FIXTURE_DESTINATION } from "../src/fixtures/preview";

const PUBLIC_KEY = FIXTURE_DESTINATION;

describe("DevNet read-only balance", () => {
  it("shows an unavailable disconnected balance, never a fabricated zero", () => {
    expect(DISCONNECTED_BALANCE.status).toBe("disconnected");
    expect(DISCONNECTED_BALANCE.lamports).toBeNull();
    expect(DISCONNECTED_BALANCE.amountSol).toBeNull();
    expect(devnetBalanceLine(DISCONNECTED_BALANCE)).toContain("unavailable");
    expect(checkingDevnetBalance(PUBLIC_KEY).lamports).toBeNull();
  });

  it("converts lamports to SOL without precision loss", () => {
    expect(formatLamportsSol(0)).toBe("0");
    expect(formatLamportsSol(1)).toBe("0.000000001");
    expect(formatLamportsSol(1_000_001)).toBe("0.001000001");
    expect(formatLamportsSol(1_000_000_000)).toBe("1");
    expect(formatLamportsSol(2_500_000_000)).toBe("2.5");
    expect(() => formatLamportsSol(-1)).toThrow();
    expect(() => formatLamportsSol(Number.MAX_SAFE_INTEGER + 1)).toThrow();
  });

  it("only reports balance after a matching DevNet genesis read", async () => {
    const getGenesisHash = vi.fn(async () => DEVNET_GENESIS_HASH);
    const getBalance = vi.fn(async (_key: PublicKey) => 2_500_000_001);
    const result = await readDevnetBalance(PUBLIC_KEY, { getGenesisHash, getBalance });
    expect(result).toMatchObject({
      status: "available",
      publicKey: PUBLIC_KEY,
      lamports: 2_500_000_001,
      amountSol: "2.500000001",
    });
    expect(getGenesisHash).toHaveBeenCalledTimes(1);
    expect(getBalance).toHaveBeenCalledTimes(1);
    expect(getBalance.mock.calls[0]![0].toBase58()).toBe(PUBLIC_KEY);
    expect(devnetBalanceLine(result)).toContain("Not mainnet.");
    expect(Object.isFrozen(result)).toBe(true);
  });

  it("refuses wrong network and never asks for balance", async () => {
    const getBalance = vi.fn(async () => 42);
    const result = await readDevnetBalance(PUBLIC_KEY, {
      getGenesisHash: async () => "mainnet-genesis",
      getBalance,
    });
    expect(result.status).toBe("unavailable");
    expect(result.amountSol).toBeNull();
    expect(result.note).toContain("network check failed");
    expect(getBalance).not.toHaveBeenCalled();
  });

  it("refuses invalid or untrusted public keys before any RPC", async () => {
    const getGenesisHash = vi.fn(async () => DEVNET_GENESIS_HASH);
    const getBalance = vi.fn(async () => 100);
    const result = await readDevnetBalance("not a solana public key", { getGenesisHash, getBalance });
    expect(result.status).toBe("unavailable");
    expect(result.lamports).toBeNull();
    expect(getGenesisHash).not.toHaveBeenCalled();
    expect(getBalance).not.toHaveBeenCalled();
  });

  it("does not turn balance request failures into a zero balance", async () => {
    const result = await readDevnetBalance(PUBLIC_KEY, {
      getGenesisHash: async () => DEVNET_GENESIS_HASH,
      getBalance: async () => { throw new Error("rpc unavailable"); },
    });
    expect(result.status).toBe("unavailable");
    expect(result.lamports).toBeNull();
    expect(result.note).toContain("request failed");
    expect(devnetBalanceLine(result)).not.toContain("0 SOL");
  });

  it.each([-1, NaN, Infinity, 1.2, Number.MAX_SAFE_INTEGER + 1])(
    "rejects malformed RPC balance %s",
    async (amount) => {
      const result = await readDevnetBalance(PUBLIC_KEY, {
        getGenesisHash: async () => DEVNET_GENESIS_HASH,
        getBalance: async () => amount,
      });
      expect(result.status).toBe("unavailable");
      expect(result.lamports).toBeNull();
    },
  );

  it("times out a stalled balance request with no falsely displayed value", async () => {
    const result = await readDevnetBalance(PUBLIC_KEY, {
      getGenesisHash: async () => DEVNET_GENESIS_HASH,
      getBalance: () => new Promise<number>(() => undefined),
    }, 10);
    expect(result.status).toBe("unavailable");
    expect(result.note).toContain("timed out");
    expect(result.lamports).toBeNull();
  });
});
