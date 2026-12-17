#!/usr/bin/env python3
"""PreToolUse safety hook enforcing DeutschHarness's Reversibility Test.

Antigravity protojson contract:
- Always exit 0 and write strict camelCase JSON to stdout.
- Emit {"decision": "deny", "reason": "..."} for irreversible / forbidden actions.
- Emit {"decision": "force_ask", "reason": "..."} for Mahi-owned truth or git push.
- Emit {"decision": "allow"} otherwise.
"""

from __future__ import annotations

import json
import posixpath
import re
import sys
from pathlib import Path
from typing import Any

READ_TOOLS = frozenset({"read_file", "view_file"})
WRITE_TOOLS = frozenset(
    {
        "write_file",
        "write_to_file",
        "edit_file",
        "multi_edit_file",
        "replace_file_content",
        "multi_replace_file_content",
    }
)
FILE_TOOLS = READ_TOOLS | WRITE_TOOLS

# Hard-denied file patterns (casefolded after posixpath.normpath collapse).
ENV_FILE_RE = re.compile(r"(?:^|/)\.env(?:\.[^/]+)?$")
ENV_TOKEN_RE = re.compile(
    r"(?:^|[\s/\"'<=():;])(\.env(?:\.[a-z0-9_.-]+)?)(?=[\s\"';&|):]|$)",
    re.IGNORECASE,
)
READONLY_WRITE_SEGMENTS = ("/awesome-generative-ai-guide/",)

# Mahi-owned ground-truth paths requiring explicit confirmation before edits.
MAHI_OWNED_SEGMENTS = (
    "/evals/cases/",
    "/evals/scoring.py",
    "/context/grammar_rules.toml",
)

# Optional global git flags (e.g., `git -C .`, `git --git-dir=...`) before subcommands.
_GIT_PREFIX = r"\bgit(?:\s+(?:-[a-zA-Z](?:\s+\S+)?|--[a-zA-Z0-9-]+(?:=\S+)?))*\s+"

# Irreversible shell command patterns -> hard deny (case-insensitive for macOS APFS).
DENY_COMMAND_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(_GIT_PREFIX + r"reset\s+[^\n]*--hard\b", re.IGNORECASE),
        "Blocked irreversible 'git reset --hard' (Reversibility Hook policy).",
    ),
    (
        re.compile(_GIT_PREFIX + r"clean\s+[^\n]*(?:-[a-z]*f[a-z]*|--force)\b", re.IGNORECASE),
        "Blocked irreversible 'git clean -f' (Reversibility Hook policy).",
    ),
    (
        re.compile(
            _GIT_PREFIX
            + r"push\b[^\n]*(?:\s--force\b|\s-[a-z]*f[a-z]*\b|--force-with-lease\b|\s\+\S)",
            re.IGNORECASE,
        ),
        "Blocked force push to remote history (Reversibility Hook policy).",
    ),
    (
        re.compile(
            r"\b(?:rm|rmdir|mv)\b[^\n]*(?:^|[\s/\"'])data(?:/[^\s\"';&|)]*)?(?=[\s\"';&|)]|$)",
            re.IGNORECASE,
        ),
        "Blocked destructive deletion or relocation of local corpus/history under data/.",
    ),
    (
        re.compile(
            r"\bfind\b[^\n]*(?:^|[\s/\"'])data(?:/[^\s\"';&|)]*)?[^\n]*-delete\b",
            re.IGNORECASE,
        ),
        "Blocked 'find ... -delete' targeting local corpus/history under data/.",
    ),
)

# High-impact actions requiring Mahi's explicit sign-off -> force_ask.
FORCE_ASK_COMMAND_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(_GIT_PREFIX + r"push\b", re.IGNORECASE),
        "GitHub push requires Mahi's explicit Daily Learning Gate approval.",
    ),
)


def _normalize_path(raw_path: str, cwd: str = "") -> str:
    if not raw_path:
        return ""
    candidate = Path(raw_path)
    if not candidate.is_absolute() and cwd:
        candidate = Path(cwd) / candidate
    if candidate.exists():
        candidate = candidate.resolve()
    collapsed = posixpath.normpath("/" + candidate.as_posix().lstrip("/"))
    return collapsed.casefold()


def _is_secret_env(norm_path: str) -> bool:
    if norm_path.endswith("/.env.example"):
        return False
    return bool(ENV_FILE_RE.search(norm_path))


def _normalize_command(cmd: str) -> str:
    return re.sub(r"\\\r?\n", " ", cmd)


def _command_touches_secret_env(cmd: str) -> bool:
    tokens = [tok.casefold() for tok in ENV_TOKEN_RE.findall(cmd)]
    return any(tok != ".env.example" for tok in tokens)


def _extract_path_arg(args: dict[str, Any]) -> str:
    for key in ("Path", "path", "TargetFile", "AbsolutePath"):
        val = args.get(key)
        if isinstance(val, str) and val:
            return val
    return ""


def _evaluate_file_tool(tool_name: str, args: dict[str, Any], cwd: str) -> dict[str, str]:
    raw_path = _extract_path_arg(args)
    norm = _normalize_path(raw_path, cwd=cwd)
    if _is_secret_env(norm):
        return {
            "decision": "deny",
            "reason": f"Blocked {tool_name} on secret file '{raw_path}' (Reversibility Hook).",
        }
    if tool_name in WRITE_TOOLS:
        if any(seg in norm or norm.endswith(seg.rstrip("/")) for seg in READONLY_WRITE_SEGMENTS):
            return {
                "decision": "deny",
                "reason": (
                    "Blocked writing to read-only reference library awesome-generative-ai-guide/."
                ),
            }
        if any(seg in norm or norm.endswith(seg.rstrip("/")) for seg in MAHI_OWNED_SEGMENTS):
            return {
                "decision": "force_ask",
                "reason": (
                    f"'{raw_path}' is a Mahi-owned judgment artifact. "
                    "Confirm explicit approval before modifying."
                ),
            }
    return {"decision": "allow"}


def _evaluate_command_tool(args: dict[str, Any]) -> dict[str, str]:
    cmd = _normalize_command(str(args.get("CommandLine", "")))
    if _command_touches_secret_env(cmd):
        return {
            "decision": "deny",
            "reason": "Blocked shell command referencing .env secrets (Reversibility Hook).",
        }
    for pattern, reason in DENY_COMMAND_PATTERNS:
        if pattern.search(cmd):
            return {"decision": "deny", "reason": reason}
    for pattern, reason in FORCE_ASK_COMMAND_PATTERNS:
        if pattern.search(cmd):
            return {"decision": "force_ask", "reason": reason}
    return {"decision": "allow"}


def evaluate_pre_tool_use(payload: dict[str, Any]) -> dict[str, str]:
    """Return a strict Antigravity PreToolUse decision dict for a hook payload."""
    tool_call = payload.get("toolCall")
    if not isinstance(tool_call, dict):
        return {
            "decision": "force_ask",
            "reason": "Safety hook received payload missing toolCall; confirm manually.",
        }
    tool_name = str(tool_call.get("name", ""))
    args = tool_call.get("args")
    if not isinstance(args, dict):
        return {
            "decision": "force_ask",
            "reason": f"Safety hook received malformed args for '{tool_name}'; confirm manually.",
        }
    cwd = payload.get("cwd") if isinstance(payload.get("cwd"), str) else ""
    if tool_name == "run_command":
        return _evaluate_command_tool(args)
    if tool_name in FILE_TOOLS:
        return _evaluate_file_tool(tool_name, args, cwd=cwd)
    return {"decision": "allow"}


def main() -> int:
    raw = sys.stdin.read().strip()
    try:
        payload = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        result = {
            "decision": "force_ask",
            "reason": "Safety hook received malformed JSON payload; confirm manually.",
        }
    else:
        if not isinstance(payload, dict):
            result = {
                "decision": "force_ask",
                "reason": "Safety hook received non-object payload; confirm manually.",
            }
        else:
            result = evaluate_pre_tool_use(payload)
    sys.stdout.write(json.dumps(result) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
