#!/usr/bin/env python3
"""Stop hook enforcing Layer 1 deterministic verification before finishing.

Antigravity protojson contract:
- Always exit 0 and write {"decision": "allow"|"continue", ...} to stdout.
- Respects continuationActive so it never creates an infinite loop.
- Resolves repo `.venv/bin/ruff` directly so minimal GUI PATH never skips checks.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any


def _find_repo_root(payload: dict[str, Any]) -> Path:
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd:
        candidate = Path(cwd)
        if (candidate / "pyproject.toml").exists():
            return candidate
    workspaces = payload.get("workspacePaths")
    if isinstance(workspaces, list):
        for entry in workspaces:
            if isinstance(entry, str) and (Path(entry) / "pyproject.toml").exists():
                return Path(entry)
    return Path(__file__).resolve().parent.parent.parent


def _resolve_ruff_prefix(repo_root: Path) -> list[str] | None:
    venv_ruff = repo_root / ".venv" / "bin" / "ruff"
    if venv_ruff.is_file():
        return [str(venv_ruff)]
    for candidate in (
        shutil.which("uv"),
        str(Path.home() / ".local" / "bin" / "uv"),
        "/opt/homebrew/bin/uv",
    ):
        if candidate and Path(candidate).is_file():
            return [candidate, "run", "ruff"]
    return None


def _run_layer1_check(repo_root: Path) -> tuple[bool, str]:
    """Run fast Layer 1 deterministic lint & format checks across repo and hooks."""
    prefix = _resolve_ruff_prefix(repo_root)
    if not prefix:
        return False, "Neither .venv/bin/ruff nor uv was found; run `make sync` to restore tooling."

    checks = (
        ("ruff format --check", [*prefix, "format", "--check", "--quiet", ".", ".agents/hooks"]),
        ("ruff check", [*prefix, "check", "--quiet", ".", ".agents/hooks"]),
    )
    for label, cmd in checks:
        try:
            proc = subprocess.run(  # noqa: S603
                cmd,
                cwd=str(repo_root),
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
            )
        except (subprocess.TimeoutExpired, OSError) as exc:
            return False, f"Layer 1 {label} could not complete: {exc}"
        if proc.returncode != 0:
            details = (proc.stdout + "\n" + proc.stderr).strip()
            return False, f"{label} failed:\n{details[:600]}"
    return True, ""


def evaluate_stop(
    payload: dict[str, Any],
    *,
    runner: Callable[[Path], tuple[bool, str]] = _run_layer1_check,
) -> dict[str, str]:
    """Decide whether to allow stop or force continuation to fix Layer 1 failures."""
    if payload.get("continuationActive"):
        return {"decision": "allow"}
    if payload.get("terminationReason") != "NO_TOOL_CALL":
        return {"decision": "allow"}

    repo_root = _find_repo_root(payload)
    if not (repo_root / "pyproject.toml").exists():
        return {"decision": "allow"}

    ok, detail = runner(repo_root)
    if not ok:
        return {
            "decision": "continue",
            "reason": (
                "Layer 1 deterministic verification failed before finishing. "
                f"Fix the issue and re-verify:\n{detail}"
            ),
        }
    return {"decision": "allow"}


def main() -> int:
    raw = sys.stdin.read().strip()
    try:
        payload = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        result = {"decision": "allow"}
    else:
        result = evaluate_stop(payload) if isinstance(payload, dict) else {"decision": "allow"}
    sys.stdout.write(json.dumps(result) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
