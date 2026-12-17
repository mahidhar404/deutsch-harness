"""Global pytest isolation: every test uses a temporary Chroma workspace."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.config import ENV_CHROMA_DIR


@pytest.fixture(autouse=True)
def isolated_chroma(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Redirect Chroma to a fresh temporary folder so tests never touch data/chroma/."""
    chroma_dir = tmp_path / "chroma"
    chroma_dir.mkdir()
    monkeypatch.setenv(ENV_CHROMA_DIR, str(chroma_dir))
    return chroma_dir
