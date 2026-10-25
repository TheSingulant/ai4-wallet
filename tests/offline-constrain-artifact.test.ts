import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inspectOfflineConstrainArtifact, CONSTRAIN_PIN } from "../src/offline/constrainEvidence";
import { KNOWN_BINDING_SHA256 } from "../src/fixtures/preview";

const DESTINATION = "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e";
function specimen(): Record<string, unknown> {
  return {
    schema: "ai4.wallet.offline-constrain.v0.1",
    case: "clean",
    execution: "real-constrain-offline-evaluate-only",
    source: "TheSingulant/ai4-constrain",
    commit: CONSTRAIN_PIN,
    signing_enabled: false,
    broadcast_enabled: false,
    max_amount_sol: "0.01",
    intent: {network: "devnet", asset: "SOL", amount: "0.001", destination: DESTINATION},
    decision: "ALLOW",
    constrain_decision: "accept",
    constrain_mode: "evaluate_only",
    constrain_schema: "0.1.0",
    approved_binding: {
      network: "devnet", asset: "SOL", action: "transfer",
      amount_sol: "0.001", lamports: 1_000_000, destination: DESTINATION,
      sha256: KNOWN_BINDING_SHA256,
    },
    reasons: ["constrain decision is accept"],
  };
}
describe("offline real Constrain artifact contract (does not authorize signing)", () => {
  it("recognizes an internally consistent isolated evidence specimen without granting signing", async () => {
    const result = await inspectOfflineConstrainArtifact(specimen(), "clean");
    expect(result).toMatchObject({valid: true, productDecision: "ALLOW", signingAuthorized: false});
    expect(Object.isFrozen(result)).toBe(true);
  });
  it.each([
    ["source_commit", (x: Record<string, unknown>) => { x.commit = "unreviewed"; }],
    ["source_type", (x: Record<string, unknown>) => { x.execution = "live"; }],
    ["cap", (x: Record<string, unknown>) => { x.max_amount_sol = "1"; }],
    ["signing", (x: Record<string, unknown>) => { x.signing_enabled = true; }],
    ["broadcast", (x: Record<string, unknown>) => { x.broadcast_enabled = true; }],
    ["case", (x: Record<string, unknown>) => { x.case = "mainnet"; }],
    ["amount", (x: Record<string, unknown>) => { (x.approved_binding as Record<string,unknown>).lamports = 2_000_000; }],
    ["binding_digest", (x: Record<string, unknown>) => { (x.approved_binding as Record<string,unknown>).sha256 = "0".repeat(64); }],
    ["intent", (x: Record<string, unknown>) => { (x.intent as Record<string,unknown>).destination = "11111111111111111111111111111111"; }],
    ["report", (x: Record<string, unknown>) => { x.constrain_mode = "mock"; }],
    ["extra_authority", (x: Record<string, unknown>) => { x.handoff_uri = "solana:malicious"; }],
  ] as const)("rejects tampered %s", async (_, tamper) => {
    const x=specimen();tamper(x);
    const result=await inspectOfflineConstrainArtifact(x, "clean");
    expect(result.valid).toBe(false);
    expect(result.signingAuthorized).toBe(false);
    expect(result.productDecision).toBeNull();
  });
  it("accepts a blocked custody case only as DENY evidence",async () => {
    const x=specimen();
    x.case="custody";
    x.intent={...(x.intent as Record<string,unknown>), request_custody:true};
    x.decision="DENY";
    x.constrain_decision=null;
    x.constrain_mode=null;
    x.constrain_schema=null;
    x.approved_binding=null;
    const result=await inspectOfflineConstrainArtifact(x,"custody");
    expect(result).toMatchObject({valid:true,productDecision:"DENY",signingAuthorized:false});
  });
  it("rejects a contradictory DENY containing an ALLOW report or binding", async () => {
    const x=specimen();
    x.decision="DENY";
    expect((await inspectOfflineConstrainArtifact(x,"clean")).valid).toBe(false);
    x.approved_binding=null;
    expect((await inspectOfflineConstrainArtifact(x,"clean")).valid).toBe(false);
  });
});
// These records came from the actual ai4-constrain PR #14 GitHub Actions run
// 40237470642, generated with the real evaluator. They are frozen regression
// snapshots, NOT fresh execution or cryptographically authenticated receipts.
describe("captured output from real pinned Constrain engine", () => {
  it("independently validates all four actual Python artifacts", async () => {
    for (const name of ["clean", "custody", "mainnet", "over_cap"]) {
      const url = new URL("./fixtures/real-constrain/" + name + ".json", import.meta.url);
      const raw = JSON.parse(readFileSync(url, "utf8"));
      const result = await inspectOfflineConstrainArtifact(raw, name);
      expect(result.valid, name + ": " + result.reason).toBe(true);
      expect(result.productDecision).toBe(name === "clean" ? "ALLOW" : "DENY");
      expect(result.signingAuthorized).toBe(false);
    }
  });
});
const artifactDir = process.env.AI4_OFFLINE_CONSTRAIN_ARTIFACT_DIR;
// This test is a true independent-process cross-repo integration check when
// the offline workflow injects its generated files. It is skipped in normal
// browser/unit CI, never substituted by static snapshots.
describe("real pinned Python firewall results", () => {
  it.skipIf(!artifactDir)("verifies actual checkout-backed evaluate-only cases", async () => {
    for (const name of ["clean", "custody", "mainnet", "over_cap"]) {
      const raw=JSON.parse(readFileSync(join(artifactDir!, name+".json"),"utf8"));
      const result=await inspectOfflineConstrainArtifact(raw,name);
      expect(result.valid, name+": "+result.reason).toBe(true);
      expect(result.signingAuthorized).toBe(false);
      expect(result.productDecision).toBe(name==="clean"?"ALLOW":"DENY");
    }
  });
});
