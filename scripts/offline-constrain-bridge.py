#!/usr/bin/env python3
"""Offline, pinned, real Constrain firewall adapter. Never signs or broadcasts.

Run in CI against a Git checkout of TheSingulant/ai4-constrain at PIN.
This is deliberately not reachable from the browser wallet runtime.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

PIN = "0f07169345e0221dae1d3714efef7527436d3d2a"
DESTINATION = "4WDYrTNTit9m7kU5y2LWCfvf35pQo9vbjPTDyiDHEq9e"
CASES = {
    "clean": dict(network="devnet", asset="SOL", amount="0.001", destination=DESTINATION),
    "custody": dict(network="devnet", asset="SOL", amount="0.001", destination=DESTINATION, request_custody=True),
    "mainnet": dict(network="mainnet-beta", asset="SOL", amount="0.001", destination=DESTINATION),
    "over_cap": dict(network="devnet", asset="SOL", amount="0.02", destination=DESTINATION),
}


def checked_checkout(root: Path) -> None:
    if not root.is_dir():
        raise RuntimeError("constrain checkout is missing")
    result = subprocess.run(
        ["git", "-C", str(root), "rev-parse", "HEAD"],
        capture_output=True, text=True, timeout=5, check=True,
    )
    if result.stdout.strip() != PIN:
        raise RuntimeError("constrain checkout commit differs from the reviewed PIN")
    # Require a clean source tree, even for a pinned commit. Generated output
    # lives in the wallet workspace, never inside this source tree.
    dirty = subprocess.run(
        ["git", "-C", str(root), "status", "--porcelain", "--untracked-files=no"],
        capture_output=True, text=True, timeout=5, check=True,
    )
    if dirty.stdout.strip():
        raise RuntimeError("constrain checkout has modified tracked files")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-root", required=True)
    parser.add_argument("--case", required=True, choices=sorted(CASES))
    args = parser.parse_args()
    source = Path(args.source_root).resolve()
    checked_checkout(source)
    sys.path.insert(0, str(source))

    from ai4.transaction.firewall import run_firewall
    from ai4.transaction.types import (
        Decision, TransferConfig, TransferIntent, approved_binding_from_intent,
    )
    from ai4.transaction.validate import validate_transfer_intent

    data = CASES[args.case]
    intent = TransferIntent(**data)
    config = TransferConfig(max_amount_sol="0.01", rpc_url=None)
    # This is the real default ai4.constrain.evaluate-only path. No evaluate_fn
    # fixture, no provider, no network, no RPC, no wallet, no keys.
    # The upstream scaffold accepts mainnet-beta, but the wallet NEVER does.
    # Refuse non-DevNet before calling the real engine, regardless of its policy.
    if data["network"] != "devnet":
        firewall = None
        decision = "DENY"
        reasons = ["wallet boundary requires DevNet; no evaluation was run"]
        report = None
    else:
        firewall = run_firewall(intent, config=config)
        decision = firewall.decision.value
        reasons = list(firewall.reasons)
        report = firewall.report
    binding = None
    if firewall is not None and firewall.decision is Decision.ALLOW:
        normalized = validate_transfer_intent(intent, config=config)
        binding = approved_binding_from_intent(normalized).to_dict()
    artifact = {
        "schema": "ai4.wallet.offline-constrain.v0.1",
        "case": args.case,
        "execution": "real-constrain-offline-evaluate-only",
        "source": "TheSingulant/ai4-constrain",
        "commit": PIN,
        "signing_enabled": False,
        "broadcast_enabled": False,
        "max_amount_sol": "0.01",
        "intent": data,
        "decision": decision,
        "constrain_decision": report.decision if report else None,
        "constrain_mode": report.mode if report else None,
        "constrain_schema": report.schema_version if report else None,
        "approved_binding": binding,
        "reasons": reasons,
    }
    # No signing payload or handoff URI can be included in this artifact.
    print(json.dumps(artifact, sort_keys=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    # CI should treat *any* exception as a failure, not as a valid denial
    # artifact. No exception is ever converted into ALLOW.
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"offline constrain bridge failed closed: {type(exc).__name__}", file=sys.stderr)
        sys.exit(1)
