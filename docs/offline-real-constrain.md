# Wallet Phase 2: pinned, real Constrain evaluation (offline only)

**Status: review-only prototype.** This feature is NOT imported by the Vite browser, the Phantom adapter, the signing session, or any production authorization service. It does not affect the currently shipped DevNet signature-only preview.

## Why this milestone matters

Prior wallet Phase 1 applies a locally chosen `ALLOW` / `REVISE` / `REFUSE` fixture. This milestone proves that our wallet repository can invoke **the actual `ai4.transaction.run_firewall` from `ai4-constrain`** and independently inspect the resulting decision and approved intent binding. No substitute or fake evaluator is used in the *cross-repository* test. The default `ai4.constrain.evaluate` path evaluates frozen rubrics without a model call.

A decision is **not** a signed authorization, an authenticated verifier receipt, or permission to sign.

## Locked source and execution

- Real source repository: `TheSingulant/ai4-constrain`
- Reviewed commit SHA: `0f07169345e0221dae1d3714efef7527436d3d2a`
- Source checkout is validated by `git rev-parse HEAD` and checked for modified tracked files before the Python evaluator imports.
- CI checks out that exact commit. No unpinned upstream `main`, no copy of the Constrain engine inside the wallet.
- Python bridge: `scripts/offline-constrain-bridge.py`, accepts only `--case clean|custody|mainnet|over_cap` and `--source-root`.
- Output: strict `ai4.wallet.offline-constrain.v0.1` JSON to CI temp, no public API, no credentials, no private keys, no signing or handoff.
- TypeScript inspector: `src/offline/constrainEvidence.ts`. All parsed results expose `signingAuthorized: false`, regardless of `ALLOW` or `DENY`. It checks the locked input, source SHA, schema, report mode, binding fields and SHA-256.
- CI: `.github/workflows/wallet-offline-constrain.yml` checks out and installs the actual pinned Constrain source, runs four cases, and independently verifies them via TypeScript.

## Safety and semantic boundaries

- **The upstream transaction scaffold can accept `mainnet-beta`, but the wallet cannot.** The Python bridge enforces an additional DevNet-only boundary before evaluation.
- `clean` is a 0.001 SOL, DevNet, self-custodial transfer (frozen test address). An `ALLOW` demonstrates that the *frozen offline evaluator* accepted the checkable proposal; it does not establish that this transaction is safe or independently authorized.
- `custody`, `mainnet`, and `over_cap` must deny; `over_cap` is above the wallet's fixed 0.01 SOL cap.
- On a denial, no approved binding may appear. On a clean allow, the six-field binding is recomputed from the actual normalized intent and independently hashed in TypeScript.
- Invalid provenance, tampered intent, inconsistent decision/report, non-DevNet binding, unknown keys and digest mismatch fail closed.
- No RPC calls, blockhash calls, Phantom interactions, network sends, seed/key access, token swaps, wallet broadcasting, or production identity verification are part of the adapter.
- The bridge is *not* a production source of authorization or a signed proof of policy execution. Commit pin and CI logs provide test provenance only.

## Test and signoff gates

1. Existing wallet `npm test`, `npm run typecheck`, `npm run build`, and `npm run secret-scan`.
2. Separate cross-repository CI: Python real Constrain evaluator and TypeScript evidence inspector.
3. Independently audit that no `src/main.ts`, `src/app/phase1Session.ts`, or `src/wallet/phantom.ts` modifications are in this PR.
4. Future, separately reviewed milestone: authenticated, integrity-protected policy decision envelopes bound to **exact Solana transaction message bytes**, explicit expiry, wallet-session context, DevNet genesis, and a trusted evaluator policy identity; reject replay and policy drift. Do **not** wire the current unsigned, offline JSON artifact into `signTransaction`.
5. Require Principal approval before merge or any deployment.

## Running locally (only with verified pinned source)

```sh
# Clone TheSingulant/ai4-constrain outside wallet and checkout pinned SHA.
python -m pip install -e /absolute/path/ai4-constrain
python scripts/offline-constrain-bridge.py \
  --source-root /absolute/path/ai4-constrain --case clean
```

The output is for offline analysis only. A mock unit specimen in the TypeScript suite is **not** evidence of an actual real-engine execution; the separate Python cross-repository job is the required integration check.
