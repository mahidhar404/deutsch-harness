"""Global pytest isolation: every test uses a temporary Chroma workspace."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.config import ENV_CHROMA_DIR, ENV_LOCAL_AI


@pytest.fixture(autouse=True)
def isolated_chroma(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Redirect Chroma to a fresh temporary folder so tests never touch data/chroma/."""
    chroma_dir = tmp_path / "chroma"
    chroma_dir.mkdir()
    monkeypatch.setenv(ENV_CHROMA_DIR, str(chroma_dir))
    # Without these a test can never call a live model, whatever the shell has set.
    for name in (ENV_LOCAL_AI, "DEEPSEEK_API_KEY", "GOOGLE_CLOUD_PROJECT"):
        monkeypatch.delenv(name, raising=False)
    return chroma_dir
