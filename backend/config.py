"""Typed runtime configuration and text normalization helpers."""

from __future__ import annotations

import os
import unicodedata
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434"
DEFAULT_GEMMA_URL = "http://127.0.0.1:8081/v1"
ENV_CHROMA_DIR = "DEUTSCH_HARNESS_CHROMA_DIR"
ENV_NO_LOCAL_AI = "DEUTSCH_HARNESS_NO_LOCAL_AI"


@dataclass(frozen=True)
class Settings:
    """Resolved paths and endpoints for a DeutschHarness process."""

    root: Path
    chroma_dir: Path
    clips_dir: Path
    taxonomy_path: Path
    eval_cases_dir: Path
    ollama_base_url: str
    gemma_base_url: str

    @classmethod
    def from_env(cls, root: Path = ROOT) -> Settings:
        """Build settings from environment overrides without reading secret files."""
        chroma_override = os.environ.get(ENV_CHROMA_DIR)
        chroma_dir = Path(chroma_override) if chroma_override else root / "data" / "chroma"
        return cls(
            root=root,
            chroma_dir=chroma_dir,
            clips_dir=root / "data" / "clips",
            taxonomy_path=root / "context" / "grammar_rules.toml",
            eval_cases_dir=root / "evals" / "cases",
            ollama_base_url=os.environ.get("OLLAMA_BASE_URL", DEFAULT_OLLAMA_URL),
            gemma_base_url=os.environ.get("GEMMA_BASE_URL", DEFAULT_GEMMA_URL),
        )


def fold(text: str) -> str:
    """Normalize macOS NFD strings to NFC and casefold consistently for comparisons."""
    return unicodedata.normalize("NFC", text).casefold()
