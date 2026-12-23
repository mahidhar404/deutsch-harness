"""What the app adds to an AI-written mission, so that a small model never teaches by itself.

The AI writes the scene, the goals, the words, and the closing tasks. The practice set (tricks,
pattern, sentence blocks, tone mistake) and the sound guides come from the checked stories.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from typing import Any

from pydantic import BaseModel

from backend.campaign import CefrBand
from backend.config import fold
from backend.seed_campaign import find_jargon
from backend.stories import StoryError, load_stories, stems_hit

PRACTICE_KEYS = ("tricks", "pattern", "lego", "blunder")
SPARE_PICTURES = ("⭐", "🔷", "🔶", "🟣", "🟢", "🔺", "🟡", "🟥", "🔵", "🟤")
_BANDS: tuple[CefrBand, ...] = ("A1", "A2", "B1", "B2", "C1", "C2")
_TITLES = {"frau", "herr", "dr", "oma"}
_MIN_WORD = 4
_FIRST_PICTURE_CODE = 0x2000


def _texts(node: Any) -> Iterator[str]:
    if isinstance(node, str):
        yield node
    elif isinstance(node, dict):
        for child in node.values():
            yield from _texts(child)
    elif isinstance(node, list):
        for child in node:
            yield from _texts(child)


def _tokens(node: Any) -> set[str]:
    return {t for text in _texts(node) for t in re.findall(r"\w+", fold(text))}


def part_problem(part: BaseModel) -> str | None:
    """Say what the AI must rewrite in this part, or None. Only this part is asked for again."""
    raw = part.model_dump()
    for text in _texts(raw):
        term = find_jargon(text)
        if term:
            return f"Do not use the grammar term '{term}'. Say it in everyday words: '{text[:80]}'"
    for idx, goal in enumerate(raw.get("goals", []), start=1):
        example = goal["example"]["de"]
        if not all(stems_hit(example, tuple(tuple(g) for g in goal["must_include"]))):
            return f"Goal {idx}: every must_include group needs a word from the example '{example}'"
    return None


def practice_from_library(core: dict[str, Any], words: Any, cefr: CefrBand) -> dict[str, Any]:
    """Borrow the checked practice set that is closest to the new story in level, tone and topic."""
    stories = list(load_stories().items())
    names = {n for _, s in stories for n in _tokens(s["npc"]["name"])} | _TITLES
    wanted = {t for t in _tokens([core, words]) if len(t) >= _MIN_WORD}
    target = _BANDS.index(cefr)

    def usable(story: dict[str, Any]) -> bool:
        practice = [story[k] for k in PRACTICE_KEYS]
        return story["npc"]["tone"] == core["npc"]["tone"] and not names & _tokens(practice)

    def closeness(item: tuple[str, dict[str, Any]]) -> tuple[int, int, int]:
        mission_id, story = item
        band = _BANDS.index(mission_id[:2])  # pyright: ignore[reportArgumentType]
        # A level above the learner's is worse than any level below it.
        distance = target - band if band <= target else len(_BANDS) + band
        shared = len(wanted & _tokens([story[k] for k in PRACTICE_KEYS]))
        return (-distance, shared, int(story["scene"] == core["scene"]))

    choices = [item for item in stories if usable(item[1])]
    if not choices:
        msg = "No checked practice set fits this story yet."
        raise StoryError(msg)
    best = max(choices, key=closeness)[1]
    return {key: best[key] for key in PRACTICE_KEYS}


def _is_picture(emoji: str) -> bool:
    return bool(emoji) and all(ord(ch) >= _FIRST_PICTURE_CODE for ch in emoji)


def finish_words(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Add checked sound guides, and give every word a picture of its own.

    A word that no checked story knows gets an empty guide. The app then offers only its voice.
    """
    known = {fold(w["de"]): w for s in load_stories().values() for w in s["words"]}
    used: set[str] = set()
    done: list[dict[str, Any]] = []
    for word in words:
        checked = known.get(fold(word["de"]), {})
        options = (word["emoji"].strip(), checked.get("emoji", ""), *SPARE_PICTURES)
        emoji = next(e for e in options if _is_picture(e) and e not in used)
        used.add(emoji)
        done.append({**word, "emoji": emoji, "phonetic": checked.get("phonetic", "")})
    return done
