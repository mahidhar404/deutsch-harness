"""Schemas for a learner-requested mission, written in three small parts.

Small local models lose track of one huge JSON object, so each part is generated and checked on
its own. `merge_parts` joins them with a checked practice set (`backend/mission_maker.py`) into the
story format that `backend/stories.py` accepts.
"""

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import BaseModel, Field, field_validator, model_validator

SHORTEST_STEM = 2
SceneKey = Literal[
    "flat",
    "train",
    "office",
    "bakery",
    "clinic",
    "bank",
    "heating",
    "post",
    "interview",
    "hallway",
    "street",
]


class Line(BaseModel):
    """A German line with its English line."""

    de: str = Field(min_length=1)
    en: str = Field(min_length=1)


class StoryNpc(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    gender: Literal["m", "f"]
    persona_en: str = Field(min_length=5, max_length=200)
    tone: Literal["strict_sie", "sweet_du"]


class StoryGoal(BaseModel):
    goal_en: str = Field(min_length=5)
    pass_if_en: str = Field(min_length=5)
    example: Line
    must_include: list[list[str]] = Field(min_length=1, max_length=3)
    npc_ask: Line
    npc_yes: Line
    npc_push: Line

    @model_validator(mode="after")
    def _example_passes(self) -> Self:
        said = self.example.de.casefold()
        # "an" is in "kann" and "dann", so such a short stem would let almost anything pass.
        groups = [[s for s in g if len(s) > SHORTEST_STEM] for g in self.must_include]
        usable = [g for g in groups if any(s and s.casefold() in said for s in g)]
        if not usable:
            msg = "must_include does not match the goal's own example"
            raise ValueError(msg)
        self.must_include = usable
        return self


class StoryCore(BaseModel):
    """Part 1: who, where, why, and the three goals."""

    title_en: str = Field(min_length=3, max_length=60)
    title_de: str = Field(min_length=3, max_length=60)
    city: str = Field(min_length=2)
    place_en: str = Field(min_length=2)
    scene: SceneKey
    npc: StoryNpc
    story_en: str = Field(min_length=40, max_length=700)
    opener: Line
    goals: list[StoryGoal] = Field(min_length=3, max_length=3)


class StoryWord(BaseModel):
    de: str = Field(min_length=1, description="Nouns include der, die or das")
    en: str = Field(min_length=1)
    emoji: str = Field(min_length=1, max_length=8, description="One emoji, different for each word")
    sentence: Line


class StoryWords(BaseModel):
    """Part 2: ten words that can all be seen in one picture of the scene."""

    words: list[StoryWord] = Field(min_length=10, max_length=10)
    picture_prompt_en: str = Field(min_length=20)

    @field_validator("words")
    @classmethod
    def _all_different(cls, words: list[StoryWord]) -> list[StoryWord]:
        if len({w.de.casefold() for w in words}) != len(words):
            msg = "the ten words must all be different"
            raise ValueError(msg)
        return words


class StoryTrick(BaseModel):
    trigger: Line = Field(description="Two pieces joined with ' + ', such as 'mit + der Bus'")
    snapped: Line
    why_en: str = Field(min_length=5)
    good: Line
    bad: Line


class StoryPattern(BaseModel):
    label_en: str = Field(min_length=3)
    template: Line = Field(description="Both languages contain ___ exactly once")
    options: list[Line] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def _has_slot(self) -> Self:
        if "___" not in self.template.de or "___" not in self.template.en:
            msg = "template needs ___ in both languages"
            raise ValueError(msg)
        return self


class StoryLego(BaseModel):
    chunks: list[Line] = Field(min_length=3, max_length=6)
    target_en: str = Field(min_length=3)


class StoryBlunder(BaseModel):
    wrong: Line
    right: Line
    reaction: Line
    why_en: str = Field(min_length=5)


class StoryPractice(BaseModel):
    """The practice before the conversation. It is taught only after a second check."""

    tricks: list[StoryTrick] = Field(min_length=2, max_length=2)
    pattern: StoryPattern
    lego: StoryLego
    blunder: StoryBlunder


class StoryListening(Line):
    question_en: str = Field(min_length=5)
    options: list[str] = Field(min_length=3, max_length=3)
    correct_index: int = Field(ge=0, le=2)


class StoryReading(BaseModel):
    title: Line
    clauses: list[Line] = Field(min_length=3, max_length=3)
    trap_index: int = Field(ge=0, le=2, description="The clause that is unfair or absurd")


class StoryWriting(BaseModel):
    prompt_en: str = Field(min_length=10)
    required_words: list[str] = Field(min_length=1, max_length=2)
    reference: Line

    @model_validator(mode="after")
    def _words_in_reference(self) -> Self:
        said = self.reference.de.casefold()
        usable = [w for w in self.required_words if w.casefold() in said]
        if not usable:
            msg = "the reference text must contain the required words"
            raise ValueError(msg)
        self.required_words = usable
        return self


class StoryInsight(BaseModel):
    title: str = Field(min_length=3)
    text_en: str = Field(min_length=20)


class StoryFinish(BaseModel):
    """Part 3: a surprise, a tip, the closing tasks, background facts, and the live viewers."""

    interruption: Line = Field(description="Someone else suddenly speaks during the talk")
    voicemail: Line = Field(description="A funny tip from someone who tried this before")

    listening: StoryListening
    reading: StoryReading
    writing: StoryWriting
    lukas_psychology: list[StoryInsight] = Field(min_length=2, max_length=2)
    culture: list[StoryInsight] = Field(min_length=2, max_length=2)
    viewers: list[Line] = Field(min_length=3, max_length=5)


STORY_PARTS: tuple[tuple[str, type[BaseModel], str], ...] = (
    ("core", StoryCore, "the scene, the character, the background story and the three goals"),
    ("words", StoryWords, "ten useful new words that can all be seen in one picture of the scene"),
    (
        "finish",
        StoryFinish,
        "an interruption, a voicemail with a tip, a voice note with a question, "
        "a short document with one unfair clause, "
        "a writing task, two German psychology facts, two German culture facts and lively "
        "viewer chat lines",
    ),
)


PRACTICE_ABOUT = (
    "the practice for this story: two tricks about word order, articles or fixed phrases that the "
    "goals need (`good` is right and `bad` has a real mistake), one sentence pattern whose options "
    "are only the missing words without a full stop, one useful sentence cut into 3 to 6 blocks, "
    "and one blunder that is correct German in the wrong tone"
)


def _marked(bad: dict[str, str]) -> dict[str, str]:
    """Without a note, the English line of a wrong sentence looks just like the right one."""
    return bad if "(" in bad["en"] else {**bad, "en": f"{bad['en']} (wrong form)"}


def as_practice(part: StoryPractice) -> dict[str, Any]:
    """Bring an AI-written practice set into the agreed story format."""
    raw = part.model_dump()
    chunks = raw["lego"]["chunks"]
    target = {"de": " ".join(c["de"] for c in chunks), "en": raw["lego"]["target_en"]}
    return {
        **raw,
        "tricks": [{**t, "rule_id": "OTHER", "bad": _marked(t["bad"])} for t in raw["tricks"]],
        "lego": {"en": target["en"], "chunks": chunks, "target": target},
    }


def merge_parts(parts: dict[str, dict[str, Any]], practice: dict[str, Any]) -> dict[str, Any]:
    """Join the AI's parts and the checked practice set into one story in the agreed format."""
    story: dict[str, Any] = {}
    for part in parts.values():
        story.update(part)
    return {**story, **practice, "chapter": "Your own missions"}
