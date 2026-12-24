// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { readDevnetBalance, DISCONNECTED_BALANCE } from "../src/app/devnetBalance";
import { DEVNET_GENESIS_HASH } from "../src/domain/networkAuthority";
import { evaluatePreview } from "../src/domain/evaluate";
import { DISCONNECTED_WALLET } from "../src/domain/types";
import { CONSTRAINT_FIXTURES, DEVNET_TRANSFER, FIXTURE_DESTINATION } from "../src/fixtures/preview";
import { renderApp, type RenderHandlers } from "../src/ui/render";

const handlers: RenderHandlers = {
  onConnect: () => undefined,
  onDisconnect: () => undefined,
  onFixture: () => undefined,
  onMainnet: () => undefined,
  onDevnetIntent: () => undefined,
  onRecheck: () => undefined,
};

describe("wallet read-only balance UI", () => {
  it("displays a verified-DevNet read value without implying authorizations or broadcast", async () => {
    const wallet = { status: "connected" as const, publicKey: FIXTURE_DESTINATION, source: "phantom" as const };
    const evaluation = await evaluatePreview({intent: DEVNET_TRANSFER, constraint: CONSTRAINT_FIXTURES.allow, wallet});
    const balance = await readDevnetBalance(FIXTURE_DESTINATION, {
      getGenesisHash: async () => DEVNET_GENESIS_HASH,
      getBalance: async () => 1_234_567_890,
    });
    const root = document.createElement("main");
    renderApp(root, {
      evaluation, wallet, devnetBalance: balance,
      detection: {adapterId: "phantom", present: true},
      connectNote: "Connected.",
      form: {amount: "0.001", destination: FIXTURE_DESTINATION, network: "devnet", serializedTx: ""},
    }, handlers);
    expect(root.querySelector("[data-testid='devnet-balance']")?.textContent).toBe(
      "DevNet SOL balance: 1.23456789 SOL. Read only. Not mainnet.",
    );
    expect(root.querySelector("[data-testid='constraint-provenance']")?.textContent).toContain("local fixture");
    expect(root.textContent).toContain("NOT BROADCAST");
    expect(root.textContent).not.toContain("Mainnet balance");
  });

  it("does not display zero when the disconnected balance is unknown", async () => {
    const evaluation = await evaluatePreview({
      intent: DEVNET_TRANSFER, constraint: CONSTRAINT_FIXTURES.allow, wallet: DISCONNECTED_WALLET,
    });
    const root = document.createElement("main");
    renderApp(root, {
      evaluation, wallet: DISCONNECTED_WALLET, devnetBalance: DISCONNECTED_BALANCE,
      detection: {adapterId: "phantom", present: false},
      connectNote: "Disconnected.",
      form: {amount: "0.001", destination: FIXTURE_DESTINATION, network: "devnet", serializedTx: ""},
    }, handlers);
    const line = root.querySelector("[data-testid='devnet-balance']")?.textContent;
    expect(line).toContain("unavailable");
    expect(line).not.toContain("0 SOL");
    expect(root.textContent).toContain("FIXTURE POLICY ONLY");
  });
});
