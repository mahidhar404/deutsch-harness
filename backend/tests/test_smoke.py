"""Unit tests for configuration and read-only Chroma smoke checks."""

from __future__ import annotations

import unicodedata
from pathlib import Path

import chromadb
import pytest

from backend.config import Settings, fold
from backend.smoke import EXPECTED_COLLECTIONS, inspect_chroma, main, missing_expected


def test_fold_handles_nfd_and_case() -> None:
    nfd = unicodedata.normalize("NFD", "Übung")
    nfc = unicodedata.normalize("NFC", "übung")
    assert fold(nfd) == fold(nfc)


def test_settings_respects_isolated_chroma_fixture(isolated_chroma: Path) -> None:
    settings = Settings.from_env()
    assert settings.chroma_dir == isolated_chroma
    assert settings.taxonomy_path.name == "grammar_rules.toml"


def test_inspect_chroma_raises_for_missing_dir(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        inspect_chroma(tmp_path / "does-not-exist")


def test_inspect_chroma_and_main_success(isolated_chroma: Path) -> None:
    client = chromadb.PersistentClient(path=str(isolated_chroma))
    for name in EXPECTED_COLLECTIONS:
        col = client.get_or_create_collection(name)
        col.add(ids=["1"], documents=[f"sample-{name}"], embeddings=[[0.1, 0.2]])

    counts = inspect_chroma(isolated_chroma)
    assert missing_expected(counts) == []
    assert all(counts[name] == 1 for name in EXPECTED_COLLECTIONS)
    assert main() == 0


def test_main_returns_nonzero_when_collections_missing(isolated_chroma: Path) -> None:
    assert missing_expected(inspect_chroma(isolated_chroma)) == list(EXPECTED_COLLECTIONS)
    assert main() == 1
