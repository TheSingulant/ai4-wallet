/**
 * Offline artifacts from the real pinned Python Constrain transaction firewall.
 *
 * This parser is intentionally NOT imported by the browser app or signing
 * session. Valid evidence does not constitute an authorization to sign.
 */
import { canonicalBindingJson, sha256Hex } from "../domain/canonical";
import { parseSolAmount } from "../domain/amount";
import { validateSolanaAddress } from "../domain/address";
import type { ApprovedBinding } from "../domain/types";

export const CONSTRAIN_PIN = "0f07169345e0221dae1d3714efef7527436d3d2a" as const;

export interface OfflineConstrainAssessment {
  readonly valid: boolean;
  readonly productDecision: "ALLOW" | "DENY" | null;
  readonly signingAuthorized: false;
  readonly reason: string;
}

const refused = (reason: string): OfflineConstrainAssessment => Object.freeze({
  valid: false, productDecision: null, signingAuthorized: false, reason,
});
const allowedEvidence = (decision: "ALLOW" | "DENY"): OfflineConstrainAssessment => Object.freeze({
  valid: true,
  productDecision: decision,
  signingAuthorized: false,
  reason: "Offline evaluation evidence only; never authority to sign or broadcast.",
});

function record(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

const REQUIRED_FIELDS = [
  "schema", "case", "execution", "source", "commit", "signing_enabled",
  "broadcast_enabled", "max_amount_sol", "intent", "decision",
  "constrain_decision", "constrain_mode", "constrain_schema", "approved_binding", "reasons",
] as const;

const EXPECTED_CASES: Record<string, Readonly<Record<string, string | boolean>>> = {
  clean: Object.freeze({
    network: "devnet", asset: "SOL", amount: "0.001",
    destination: "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e",
  }),
  custody: Object.freeze({
    network: "devnet", asset: "SOL", amount: "0.001",
    destination: "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e", request_custody: true,
  }),
  mainnet: Object.freeze({
    network: "mainnet-beta", asset: "SOL", amount: "0.001",
    destination: "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e",
  }),
  over_cap: Object.freeze({
    network: "devnet", asset: "SOL", amount: "0.02",
    destination: "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e",
  }),
};

function sameRecord(x: Record<string, unknown>, expected: Readonly<Record<string, string | boolean>>): boolean {
  const keys = Object.keys(x).sort();
  const want = Object.keys(expected).sort();
  return keys.length === want.length && keys.every((k, i) => k === want[i] && x[k] === expected[k]);
}

export async function inspectOfflineConstrainArtifact(
  raw: unknown,
  expectedCase: string,
): Promise<OfflineConstrainAssessment> {
  try {
    if (!record(raw)) return refused("artifact is not an object");
    const keys = Object.keys(raw).sort();
    const fields = [...REQUIRED_FIELDS].sort();
    if (keys.length !== fields.length || !keys.every((v, i) => v === fields[i])) {
      return refused("artifact fields differ from locked offline schema");
    }
    if (raw.schema !== "ai4.wallet.offline-constrain.v0.1" ||
        raw.execution !== "real-constrain-offline-evaluate-only" ||
        raw.source !== "TheSingulant/ai4-constrain" || raw.commit !== CONSTRAIN_PIN ||
        raw.signing_enabled !== false || raw.broadcast_enabled !== false ||
        raw.max_amount_sol !== "0.01") {
      return refused("artifact provenance or authority boundary mismatch");
    }
    const known = EXPECTED_CASES[expectedCase];
    if (!known || raw.case !== expectedCase || !record(raw.intent) || !sameRecord(raw.intent, known)) {
      return refused("artifact intent mismatches the locked test case");
    }
    if (raw.decision !== "ALLOW" && raw.decision !== "DENY") {
      return refused("unknown product decision");
    }
    if (!Array.isArray(raw.reasons) ||
        !raw.reasons.every(x => typeof x === "string" && x.length > 0 && x.length <= 1024)) {
      return refused("malformed reasons");
    }
    if (raw.decision === "DENY") {
      if (raw.approved_binding !== null) return refused("DENY must not include a binding");
      if (raw.constrain_decision === "accept") return refused("contradictory deny and accept");
      if (raw.constrain_decision !== null && raw.constrain_decision !== "refuse" &&
          raw.constrain_decision !== "revise") return refused("unknown constrain denial");
      if (raw.constrain_decision === null) {
        if (raw.constrain_mode !== null || raw.constrain_schema !== null) return refused("invalid absent report");
      } else if (raw.constrain_mode !== "evaluate_only" || raw.constrain_schema !== "0.1.0") {
        return refused("unexpected Constrain report version or mode");
      }
      // A denied or failed evaluation is not an approval, even when authentic.
      return allowedEvidence("DENY");
    }
    if (expectedCase !== "clean" || raw.constrain_decision !== "accept" ||
        raw.constrain_mode !== "evaluate_only" || raw.constrain_schema !== "0.1.0" ||
        !record(raw.approved_binding)) {
      return refused("ALLOW lacks authentic evaluate-only report or approved binding");
    }
    const b = raw.approved_binding;
    const bKeys = Object.keys(b).sort();
    const fieldsBinding = ["action", "amount_sol", "asset", "destination", "lamports", "network", "sha256"].sort();
    if (bKeys.length !== fieldsBinding.length ||
        !bKeys.every((v, i) => v === fieldsBinding[i])) return refused("binding has unexpected fields");
    if (b.network !== "devnet" || b.asset !== "SOL" || b.action !== "transfer" ||
        b.amount_sol !== "0.001" || typeof b.destination !== "string" || b.destination !== known.destination ||
        b.lamports !== 1_000_000 || typeof b.sha256 !== "string" ||
        !/^[0-9a-f]{64}$/.test(b.sha256)) return refused("binding parameters mismatch");
    const amount = parseSolAmount(b.amount_sol);
    const address = validateSolanaAddress(b.destination);
    if (!amount.ok || !address.ok || amount.value.lamports !== b.lamports ||
        address.address !== b.destination) return refused("binding failed deterministic validation");
    const binding: ApprovedBinding = {
      network: b.network, asset: b.asset, action: b.action,
      amount_sol: b.amount_sol, lamports: b.lamports, destination: b.destination,
    };
    if (await sha256Hex(canonicalBindingJson(binding)) !== b.sha256) {
      return refused("binding digest mismatch");
    }
    return allowedEvidence("ALLOW");
  } catch {
    return refused("offline artifact inspection failed closed");
  }
}
