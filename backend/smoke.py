"""Read-only smoke verification for the local Chroma workspace."""

from __future__ import annotations

import sys
from pathlib import Path

import chromadb

from backend.config import Settings

EXPECTED_COLLECTIONS: tuple[str, ...] = (
    "words",
    "lexicon",
    "clips",
    "grammar",
    "story",
)


def inspect_chroma(chroma_dir: Path) -> dict[str, int]:
    """Return record counts per collection in a Chroma directory without writing."""
    if not chroma_dir.exists():
        msg = f"Chroma directory does not exist: {chroma_dir}"
        raise FileNotFoundError(msg)

    client = chromadb.PersistentClient(path=str(chroma_dir))
    counts: dict[str, int] = {}
    for collection in client.list_collections():
        counts[collection.name] = collection.count()
    return dict(sorted(counts.items()))


def missing_expected(counts: dict[str, int]) -> list[str]:
    """Return expected core collections that are absent or empty."""
    return [name for name in EXPECTED_COLLECTIONS if counts.get(name, 0) <= 0]


def main() -> int:
    """Print Chroma collection counts and exit non-zero if core data is missing."""
    settings = Settings.from_env()
    counts = inspect_chroma(settings.chroma_dir)
    for name, total in counts.items():
        print(f"{name}: {total}")

    missing = missing_expected(counts)
    if missing:
        print(f"Missing or empty required collections: {', '.join(missing)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
