"""Deterministic unit & adversarial tests for Antigravity lifecycle hooks."""

from __future__ import annotations

import importlib.util
import json
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

from backend.config import ROOT

AGENTS_DIR = ROOT / ".agents"
HOOKS_DIR = AGENTS_DIR / "hooks"


def _load_hook(name: str) -> Any:
    path = HOOKS_DIR / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_hooks_json_commands_execute_from_agents_dir() -> None:
    """Antigravity sets hook cwd to the directory containing hooks.json (.agents/)."""
    data = json.loads((AGENTS_DIR / "hooks.json").read_text(encoding="utf-8"))
    pre_cmd = data["deutsch-harness-safety-guard"]["PreToolUse"][0]["hooks"][0]["command"]
    stop_cmd = data["deutsch-harness-verification-gate"]["Stop"][0]["command"]

    pre_proc = subprocess.run(  # noqa: S603
        shlex.split(pre_cmd),
        cwd=str(AGENTS_DIR),
        input=json.dumps({"toolCall": {"name": "run_command", "args": {"CommandLine": "ls"}}}),
        capture_output=True,
        text=True,
        check=False,
    )
    assert pre_proc.returncode == 0
    assert json.loads(pre_proc.stdout)["decision"] == "allow"

    stop_proc = subprocess.run(  # noqa: S603
        shlex.split(stop_cmd),
        cwd=str(AGENTS_DIR),
        input=json.dumps({"continuationActive": True, "terminationReason": "NO_TOOL_CALL"}),
        capture_output=True,
        text=True,
        check=False,
    )
    assert stop_proc.returncode == 0
    assert json.loads(stop_proc.stdout)["decision"] == "allow"


def test_safety_guard_blocks_secrets_across_all_file_tools_and_cwd() -> None:
    guard = _load_hook("safety_guard")

    for tool, key in (
        ("read_file", "Path"),
        ("view_file", "AbsolutePath"),
        ("write_file", "Path"),
        ("write_to_file", "TargetFile"),
        ("edit_file", "Path"),
        ("replace_file_content", "TargetFile"),
        ("multi_replace_file_content", "TargetFile"),
    ):
        for path in ("/repo/.env", "/repo/.ENV", "/repo/.env.local", "/repo/sub/../.env"):
            res = guard.evaluate_pre_tool_use({"toolCall": {"name": tool, "args": {key: path}}})
            assert res["decision"] == "deny", f"Expected deny for {tool} on {path}"

    # Relative path resolved against payload cwd must not bypass guards.
    rel_env = guard.evaluate_pre_tool_use(
        {"cwd": "/repo", "toolCall": {"name": "view_file", "args": {"Path": ".env"}}}
    )
    assert rel_env["decision"] == "deny"

    rel_owned = guard.evaluate_pre_tool_use(
        {
            "cwd": "/repo/evals",
            "toolCall": {"name": "replace_file_content", "args": {"TargetFile": "scoring.py"}},
        }
    )
    assert rel_owned["decision"] == "force_ask"

    res_example = guard.evaluate_pre_tool_use(
        {"toolCall": {"name": "read_file", "args": {"Path": "/repo/.env.example"}}}
    )
    assert res_example["decision"] == "allow"


def test_safety_guard_blocks_adversarial_shell_bypasses() -> None:
    guard = _load_hook("safety_guard")

    blocked = [
        "git reset --hard HEAD~1",
        "GIT reset --hard HEAD~1",
        "git reset \\\n--hard HEAD~1",
        "git -C . reset --hard HEAD~1",
        "git clean -fd",
        "git -C /repo clean --force",
        "git push --force origin main",
        "git push -uf origin main",
        "git -C . push origin +main",
        "rm -rf data",
        "rm -rf DATA/chroma",
        "rm -rf data/",
        "rm -rf data/chroma",
        "rm -f data/chroma/chroma.sqlite3",
        "mv data/chroma /tmp/gone",
        "find data -delete",
        "cat .env",
        ". .env",
        "cat<.env",
        "(cat .env)",
        "base64 .ENV",
        'echo "$(<.env)"',
    ]
    for cmd in blocked:
        res = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "run_command", "args": {"CommandLine": cmd}}}
        )
        assert res["decision"] == "deny", f"Expected deny for: {cmd}"

    for push_cmd in ("git push origin main", "git -C . push origin main"):
        push_res = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "run_command", "args": {"CommandLine": push_cmd}}}
        )
        assert push_res["decision"] == "force_ask", f"Expected force_ask for: {push_cmd}"

    for safe_cmd in ("cat .env.example", "git status -sb", "uv run pytest"):
        safe_res = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "run_command", "args": {"CommandLine": safe_cmd}}}
        )
        assert safe_res["decision"] == "allow", f"Expected allow for: {safe_cmd}"


def test_safety_guard_protects_mahi_owned_truth_and_reference_library() -> None:
    guard = _load_hook("safety_guard")

    for ref_path in (
        "/repo/awesome-generative-ai-guide/README.md",
        "/repo/sub/../AWESOME-GENERATIVE-AI-GUIDE/README.md",
    ):
        ref_write = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "write_file", "args": {"Path": ref_path}}}
        )
        assert ref_write["decision"] == "deny"

    for owned in (
        "/repo/evals/cases/grammar_core.jsonl",
        "/repo/evals/x/../scoring.py",
        "/repo/EVALS/scoring.py",
        "/repo/context/grammar_rules.toml",
    ):
        edit_res = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "replace_file_content", "args": {"TargetFile": owned}}}
        )
        assert edit_res["decision"] == "force_ask", f"Expected force_ask for: {owned}"
        read_res = guard.evaluate_pre_tool_use(
            {"toolCall": {"name": "view_file", "args": {"AbsolutePath": owned}}}
        )
        assert read_res["decision"] == "allow"


def test_hooks_handle_malformed_payloads_with_exit_zero() -> None:
    guard = _load_hook("safety_guard")
    assert guard.evaluate_pre_tool_use({})["decision"] == "force_ask"
    assert guard.evaluate_pre_tool_use({"toolCall": {"name": "read_file"}})["decision"] == (
        "force_ask"
    )

    for script, expected in (
        ("safety_guard.py", "force_ask"),
        ("verification_gate.py", "allow"),
    ):
        proc = subprocess.run(  # noqa: S603
            [sys.executable, str(HOOKS_DIR / script)],
            input="{not valid json",
            capture_output=True,
            text=True,
            check=False,
        )
        assert proc.returncode == 0
        assert json.loads(proc.stdout)["decision"] == expected


def test_verification_gate_continuation_failure_and_tooling_resolution(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    gate = _load_hook("verification_gate")

    assert (
        gate.evaluate_stop(
            {"continuationActive": True, "terminationReason": "NO_TOOL_CALL", "cwd": str(ROOT)},
            runner=lambda _root: (False, "broken"),
        )["decision"]
        == "allow"
    )
    assert (
        gate.evaluate_stop(
            {"continuationActive": False, "terminationReason": "USER_CANCELED", "cwd": str(ROOT)},
            runner=lambda _root: (False, "broken"),
        )["decision"]
        == "allow"
    )

    fail_res = gate.evaluate_stop(
        {"continuationActive": False, "terminationReason": "NO_TOOL_CALL", "cwd": str(ROOT)},
        runner=lambda _root: (False, "ruff error on line 10"),
    )
    assert fail_res["decision"] == "continue"
    assert "ruff error on line 10" in fail_res["reason"]

    ok_res = gate.evaluate_stop(
        {"continuationActive": False, "terminationReason": "NO_TOOL_CALL", "cwd": str(ROOT)},
        runner=lambda _root: (True, ""),
    )
    assert ok_res["decision"] == "allow"

    # Prefer repo .venv/bin/ruff directly so GUI PATH never skips Layer 1.
    prefix = gate._resolve_ruff_prefix(ROOT)
    assert prefix == [str(ROOT / ".venv" / "bin" / "ruff")]

    # Timeout/OSError surfaces cleanly instead of crashing or silently passing.
    def _raise_timeout(*_args: Any, **_kwargs: Any) -> Any:
        raise subprocess.TimeoutExpired(cmd="ruff", timeout=15)

    monkeypatch.setattr(gate.subprocess, "run", _raise_timeout)
    ok, msg = gate._run_layer1_check(ROOT)
    assert not ok
    assert "could not complete" in msg

    # Missing ruff/uv surfaces loudly rather than silently returning True.
    monkeypatch.setattr(gate, "_resolve_ruff_prefix", lambda _root: None)
    ok_missing, msg_missing = gate._run_layer1_check(tmp_path)
    assert not ok_missing
    assert "make sync" in msg_missing
