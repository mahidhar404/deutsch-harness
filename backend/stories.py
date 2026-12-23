"""Hand-written mission stories: loading, checking, and conversion to `MissionBlueprint`.

Each CEFR band has one JSON file in `context/stories/`. A story carries everything a mission
needs: 10 words, 3 goals with a scripted conversation, tricks, German psychology and culture,
and an English line for every German line. `check_story` enforces that before anything is seeded.
"""

from __future__ import annotations

import json
import re
from dataclasses import replace
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal, cast

from backend.campaign import (
    BlunderPreview,
    CefrBand,
    DoorstepDistractionEvent,
    InsightCard,
    LegoSentenceExercise,
    MissionBlueprint,
    MissionGoal,
    MissionTrack,
    PuzzleTrickCard,
    SealTheDealSpec,
    SentenceBlueprint,
    ToneRegister,
    TrainingPlaygroundPacket,
    WordTrainingCard,
)
from backend.config import ROOT, fold

STORIES_DIR = ROOT / "context" / "stories"
WORDS_PER_STORY = 10
GOALS_PER_STORY = 3
MIN_TRICKS = 2
MIN_INSIGHTS = 2
MIN_VIEWER_LINES = 3
CHOICES_PER_QUESTION = 3
SHORT_STEM = 3
_ARTICLE_RE = re.compile(r"^(der|die|das)\s", re.IGNORECASE)
_MISSION_ID_RE = re.compile(r"^(A1|A2|B1|B2|C1|C2)-(\d{3})$")
_WORD_ID_RE = re.compile(r"[^a-z0-9]+")
_SLOT = "___"


class StoryError(ValueError):
    """Raised when a story file breaks the agreed format."""


def _pair_errors(node: Any, path: str) -> list[str]:
    """Every object with a `de` line must also have an `en` line (the app-wide English rule)."""
    errors: list[str] = []
    if isinstance(node, dict):
        if "de" in node:
            errors.extend(
                f"{path}.{lang} is empty"
                for lang in ("de", "en")
                if not str(node.get(lang) or "").strip()
            )
        for key, child in node.items():
            errors.extend(_pair_errors(child, f"{path}.{key}"))
    elif isinstance(node, list):
        for idx, child in enumerate(node):
            errors.extend(_pair_errors(child, f"{path}[{idx}]"))
    return errors


def _stem_in(text_folded: str, stem: str) -> bool:
    """Short stems count only at the start of a word, so "rot" does not match "Brot"."""
    wanted = fold(stem)
    if len(wanted) > SHORT_STEM or not wanted.isalpha():
        return bool(wanted) and wanted in text_folded
    return re.search(rf"\b{re.escape(wanted)}", text_folded) is not None


def stems_hit(text_de: str, groups: tuple[tuple[str, ...], ...]) -> tuple[bool, ...]:
    """For each group, report whether at least one of its stems occurs in the learner's text."""
    folded = fold(text_de)
    return tuple(any(_stem_in(folded, stem) for stem in group) for group in groups)


def _count_errors(raw: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if len(raw["words"]) != WORDS_PER_STORY:
        errors.append(f"needs {WORDS_PER_STORY} words, has {len(raw['words'])}")
    if len({fold(w["de"]) for w in raw["words"]}) != len(raw["words"]):
        errors.append("a word appears twice")
    if len(raw["goals"]) != GOALS_PER_STORY:
        errors.append(f"needs {GOALS_PER_STORY} goals, has {len(raw['goals'])}")
    if len(raw["tricks"]) < MIN_TRICKS:
        errors.append(f"needs {MIN_TRICKS} tricks")
    errors.extend(
        f"needs {MIN_INSIGHTS} {key} cards"
        for key in ("lukas_psychology", "culture")
        if len(raw[key]) < MIN_INSIGHTS
    )
    if len(raw["viewers"]) < MIN_VIEWER_LINES:
        errors.append(f"needs {MIN_VIEWER_LINES} viewer lines")
    return errors


def _answer_errors(raw: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    listening, reading, pattern = raw["listening"], raw["reading"], raw["pattern"]
    if len(listening["options"]) != CHOICES_PER_QUESTION or not (
        0 <= int(listening["correct_index"]) < CHOICES_PER_QUESTION
    ):
        errors.append("listening needs 3 options and a valid correct_index")
    if len(reading["clauses"]) != CHOICES_PER_QUESTION or not (
        0 <= int(reading["trap_index"]) < CHOICES_PER_QUESTION
    ):
        errors.append("reading needs 3 clauses and a valid trap_index")
    if _SLOT not in pattern["template"]["de"] or _SLOT not in pattern["template"]["en"]:
        errors.append(f"pattern needs {_SLOT} in both languages")
    built = " ".join(c["de"] for c in raw["lego"]["chunks"])
    if _plain(built) != _plain(raw["lego"]["target"]["de"]):
        errors.append("lego chunks do not build the target sentence")
    required = [fold(w) for w in raw["writing"]["required_words"]]
    reference = fold(raw["writing"]["reference"]["de"])
    if not required or any(w not in reference for w in required):
        errors.append("the writing reference misses a required word")
    for idx, goal in enumerate(raw["goals"], start=1):
        groups = tuple(tuple(g) for g in goal["must_include"])
        if not groups or not all(stems_hit(goal["example"]["de"], groups)):
            errors.append(f"goal {idx}: its own example does not pass must_include")
    return errors


def _plain(text: str) -> str:
    return " ".join(re.findall(r"\w+", fold(text)))


def check_story(raw: dict[str, Any]) -> list[str]:
    """Return every way a story breaks the format. An empty list means it can be published."""
    try:
        errors = [*_count_errors(raw), *_answer_errors(raw)]
        if raw["npc"]["tone"] not in ("strict_sie", "sweet_du"):
            errors.append("npc.tone must be strict_sie or sweet_du")
        if raw["npc"]["gender"] not in ("m", "f"):
            errors.append("npc.gender must be m or f")
    except (KeyError, TypeError, ValueError) as exc:
        return [f"missing or malformed field: {type(exc).__name__} {exc}"]
    errors.extend(_pair_errors(raw, "story"))
    return errors


def _gender_color(word_de: str) -> Literal["der", "die", "das", "adj"]:
    match = _ARTICLE_RE.match(word_de)
    return cast(Literal["der", "die", "das"], match.group(1).lower()) if match else "adj"


def word_id_for(mission_id: str, word_de: str) -> str:
    """Stable id from the word itself, so a replaced story never inherits another word's memory."""
    ascii_word = fold(word_de)
    for umlaut, plain in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        ascii_word = ascii_word.replace(umlaut, plain)
    return f"word:{mission_id.lower()}:{_WORD_ID_RE.sub('-', ascii_word).strip('-')}"


def _insights(items: list[dict[str, Any]]) -> tuple[InsightCard, ...]:
    return tuple(InsightCard(title=str(i["title"]), text_en=str(i["text_en"])) for i in items)


def _words(raw: dict[str, Any], mission_id: str) -> tuple[WordTrainingCard, ...]:
    return tuple(
        WordTrainingCard(
            word_id=word_id_for(mission_id, w["de"]),
            english_meaning=w["en"],
            german_word=w["de"],
            phonetic_guide=w["phonetic"],
            gender_color=_gender_color(w["de"]),
            context_sentence_de=w["sentence"]["de"],
            context_sentence_en=w["sentence"]["en"],
            visual_scene_prompt=raw["picture_prompt_en"],
            emoji=w["emoji"],
        )
        for w in raw["words"]
    )


def _tricks(raw: dict[str, Any], mission_id: str, cefr: CefrBand) -> tuple[PuzzleTrickCard, ...]:
    return tuple(
        PuzzleTrickCard(
            trick_id=f"trick:{mission_id.lower()}:{idx}",
            cefr=cefr,
            internal_rule_id=t["rule_id"],
            trigger_phrase=t["trigger"]["de"],
            snapped_phrase=t["snapped"]["de"],
            learner_analogy_en=t["why_en"],
            trick_title=f"{raw['title_en']}: trick {idx}",
            trick_explanation_en=t["why_en"],
            good_example_de=t["good"]["de"],
            bad_example_de=t["bad"]["de"],
            trigger_phrase_en=t["trigger"]["en"],
            snapped_phrase_en=t["snapped"]["en"],
            good_example_en=t["good"]["en"],
            bad_example_en=t["bad"]["en"],
        )
        for idx, t in enumerate(raw["tricks"], start=1)
    )


def _playground(raw: dict[str, Any], mission_id: str, cefr: CefrBand) -> TrainingPlaygroundPacket:
    blunder, pattern, lego = raw["blunder"], raw["pattern"], raw["lego"]
    goals = raw["goals"]
    return TrainingPlaygroundPacket(
        mission_id=mission_id,
        mentor_intro_en=f"Lukas: {raw['lukas_psychology'][0]['text_en']}",
        word_cards=_words(raw, mission_id),
        puzzle_tricks=_tricks(raw, mission_id, cefr),
        warmup_prompts=tuple(g["goal_en"] for g in goals),
        memory_palace_hotspots=tuple(w["de"] for w in raw["words"]),
        rejected_applicant_voicemail_de=raw["voicemail"]["de"],
        rejected_applicant_voicemail_en=raw["voicemail"]["en"],
        blunder_previews=(
            BlunderPreview(
                wrong_de=blunder["wrong"]["de"],
                right_de=blunder["right"]["de"],
                npc_reaction_de=blunder["reaction"]["de"],
                explanation_en=blunder["why_en"],
                wrong_en=blunder["wrong"]["en"],
                right_en=blunder["right"]["en"],
                npc_reaction_en=blunder["reaction"]["en"],
            ),
        ),
        sentence_blueprints=(
            SentenceBlueprint(
                label_en=pattern["label_en"],
                template_de=pattern["template"]["de"],
                slot_options=tuple(o["de"] for o in pattern["options"]),
                example_en=pattern["label_en"],
                template_en=pattern["template"]["en"],
                slot_options_en=tuple(o["en"] for o in pattern["options"]),
            ),
        ),
        lego_exercises=(
            LegoSentenceExercise(
                english_prompt=lego["target"]["en"],
                ordered_chunks=tuple(c["de"] for c in lego["chunks"]),
                target_sentence_de=lego["target"]["de"],
                ordered_chunks_en=tuple(c["en"] for c in lego["chunks"]),
            ),
        ),
        shadowing_sentences_de=tuple(w["sentence"]["de"] for w in raw["words"][:3]),
        shadowing_sentences_en=tuple(w["sentence"]["en"] for w in raw["words"][:3]),
        sparring_prompts_de=tuple(g["npc_ask"]["de"] for g in goals),
        sparring_prompts_en=tuple(g["npc_ask"]["en"] for g in goals),
        doorstep_distraction=DoorstepDistractionEvent(
            trigger_label="Interruption",
            interruption_de=raw["interruption"]["de"],
            interruption_en=raw["interruption"]["en"],
            composure_tip_en="Answer briefly, then go back to what you were saying.",
        ),
        psychology=_insights(raw["lukas_psychology"]),
        culture=_insights(raw["culture"]),
    )


def _seal(raw: dict[str, Any]) -> SealTheDealSpec:
    listening, reading, writing = raw["listening"], raw["reading"], raw["writing"]
    return SealTheDealSpec(
        listening_voice_note_de=listening["de"],
        listening_question_en=listening["question_en"],
        listening_options=tuple(listening["options"]),
        listening_correct_index=int(listening["correct_index"]),
        reading_doc_title=reading["title"]["de"],
        reading_clauses_de=tuple(c["de"] for c in reading["clauses"]),
        reading_trap_clause_index=int(reading["trap_index"]),
        writing_prompt_en=writing["prompt_en"],
        required_target_words=tuple(writing["required_words"]),
        required_internal_rule_ids=(raw["tricks"][0]["rule_id"],),
        listening_voice_note_en=listening["en"],
        reading_doc_title_en=reading["title"]["en"],
        reading_clauses_en=tuple(c["en"] for c in reading["clauses"]),
        reference_de=writing["reference"]["de"],
        reference_en=writing["reference"]["en"],
    )


def _goals(raw: dict[str, Any]) -> tuple[MissionGoal, ...]:
    return tuple(
        MissionGoal(
            goal_en=g["goal_en"],
            pass_if_en=g["pass_if_en"],
            example_de=g["example"]["de"],
            example_en=g["example"]["en"],
            must_include=tuple(tuple(str(s) for s in group) for group in g["must_include"]),
            npc_ask_de=g["npc_ask"]["de"],
            npc_ask_en=g["npc_ask"]["en"],
            npc_yes_de=g["npc_yes"]["de"],
            npc_yes_en=g["npc_yes"]["en"],
            npc_push_de=g["npc_push"]["de"],
            npc_push_en=g["npc_push"]["en"],
        )
        for g in raw["goals"]
    )


def blueprint_from_story(  # noqa: PLR0913 - the ids and position that a story does not know
    raw: dict[str, Any],
    *,
    mission_id: str,
    cefr: CefrBand,
    band_index: int,
    global_order: int,
    track: MissionTrack,
) -> MissionBlueprint:
    """Turn one checked story into a draft mission (its hash is set by the publication gate)."""
    errors = check_story(raw)
    if errors:
        msg = f"Story {mission_id}: " + "; ".join(errors[:6])
        raise StoryError(msg)
    npc = raw["npc"]
    return MissionBlueprint(
        mission_id=mission_id,
        cefr=cefr,
        band_index=band_index,
        global_order=global_order,
        track=track,
        is_boss_exam=track != "custom" and band_index % 5 == 0,
        arc_name=str(raw.get("chapter") or "Your own missions"),
        title=raw["title_en"],
        npc_name=npc["name"],
        npc_persona=npc["persona_en"],
        initial_hidden_tone=cast(ToneRegister, npc["tone"]),
        objectives_en=tuple(g["goal_en"] for g in raw["goals"]),
        cultural_codex_keys=(npc["tone"],),
        playground=_playground(raw, mission_id, cefr),
        seal_the_deal=_seal(raw),
        goals=_goals(raw),
        title_de=raw["title_de"],
        story_en=raw["story_en"],
        city=raw["city"],
        place_en=raw["place_en"],
        scene_key=raw["scene"],
        npc_gender=npc["gender"],
        opener_de=raw["opener"]["de"],
        opener_en=raw["opener"]["en"],
        picture_prompt_en=raw["picture_prompt_en"],
        viewers_de=tuple(v["de"] for v in raw["viewers"]),
        viewers_en=tuple(v["en"] for v in raw["viewers"]),
    )


def _load_file(path: Path) -> dict[str, dict[str, Any]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        msg = f"{path.name} must hold a JSON list of stories"
        raise StoryError(msg)
    stories: dict[str, dict[str, Any]] = {}
    for item in raw:
        mission_id = str(item.get("mission_id", "")) if isinstance(item, dict) else ""
        if not _MISSION_ID_RE.match(mission_id) or mission_id in stories:
            msg = f"{path.name}: bad or repeated mission_id '{mission_id}'"
            raise StoryError(msg)
        stories[mission_id] = item
    return stories


@lru_cache(maxsize=4)
def load_stories(stories_dir: Path = STORIES_DIR) -> dict[str, dict[str, Any]]:
    """Load every band file into one map keyed by mission id. Missing files are simply absent."""
    merged: dict[str, dict[str, Any]] = {}
    for path in sorted(stories_dir.glob("[ABC][12].json")):
        merged.update(_load_file(path))
    return merged


def as_revision(core: MissionBlueprint, mission_id: str, band_index: int) -> MissionBlueprint:
    """Replay a core story in the practice track. Words keep their ids, so memory carries over."""
    return replace(
        core,
        mission_id=mission_id,
        band_index=band_index,
        global_order=core.global_order + band_index - core.band_index,
        track="revision",
        title=f"{core.title} (encore)",
        playground=replace(core.playground, mission_id=mission_id),
    )
