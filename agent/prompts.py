"""Versioned, SHA-256 content-hashed prompt loader and XML delimiter utilities."""

from __future__ import annotations

import hashlib
import html
from dataclasses import dataclass
from pathlib import Path

INSTRUCTIONS_DIR = Path(__file__).resolve().parent / "instructions"


@dataclass(frozen=True)
class LoadedPrompt:
    """Immutable system instruction paired with its SHA-256 content digest."""

    name: str
    content: str
    sha256: str


def hash_prompt(text: str) -> str:
    """Return a deterministic short SHA-256 digest (16 hex chars) for telemetry."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def load_instruction(name: str, instructions_dir: Path = INSTRUCTIONS_DIR) -> LoadedPrompt:
    """Load a versioned markdown prompt from `agent/instructions/<name>.md`."""
    base_dir = instructions_dir.resolve()
    path = (base_dir / f"{name}.md").resolve()
    if not path.is_relative_to(base_dir):
        msg = f"Invalid instruction name outside prompts directory: {name!r}"
        raise ValueError(msg)
    if not path.is_file():
        msg = f"Instruction prompt not found: {path}"
        raise FileNotFoundError(msg)
    content = path.read_text(encoding="utf-8").strip()
    return LoadedPrompt(name=name, content=content, sha256=hash_prompt(content))


def wrap_untrusted(tag: str, text: str) -> str:
    """Wrap untrusted user or retrieved text in XML delimiters, escaping all angle brackets."""
    sanitized = html.escape(text, quote=False)
    return f"<{tag}>\n{sanitized}\n</{tag}>"
