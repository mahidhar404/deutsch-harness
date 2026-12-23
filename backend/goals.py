"""Goal gates for the live conversation: rule checks, scripted replies, and saved progress.

A goal counts only when the learner's own German earns it. A local or cloud AI judges the meaning
when one is running. These rules always apply on top of it, and stand in for it when none is.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass

from backend.campaign import CefrBand, MissionBlueprint, MissionGoal, ToneRegister
from backend.config import fold
from backend.events import EventRecord
from backend.lexicon import detect_german_turn, tokenize_german
from backend.stories import stems_hit

TRUST_START = 20
TRUST_PER_GOAL = 20
TRUST_PER_CLEAN_TURN = 5
MAX_CLEAN_TURN_TRUST = 20
MAX_GOALS_PER_TURN = 2
MIN_UNIQUE_RATIO = 0.7
MIN_SENTENCE_GLUE = 2
# "Der Koffer, die Tasche, das Foto" has many small words and is still only a list.
_ARTICLES = frozenset({"der", "die", "das", "den", "dem", "ein", "eine", "einen", "und", "mein"})
MIN_VERB = 4
# Common words that end in t like "wohnt" but are no verbs.
_T_WORDS = frozenset(
    {"nicht", "jetzt", "seit", "kaputt", "laut", "leicht", "schlecht", "nett", "echt", "weit"}
    | {"bunt", "vielleicht", "bekannt", "acht", "samt", "sonst", "selbst", "zuerst", "zuletzt"}
    | {"meist", "erst", "fast", "fest", "dort", "sofort", "insgesamt", "überhaupt", "kalt"}
)
# One of these is enough to show that someone does something: it is no bare list of words.
_SENTENCE_SIGNS = frozenset(
    {"ich", "du", "er", "es", "wir", "ihr", "man", "ist", "sind", "bin", "bist", "war", "gibt"}
    | {"habe", "hast", "hat", "haben", "kann", "können", "muss", "möchte", "geht", "kommt"}
)
MAX_ECHO_RATIO = 0.8

# A message shorter than this cannot earn a goal. One-word answers are still fine as small talk.
MIN_WORDS_FOR_GOAL: dict[CefrBand, int] = {
    "A1": 4,
    "A2": 5,
    "B1": 7,
    "B2": 9,
    "C1": 11,
    "C2": 12,
}

_DU_RE = re.compile(r"\b(du|dich|dir|dein\w{0,2})\b", re.IGNORECASE)
_SIE_RE = re.compile(r"(?<![.!?:]\s)(?<!^)\b(Sie|Ihnen|Ihr(?:e[nmrs]?)?)\b")
_ALL_DONE = ("Wunderbar, dann haben wir alles besprochen!", "Wonderful, then we’ve covered it all!")


@dataclass(frozen=True)
class SavedTurn:
    """One accepted learner message with everything the review pages need later."""

    text_de: str
    text_en: str
    npc_de: str
    npc_en: str
    correction_de: str
    why_en: str
    status: str
    tone_ok: bool


@dataclass(frozen=True)
class MissionProgress:
    """Where the learner stands in the current run of a mission, rebuilt from the event log."""

    evidence: tuple[str, ...]
    turns: tuple[SavedTurn, ...]

    @property
    def open_goals(self) -> tuple[int, ...]:
        return tuple(i for i, quote in enumerate(self.evidence) if not quote)

    @property
    def goals_met(self) -> tuple[bool, ...]:
        return tuple(bool(quote) for quote in self.evidence)

    @property
    def tone_ok(self) -> bool:
        return self.turns[-1].tone_ok if self.turns else True

    @property
    def ready(self) -> bool:
        return not self.open_goals and self.tone_ok

    @property
    def trust(self) -> int:
        clean = sum(1 for t in self.turns if t.status == "green" and t.tone_ok)
        earned = sum(self.goals_met) * TRUST_PER_GOAL
        return min(
            100,
            TRUST_START + earned + min(MAX_CLEAN_TURN_TRUST, clean * TRUST_PER_CLEAN_TURN),
        )


@dataclass(frozen=True)
class RuleVerdict:
    """What the rules can say for certain about one message."""

    goals: tuple[int, ...]
    tone_slip: str | None
    note_en: str


def goals_of(mission: MissionBlueprint) -> tuple[MissionGoal, ...]:
    """The mission's goals. Older missions only list objectives, so give those a basic check."""
    if mission.goals:
        return mission.goals
    du = mission.initial_hidden_tone == "sweet_du"
    return tuple(
        MissionGoal(
            goal_en=objective,
            pass_if_en=f"The learner clearly and concretely does this in German: {objective}",
            npc_ask_de="Erzähl mir bitte mehr davon." if du else "Erzählen Sie mir bitte mehr.",
            npc_ask_en="Please tell me more.",
            npc_yes_de="Gut, das habe ich verstanden.",
            npc_yes_en="Good, I understood that.",
            npc_push_de="Kannst du das genauer sagen?" if du else "Können Sie das genauer sagen?",
            npc_push_en="Can you say that more precisely?",
        )
        for objective in mission.objectives_en
    )


def project_progress(events: Sequence[EventRecord], mission: MissionBlueprint) -> MissionProgress:
    """Replay this mission's turns since it was last passed. Other versions do not count."""
    evidence = ["" for _ in goals_of(mission)]
    turns: list[SavedTurn] = []
    for ev in events:
        if ev.payload.get("mission_id") != mission.mission_id:
            continue
        if ev.kind == "MissionPassed":
            evidence = ["" for _ in evidence]
            turns = []
        if ev.kind != "TurnLogged" or ev.payload.get("content_hash") != mission.content_hash:
            continue
        text = str(ev.payload.get("text_de", ""))
        turns.append(saved_turn(ev))
        for idx in ev.payload.get("goals", ()):
            if isinstance(idx, int) and 0 <= idx < len(evidence):
                evidence[idx] = text
    return MissionProgress(evidence=tuple(evidence), turns=tuple(turns))


def saved_turn(ev: EventRecord) -> SavedTurn:
    p = ev.payload
    return SavedTurn(
        text_de=str(p.get("text_de", "")),
        text_en=str(p.get("text_en", "")),
        npc_de=str(p.get("npc_de", "")),
        npc_en=str(p.get("npc_en", "")),
        correction_de=str(p.get("correction_de", "")),
        why_en=str(p.get("why_en", "")),
        status=str(p.get("status", "")),
        tone_ok=bool(p.get("tone_ok", True)),
    )


def tone_slip(text_de: str, tone: ToneRegister) -> str | None:
    """Return the word that breaks the character's register, or None.

    A capital "Sie" at the start of a sentence can also mean "she", so it is never flagged there.
    """
    match = (_DU_RE if tone == "strict_sie" else _SIE_RE).search(text_de.strip())
    return match.group(1) if match else None


def _has_he_she_verb(text_de: str) -> bool:
    """See the verb in "Der Zug fährt ab": small first letter, ends in t, no known other word."""
    words = [w for w in tokenize_german(text_de) if w not in _T_WORDS and len(w) >= MIN_VERB]
    return any(w[0].islower() and w.endswith("t") for w in words)


def is_real_message(text_de: str, cefr: CefrBand, last_npc_line: str) -> str | None:
    """Return why a message is too thin to earn a goal, or None when it is a real attempt."""
    tokens = [fold(t) for t in tokenize_german(text_de)]
    needed = MIN_WORDS_FOR_GOAL[cefr]
    if len(tokens) < needed:
        return f"Say it in a full sentence, with at least {needed} words."
    unique = set(tokens)
    if len(unique) / len(tokens) < MIN_UNIQUE_RATIO:
        return "You repeated the same words. Say something new."
    hits = [h for h in detect_german_turn(text_de).german_hits if fold(h) not in _ARTICLES]
    glued = len(hits) >= MIN_SENTENCE_GLUE
    if not glued and not unique & _SENTENCE_SIGNS and not _has_he_she_verb(text_de):
        return "That is a list of words. Make it a sentence, with someone doing something."
    echoed = {fold(t) for t in tokenize_german(last_npc_line)}
    if len(unique & echoed) / len(unique) >= MAX_ECHO_RATIO:
        return "That mostly repeats their words. Answer in your own."
    return None


def judge_by_rules(
    text_de: str,
    mission: MissionBlueprint,
    progress: MissionProgress,
    last_npc_line: str,
) -> RuleVerdict:
    """Decide which open goals this message earns without any AI."""
    slip = tone_slip(text_de, mission.initial_hidden_tone)
    if slip:
        wanted = "Sie" if mission.initial_hidden_tone == "strict_sie" else "du"
        note = f"“{slip}” is the wrong tone for {mission.npc_name}. Use “{wanted}” here."
        return RuleVerdict((), slip, note)
    thin = is_real_message(text_de, mission.cefr, last_npc_line)
    if thin:
        return RuleVerdict((), None, thin)
    goals = goals_of(mission)
    earned = tuple(
        idx for idx in progress.open_goals if all(stems_hit(text_de, goals[idx].must_include))
    )[:MAX_GOALS_PER_TURN]
    if earned or not progress.open_goals:
        return RuleVerdict(earned, None, "")
    return RuleVerdict((), None, f"Still open: {goals[progress.open_goals[0]].goal_en}")


def confirmed_goals(
    claimed: Sequence[tuple[int, str]],
    text_de: str,
    progress: MissionProgress,
) -> tuple[int, ...]:
    """Keep the AI's goal claims only when it quotes words the learner really wrote."""
    said = " ".join(tokenize_german(fold(text_de)))
    kept: list[int] = []
    for idx, quote in claimed:
        words = " ".join(tokenize_german(fold(quote)))
        if idx in progress.open_goals and idx not in kept and words and words in said:
            kept.append(idx)
    return tuple(kept[:MAX_GOALS_PER_TURN])


def next_line(
    mission: MissionBlueprint,
    progress: MissionProgress,
    earned: Sequence[int],
    slip: str | None,
) -> tuple[str, str]:
    """The character's scripted answer: react to what was earned, then lead to the next goal."""
    goals = goals_of(mission)
    if slip and mission.playground.blunder_previews:
        reaction = mission.playground.blunder_previews[0]
        return reaction.npc_reaction_de, reaction.npc_reaction_en or "They did not like that tone."
    still_open = [idx for idx in progress.open_goals if idx not in earned]
    if not earned:
        if not still_open:
            return _ALL_DONE
        goal = goals[still_open[0]]
        return goal.npc_push_de, goal.npc_push_en
    done = goals[earned[-1]]
    if not still_open:
        return done.npc_yes_de, done.npc_yes_en
    ask = goals[still_open[0]]
    return f"{done.npc_yes_de} {ask.npc_ask_de}", f"{done.npc_yes_en} {ask.npc_ask_en}"
