"""Deterministic German-only turn gate, A1-C2 lexicon validation, and dataset loaders."""

from __future__ import annotations

import csv
import gzip
import json
import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from pathlib import Path

from backend.config import fold
from backend.store import Store

_WORD_RE = re.compile(r"[A-Za-zÄÖÜäöüß]+")
_MIN_ENGLISH_HITS_BLOCK = 2
_MAX_ENGLISH_RATIO_ALLOW = 0.35
_MIN_UNRECOGNIZED_TOKENS = 2
_MIN_COMPOUND_LEN = 6
_MIN_COMPOUND_PART = 3
_MAX_KAIKKI_SAMPLE_ERRORS = 25
_MAX_CSV_SAMPLE_ERRORS = 10

# Unambiguously English function/content markers that never appear as standard German.
_ENGLISH_STOPWORDS: frozenset[str] = frozenset(
    {
        "the",
        "and",
        "you",
        "your",
        "please",
        "sorry",
        "thank",
        "thanks",
        "hello",
        "could",
        "would",
        "should",
        "can",
        "cannot",
        "cant",
        "dont",
        "doesnt",
        "didnt",
        "what",
        "where",
        "when",
        "why",
        "how",
        "who",
        "which",
        "with",
        "from",
        "about",
        "because",
        "want",
        "need",
        "have",
        "has",
        "had",
        "this",
        "that",
        "these",
        "those",
        "there",
        "here",
        "move",
        "room",
        "rent",
        "deposit",
        "apartment",
        "landlord",
        "today",
        "tomorrow",
        "yes",
        "no",
        "okay",
        "my",
        "me",
        "we",
        "they",
        "their",
        "she",
        "he",
        "his",
        "her",
        "are",
        "is",
        "was",
        "were",
        "been",
        "will",
        "just",
        "very",
        "much",
        "know",
        "understand",
        "speak",
        "german",
        "english",
    }
)

# High-frequency German anchors so short natural German turns always clear cleanly.
_GERMAN_ANCHORS: frozenset[str] = frozenset(
    {
        "ich",
        "du",
        "er",
        "sie",
        "es",
        "wir",
        "ihr",
        "ihnen",
        "mich",
        "mir",
        "dich",
        "dir",
        "uns",
        "euch",
        "der",
        "die",
        "das",
        "den",
        "dem",
        "des",
        "ein",
        "eine",
        "einen",
        "einem",
        "einer",
        "und",
        "oder",
        "aber",
        "denn",
        "weil",
        "dass",
        "wenn",
        "mit",
        "für",
        "fuer",
        "von",
        "zu",
        "zum",
        "zur",
        "im",
        "am",
        "auf",
        "aus",
        "bei",
        "nach",
        "seit",
        "vor",
        "über",
        "ueber",
        "unter",
        "nicht",
        "kein",
        "keine",
        "keinen",
        "ja",
        "nein",
        "bitte",
        "danke",
        "hallo",
        "guten",
        "tag",
        "morgen",
        "abend",
        "entschuldigung",
        "bin",
        "bist",
        "ist",
        "sind",
        "seid",
        "habe",
        "hast",
        "hat",
        "haben",
        "kann",
        "kannst",
        "können",
        "koennen",
        "möchte",
        "moechte",
        "will",
        "muss",
        "müssen",
        "fahre",
        "komme",
        "wohne",
        "arbeite",
        "zahle",
        "sehr",
        "gut",
        "ruhig",
        "gerne",
        "gern",
        "natürlich",
        "heute",
        "jetzt",
        "hier",
        "dort",
        "wie",
        "wo",
        "wann",
        "warum",
        "was",
        "wer",
        "frau",
        "herr",
        "zimmer",
        "miete",
        "kaution",
        "mietvertrag",
        "bus",
        "einziehen",
    }
)


@dataclass(frozen=True)
class LanguageVerdict:
    """Result of the deterministic German-only turn gate."""

    is_german: bool
    english_ratio: float
    english_hits: tuple[str, ...]
    german_hits: tuple[str, ...]
    reason: str


@dataclass(frozen=True)
class ValidationResult:
    """Result of deterministic German surface-form validation."""

    ok: bool
    unknown_tokens: tuple[str, ...]
    checked_count: int


@dataclass(frozen=True)
class VocabEntry:
    """Normalized vocabulary entry extracted from Goethe/VocabForge/Kaikki sources."""

    lemma: str
    cefr: str
    gender: str
    pos: str
    gloss_en: str
    source: str
    forms: tuple[str, ...] = ()


@dataclass(frozen=True)
class IngestReport:
    """Defensive ingestion summary tracking valid rows and quarantined errors."""

    loaded: int
    quarantined: int
    sample_errors: tuple[str, ...]


def tokenize_german(text: str) -> list[str]:
    """Extract alphabetic German tokens (preserving umlauts and ß)."""
    return _WORD_RE.findall(text)


def detect_german_turn(
    text: str,
    known_german_forms: frozenset[str] | None = None,
) -> LanguageVerdict:
    """Determine deterministically whether a learner message is genuinely German."""
    tokens = [fold(t) for t in tokenize_german(text)]
    if not tokens:
        return LanguageVerdict(False, 0.0, (), (), "Empty message — please write in German.")

    german_set = (
        _GERMAN_ANCHORS if known_german_forms is None else (_GERMAN_ANCHORS | known_german_forms)
    )
    en_hits = tuple(t for t in tokens if t in _ENGLISH_STOPWORDS and t not in _GERMAN_ANCHORS)
    de_hits = tuple(t for t in tokens if t in german_set or any(ch in t for ch in "äöüß"))

    ratio = len(en_hits) / len(tokens)
    if (
        len(en_hits) >= _MIN_ENGLISH_HITS_BLOCK
        or (len(en_hits) >= 1 and len(de_hits) == 0)
        or ratio >= _MAX_ENGLISH_RATIO_ALLOW
    ):
        return LanguageVerdict(
            is_german=False,
            english_ratio=round(ratio, 4),
            english_hits=en_hits,
            german_hits=de_hits,
            reason=f"English detected ({', '.join(en_hits[:4])}) — respond in German to advance.",
        )
    if not de_hits and len(tokens) >= _MIN_UNRECOGNIZED_TOKENS:
        return LanguageVerdict(
            is_german=False,
            english_ratio=round(ratio, 4),
            english_hits=en_hits,
            german_hits=de_hits,
            reason="Could not recognize German words — use your Training Playground vocabulary.",
        )
    return LanguageVerdict(
        is_german=True,
        english_ratio=round(ratio, 4),
        english_hits=en_hits,
        german_hits=de_hits,
        reason="Valid German turn.",
    )


def _is_known_compound(token: str, forms: frozenset[str]) -> bool:
    if len(token) < _MIN_COMPOUND_LEN:
        return False
    for split in range(_MIN_COMPOUND_PART, len(token) - 2):
        left, right = token[:split], token[split:]
        if left in forms and right in forms:
            return True
        if (
            len(right) > _MIN_COMPOUND_PART
            and right[0] in {"s", "n"}
            and left in forms
            and right[1:] in forms
        ):
            return True
    return False


class Lexicon:
    """In-memory deterministic A1-C2 German surface-form and lemma validator."""

    def __init__(
        self,
        forms: Iterable[str],
        lemmas: dict[str, dict[str, str]] | None = None,
    ) -> None:
        self._forms: frozenset[str] = (
            frozenset(fold(f) for f in forms if f.strip()) | _GERMAN_ANCHORS
        )
        self._lemmas: dict[str, dict[str, str]] = lemmas or {}

    @property
    def size(self) -> int:
        return len(self._forms)

    @property
    def forms(self) -> frozenset[str]:
        return self._forms

    def contains(self, token: str) -> bool:
        folded = fold(token)
        return folded in self._forms or _is_known_compound(folded, self._forms)

    def validate_surface(
        self,
        text: str,
        *,
        extra_allowed: Iterable[str] = (),
    ) -> ValidationResult:
        """Check every alphabetic token against known German forms and allowed proper nouns."""
        tokens = tokenize_german(text)
        extra = frozenset(fold(x) for x in extra_allowed if x.strip())
        unknown: list[str] = []
        for raw in tokens:
            folded = fold(raw)
            if folded in extra or self.contains(folded):
                continue
            unknown.append(raw)
        return ValidationResult(
            ok=len(unknown) == 0,
            unknown_tokens=tuple(unknown),
            checked_count=len(tokens),
        )

    @classmethod
    def from_store(cls, store: Store) -> Lexicon:
        """Hydrate deterministic lexicon from Store's words and lexicon collections."""
        forms: set[str] = set()
        lemmas: dict[str, dict[str, str]] = {}
        for rec in store.list_records("lexicon"):
            if rec.id.startswith("form:"):
                forms.add(rec.id.removeprefix("form:"))
            if rec.document:
                forms.update(tokenize_german(rec.document))
        for rec in store.list_records("words"):
            lemma = str(rec.metadata.get("lemma", "")).strip()
            if lemma:
                forms.update(tokenize_german(lemma))
                lemmas[fold(lemma)] = {
                    "cefr": str(rec.metadata.get("cefr", "B1")),
                    "gender": str(rec.metadata.get("gender", "")),
                    "gloss_en": str(rec.metadata.get("gloss_en", "")),
                    "pos": str(rec.metadata.get("pos", "")),
                }
        return cls(forms=forms, lemmas=lemmas)


def iter_kaikki_german(
    gz_path: Path,
    *,
    limit: int | None = None,
) -> tuple[Iterator[VocabEntry], list[str]]:
    """Stream validated German entries from Kaikki JSONL.gz with quarantine error log."""
    errors: list[str] = []

    def _gen() -> Iterator[VocabEntry]:
        yielded = 0
        with gzip.open(gz_path, "rt", encoding="utf-8") as fh:
            for line_no, line in enumerate(fh, start=1):
                if limit is not None and yielded >= limit:
                    break
                try:
                    row = json.loads(line)
                except json.JSONDecodeError as exc:
                    if len(errors) < _MAX_KAIKKI_SAMPLE_ERRORS:
                        errors.append(f"line {line_no}: invalid JSON ({exc.msg})")
                    continue
                word = str(row.get("word", "")).strip()
                if not word or not _WORD_RE.search(word):
                    continue
                senses = row.get("senses") or []
                gloss = ""
                if senses and isinstance(senses[0], dict):
                    glosses = senses[0].get("glosses") or []
                    if glosses:
                        gloss = str(glosses[0]).strip()
                raw_forms = row.get("forms") or []
                inflections = tuple(
                    dict.fromkeys(
                        str(f.get("form", "")).strip()
                        for f in raw_forms
                        if isinstance(f, dict) and str(f.get("form", "")).strip()
                    )
                )
                yielded += 1
                yield VocabEntry(
                    lemma=word,
                    cefr="C1",
                    gender="",
                    pos=str(row.get("pos", "")),
                    gloss_en=gloss,
                    source="kaikki",
                    forms=inflections[:24],
                )

    return _gen(), errors


def load_vocabforge_cefr(root_dir: Path) -> tuple[list[VocabEntry], IngestReport]:
    """Defensively load CEFR A1-C2 German vocab CSV files from VocabForge directory."""
    entries: list[VocabEntry] = []
    quarantined = 0
    sample_errors: list[str] = []
    seen: set[tuple[str, str]] = set()

    for csv_path in sorted(root_dir.rglob("*.csv")):
        band_match = re.search(
            r"(?<![A-Za-z0-9])(A1|A2|B1|B2|C1|C2)(?![A-Za-z0-9])",
            csv_path.name,
            re.IGNORECASE,
        )
        fallback_cefr = band_match.group(1).upper() if band_match else "B1"
        try:
            with csv_path.open("r", encoding="utf-8", errors="replace", newline="") as fh:
                reader = csv.DictReader(fh)
                for row in reader:
                    word = (
                        row.get("word")
                        or row.get("lemma")
                        or row.get("german")
                        or row.get("Word")
                        or ""
                    ).strip()
                    if not word or not _WORD_RE.search(word):
                        quarantined += 1
                        continue
                    cefr = (row.get("cefr") or row.get("level") or fallback_cefr).strip().upper()
                    if cefr not in {"A1", "A2", "B1", "B2", "C1", "C2"}:
                        cefr = fallback_cefr
                    key = (fold(word), cefr)
                    if key in seen:
                        continue
                    seen.add(key)
                    entries.append(
                        VocabEntry(
                            lemma=word,
                            cefr=cefr,
                            gender=(row.get("gender") or row.get("article") or "").strip(),
                            pos=(row.get("pos") or row.get("part_of_speech") or "").strip(),
                            gloss_en=(
                                row.get("english")
                                or row.get("gloss_en")
                                or row.get("translation")
                                or ""
                            ).strip(),
                            source=f"vocabforge:{csv_path.name}",
                        )
                    )
        except OSError as exc:
            quarantined += 1
            if len(sample_errors) < _MAX_CSV_SAMPLE_ERRORS:
                sample_errors.append(f"{csv_path.name}: {exc}")

    report = IngestReport(
        loaded=len(entries),
        quarantined=quarantined,
        sample_errors=tuple(sample_errors),
    )
    return entries, report
