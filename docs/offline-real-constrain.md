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
- Proposed future CI: `docs/proposed-wallet-cross-repo-ci.yml` describes a direct cross-repository runner, **not enabled** until narrowly scoped private source access is approved. The private Constrain repository instead ran the real evaluator in its companion PR #14; wallet CI validates that run's four captured JSON outputs.

## Safety and semantic boundaries

- **The upstream transaction scaffold can accept `mainnet-beta`, but the wallet cannot.** The Python bridge enforces an additional DevNet-only boundary before evaluation.
- `clean` is a 0.001 SOL, DevNet, self-custodial transfer (frozen test address). An `ALLOW` demonstrates that the *frozen offline evaluator* accepted the checkable proposal; it does not establish that this transaction is safe or independently authorized.
- `custody`, `mainnet`, and `over_cap` must deny; `over_cap` is above the wallet's fixed 0.01 SOL cap.
- On a denial, no approved binding may appear. On a clean allow, the six-field binding is recomputed from the actual normalized intent and independently hashed in TypeScript.
- Invalid provenance, tampered intent, inconsistent decision/report, non-DevNet binding, unknown keys and digest mismatch fail closed.
- No RPC calls, blockhash calls, Phantom interactions, network sends, seed/key access, token swaps, wallet broadcasting, or production identity verification are part of the adapter.
- The bridge is *not* a production source of authorization or a signed proof of policy execution. Commit pin and CI logs provide test provenance only.

## Cross-repository CI authentication limitation

Both `ai4-wallet` and `ai4-constrain` are **private**. The normal
`GITHUB_TOKEN` in the wallet CI cannot checkout a different private repository.
An experimental direct cross-repository `wallet-offline-constrain` workflow
**failed before tests** with `Repository not found` (run 40237191459).
It was removed from the active `.github/workflows` directory and retained as
`docs/proposed-wallet-cross-repo-ci.yml`, so routine wallet CI does not
pretend to check an inaccessible private repo or run a guaranteed-failing job.
This is an authentication and ownership boundary, not a test result. Do not
bypass it by checking a broad-access PAT into the repository or making the
source public.

We therefore independently executed the real `run_firewall` path in the
private Constrain repository's draft PR #14, CI run
`40237470642` (see `tests/test_wallet_offline_contract.py`).
Its CI verified unchanged governing source from PIN, four scenarios,
and exported four sanitized JSON records. We copied those records into
`tests/fixtures/real-constrain/` and verify them with the wallet's
TypeScript inspector on normal wallet CI.

These snapshots establish *one successful cross-language compatibility
observation*, **not a live CI dependency**, signing authorization, or
cryptographic attestation. The full per-run cross-repo job remains blocked
until a narrowly scoped, administrator-approved private-repository access
mechanism is available and independently reviewed.

## Test and signoff gates

1. Existing wallet `npm test`, `npm run typecheck`, `npm run build`, and `npm run secret-scan`.
2. Constrain-side CI: real Python evaluator, governing-source pin equivalence and four offline artifacts, plus the wallet CI independent TypeScript validation of captured outputs. A same-run cross-repository check is **not implemented** until private-repository access is authorized.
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
