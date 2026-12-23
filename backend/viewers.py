"""The live crowd when no AI is running: a fixed cast reacting to what just happened."""

from __future__ import annotations

from typing import Literal

from backend.campaign import MissionBlueprint

Moment = Literal["goal", "all_done", "push", "tone", "chat"]
ViewerLine = tuple[str, str, str]

_CAST: dict[Moment, tuple[ViewerLine, ...]] = {
    "goal": (
        ("@kiosk_kalle", "TOOOR! Das Ziel ist geschafft!", "GOAL! That one’s done!"),
        ("@oma_erna", "Ach, wie schön! Ich bin ganz gerührt.", "Oh, how lovely! I’m so moved."),
        (
            "@studi_ravi",
            "Ja! Genau so mache ich es morgen auch!",
            "Yes! I’ll do it just like that!",
        ),
        ("@max_berlin", "Na also, läuft doch.", "There you go, it’s working."),
        ("@lena_hh", "Sehr klar gesagt. Respekt!", "Very clearly said. Respect!"),
    ),
    "all_done": (
        ("@kiosk_kalle", "Schlusspfiff! Das ist der Sieg!", "Final whistle! That’s the win!"),
        (
            "@oma_erna",
            "Ich hole den Kuchen. Das feiern wir!",
            "I’ll get the cake. We’re celebrating!",
        ),
        ("@studi_ravi", "Alle drei Ziele! Unglaublich!", "All three goals! Unbelievable!"),
    ),
    "push": (
        ("@max_berlin", "Da fehlt noch was, wa?", "Something’s still missing, huh?"),
        ("@kiosk_kalle", "Knapp vorbei! Noch ein Versuch!", "Just wide! One more try!"),
        (
            "@oma_erna",
            "Nur Mut, mein Schatz. Erzähl genauer!",
            "Be brave, dear. Say it more exactly!",
        ),
        ("@lena_hh", "Ein Detail mehr, dann passt es.", "One more detail and it fits."),
    ),
    "tone": (
        ("@oma_erna", "Oh je, der Ton! Schnell retten!", "Oh dear, the tone! Quick, save it!"),
        ("@max_berlin", "Autsch. Das war der falsche Ton.", "Ouch. That was the wrong tone."),
        ("@kiosk_kalle", "Gelbe Karte!", "Yellow card!"),
    ),
    "chat": (
        ("@studi_ravi", "Ich schreibe alles mit!", "I’m writing everything down!"),
        ("@lena_hh", "Das wird spannend.", "This is getting exciting."),
        ("@kiosk_kalle", "Das Spiel ist noch offen!", "The match is still open!"),
    ),
}
_TONES: dict[Moment, str] = {
    "goal": "green",
    "all_done": "green",
    "push": "amber",
    "tone": "rose",
    "chat": "neutral",
}
_STORY_HANDLES = ("@max_berlin", "@oma_erna", "@studi_ravi", "@lena_hh", "@kiosk_kalle")


def _message(line: ViewerLine, tone: str) -> dict[str, str]:
    handle, german, english = line
    return {
        "handle": handle,
        "message": german,
        "subtitle_en": english,
        "tone": tone,
        "clip_rule_id": "",
    }


def react(mission: MissionBlueprint, moment: Moment, turn_no: int) -> tuple[dict[str, str], ...]:
    """Two reactions to the moment, plus one line about this story while there are some left."""
    pool = _CAST[moment]
    picked = [pool[(turn_no + offset) % len(pool)] for offset in range(2)]
    feed = [_message(line, _TONES[moment]) for line in picked]
    if turn_no < len(mission.viewers_de):
        handle = _STORY_HANDLES[turn_no % len(_STORY_HANDLES)]
        story = (handle, mission.viewers_de[turn_no], mission.viewers_en[turn_no])
        feed.insert(1, _message(story, "neutral"))
    return tuple(feed)
