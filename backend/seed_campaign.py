"""Phase 2: 600-Mission A1-C2 Campaign Seeder, Serialization & Publication/Immutability Gate.

INVARIANT:
- Writes strictly through `backend.store.Store` (never imports `chromadb`).
- Every learner-facing string is verified free of textbook grammar jargon.
- Once `first_viewed_at` is stamped (`published_immutable`), any mutation raises
  `ImmutableMissionError`.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Sequence
from dataclasses import asdict, dataclass, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal, cast

from backend.campaign import (
    BlunderPreview,
    CefrBand,
    DoorstepDistractionEvent,
    ImmutableMissionError,
    InsightCard,
    LegoSentenceExercise,
    MissionBlueprint,
    MissionEvalReport,
    MissionGoal,
    MissionLifecycleState,
    MissionTrack,
    PuzzleTrickCard,
    SealTheDealSpec,
    SeedSummary,
    SentenceBlueprint,
    ToneRegister,
    TrainingPlaygroundPacket,
    WordTrainingCard,
)
from backend.lexicon import Lexicon, load_vocabforge_cefr
from backend.store import Record, Store
from backend.stories import STORIES_DIR, as_revision, blueprint_from_story, load_stories

CEFR_BANDS: tuple[CefrBand, ...] = ("A1", "A2", "B1", "B2", "C1", "C2")
MISSIONS_PER_BAND = 100
CORE_MISSIONS_PER_BAND = 50
BOSS_EXAM_INTERVAL = 5
TRICKS_PER_MISSION = 4
MISSION_ID_PARTS = 2
TOTAL_MISSIONS = len(CEFR_BANDS) * MISSIONS_PER_BAND

FORBIDDEN_JARGON: tuple[str, ...] = (
    "dativ",
    "dative",
    "akkusativ",
    "accusative",
    "nominativ",
    "nominative",
    "genitiv",
    "genitive",
    "konjunktiv",
    "subjunctive",
    "plusquamperfekt",
    "pluperfect",
    "infinitive",
    "prep_dat_fixed",
    "prep_acc_fixed",
    "art_acc_masc",
    "art_gender",
    "prep_contraction",
    "prep_twoway",
    "prep_twoway_loc",
    "prep_twoway_dir",
)

_JARGON_RE = re.compile(
    r"\b(" + "|".join(re.escape(term) for term in FORBIDDEN_JARGON) + r")\b",
    re.IGNORECASE,
)

# 9 cities (coprime with 10 scenarios & 10 NPCs) so (city, npc, scenario) triples never lockstep.
_CITIES: tuple[str, ...] = (
    "Hamburg",
    "Berlin",
    "München",
    "Köln",
    "Frankfurt",
    "Stuttgart",
    "Leipzig",
    "Dresden",
    "Bremen",
)

_NPCS: tuple[tuple[str, str, ToneRegister], ...] = (
    ("Frau Weber", "Strict Hamburg landlord who values quiet hours and punctuality", "strict_sie"),
    ("Herr Brandt", "No-nonsense Deutsche Bahn inspector checking tickets", "strict_sie"),
    ("Frau Keller", "Detail-focused Bürgeramt clerk handling registration forms", "strict_sie"),
    ("Lukas Meier", "Warm German roommate sharing practical street tips", "sweet_du"),
    ("Dr. Hoffmann", "Direct clinic doctor expecting clear symptom descriptions", "strict_sie"),
    ("Katrin Schulz", "Friendly bakery owner who chats briskly with regulars", "sweet_du"),
    ("Herr Fischer", "Careful Sparkasse bank advisor verifying documents", "strict_sie"),
    ("Nina Becker", "Energetic coworker organizing the team lunch", "sweet_du"),
    ("Herr Wagner", "Experienced building caretaker fixing heating issues", "strict_sie"),
    ("Tobias Richter", "Supportive sports club captain welcoming newcomers", "sweet_du"),
)


@dataclass(frozen=True)
class _ScenarioSpec:
    scen_de: str
    scen_en: str
    key_word: str
    key_en: str
    noun_core: str
    context_de: str
    context_en: str
    voicemail_de: str
    voicemail_en: str
    blunder_wrong_de: str
    blunder_right_de: str
    blunder_right_du_de: str
    listening_de: str
    listening_du_de: str
    listening_q_en: str
    listening_options: tuple[str, str, str]
    listening_correct_idx: int
    reading_clause_ok_de: str
    reading_trap_de: str
    reference_de: str


_SCENARIOS: tuple[_ScenarioSpec, ...] = (
    _ScenarioSpec(
        scen_de="Wohnungsbesichtigung",
        scen_en="WG Room Negotiation",
        key_word="die Kaution",
        key_en="Security Deposit",
        noun_core="Kaution",
        context_de="Ich überweise die Kaution pünktlich vor dem Einzug.",
        context_en="I transfer the security deposit on time before moving in.",
        voicemail_de="Die Vermieterin achtet sehr genau auf die Kaution und die Ruhezeit.",
        voicemail_en="The landlord pays very close attention to the deposit and quiet hours.",
        blunder_wrong_de="Hey du, ich zahle keine Kaution!",
        blunder_right_de="Guten Tag, ich zahle die Kaution selbstverständlich pünktlich.",
        blunder_right_du_de="Hallo, ich überweise die Kaution natürlich pünktlich.",
        listening_de="Bitte überweisen Sie die Kaution bis Freitag um zwölf Uhr.",
        listening_du_de="Bitte überweis die Kaution bis Freitag um zwölf Uhr.",
        listening_q_en="By when must you transfer the security deposit?",
        listening_options=("Today at 18:00", "Friday at 12:00", "Next Wednesday"),
        listening_correct_idx=1,
        reading_clause_ok_de="Kaution: 800 Euro, rückzahlbar beim Auszug",
        reading_trap_de="Kaution: 9999 Euro in bar ohne Quittung",
        reference_de=(
            "Guten Tag, ich bestätige die Vereinbarung und überweise die Kaution pünktlich."
        ),
    ),
    _ScenarioSpec(
        scen_de="Fahrkartenkontrolle",
        scen_en="Train Ticket Explanation",
        key_word="die Fahrkarte",
        key_en="Train Ticket",
        noun_core="Fahrkarte",
        context_de="Ich zeige meine digitale Fahrkarte sofort im Zug vor.",
        context_en="I show my digital train ticket immediately on the train.",
        voicemail_de="Der Kontrolleur war streng, weil mein Akku leer war.",
        voicemail_en="The ticket inspector was strict because my battery was dead.",
        blunder_wrong_de="Warte mal, mein Ticket ist weg, egal!",
        blunder_right_de="Entschuldigung, ich habe die Fahrkarte in der App gespeichert.",
        blunder_right_du_de="Sorry, ich habe die Fahrkarte in der App gespeichert.",
        listening_de=(
            "Sie können die Fahrkarte innerhalb von sieben Tagen im Reisezentrum nachreichen."
        ),
        listening_du_de=(
            "Du kannst die Fahrkarte innerhalb von sieben Tagen im Reisezentrum nachreichen."
        ),
        listening_q_en="How many days do you have to present your valid ticket at the counter?",
        listening_options=("Two days", "Seven days", "Thirty days"),
        listening_correct_idx=1,
        reading_clause_ok_de="Nachreichfrist: 7 Tage im Reisezentrum",
        reading_trap_de="Bearbeitungsgebühr: 600 Euro sofort bar ohne Beleg",
        reference_de="Guten Tag, ich habe eine gültige Fahrkarte und reiche sie pünktlich nach.",
    ),
    _ScenarioSpec(
        scen_de="Anmeldung im Bürgeramt",
        scen_en="City Registration Desk",
        key_word="der Ausweis",
        key_en="ID Card",
        noun_core="Ausweis",
        context_de="Für die Anmeldung im Bürgeramt brauche ich meinen Ausweis.",
        context_en="For registration at the citizens office I need my ID card.",
        voicemail_de="Ohne gültigen Ausweis und Wohnungsgeberbestätigung schicken sie dich zurück.",
        voicemail_en="Without a valid ID and landlord confirmation they send you back.",
        blunder_wrong_de="Ich habe kein Ausweis dabei, mach trotzdem!",
        blunder_right_de="Guten Tag, ich habe meinen Ausweis und alle Unterlagen mitgebracht.",
        blunder_right_du_de="Hallo, ich habe meinen Ausweis und alle Unterlagen dabei.",
        listening_de="Bitte bringen Sie Ihren Ausweis morgen um zehn Uhr zu Schalter vier.",
        listening_du_de="Bitte bring deinen Ausweis morgen um zehn Uhr zu Schalter vier mit.",
        listening_q_en="Where and when should you bring your ID card?",
        listening_options=("Today at counter 1", "Tomorrow at 10:00, counter 4", "Friday online"),
        listening_correct_idx=1,
        reading_clause_ok_de="Unterlagen: Gültiger Ausweis und Meldeformular",
        reading_trap_de="Gebühr: 850 Euro Bearbeitungsgebühr für die einfache Anmeldung",
        reference_de="Guten Tag, ich bringe meinen Ausweis morgen pünktlich zum Termin mit.",
    ),
    _ScenarioSpec(
        scen_de="Bäckerei am Morgen",
        scen_en="Morning Bakery Order",
        key_word="das Brötchen",
        key_en="Bread Roll",
        noun_core="Brötchen",
        context_de="Ich hätte gern zwei frische Brötchen zum Mitnehmen.",
        context_en="I would like two fresh bread rolls to go.",
        voicemail_de="Morgens ist die Schlange lang, also bestelle kurz und freundlich.",
        voicemail_en="In the morning the line is long, so order briefly and politely.",
        blunder_wrong_de="Gib mir zwei Brot jetzt!",
        blunder_right_de="Guten Morgen, ich hätte gern zwei Brötchen, bitte.",
        blunder_right_du_de="Hallo, ich nehme gern zwei frische Brötchen, bitte.",
        listening_de="Ihre vorbestellten Brötchen liegen ab sieben Uhr dreißig bereit.",
        listening_du_de="Deine vorbestellten Brötchen liegen ab sieben Uhr dreißig bereit.",
        listening_q_en="From what time are your pre-ordered bread rolls ready?",
        listening_options=("From 06:00", "From 07:30", "From 11:00"),
        listening_correct_idx=1,
        reading_clause_ok_de="Bestellung: 2 Vollkornbrötchen frisch gebacken",
        reading_trap_de="Preis: 95 Euro pro einzelnes Brötchen",
        reference_de="Guten Morgen, ich hole meine frischen Brötchen heute pünktlich ab.",
    ),
    _ScenarioSpec(
        scen_de="Arzttermin vereinbaren",
        scen_en="Doctor Appointment Call",
        key_word="der Termin",
        key_en="Appointment",
        noun_core="Termin",
        context_de="Ich möchte bitte einen Termin für diese Woche vereinbaren.",
        context_en="I would like to schedule an appointment for this week, please.",
        voicemail_de="Nenne direkt deine Krankenkasse und ob der Termin dringend ist.",
        voicemail_en=(
            "Mention your health insurance right away and whether the appointment is urgent."
        ),
        blunder_wrong_de="Ich komme heute ohne Termin sofort dran!",
        blunder_right_de="Guten Tag, ich möchte gern einen Termin vereinbaren.",
        blunder_right_du_de="Hallo, ich würde gern einen Termin ausmachen.",
        listening_de=(
            "Ihr Termin findet morgen um zehn Uhr statt; bitte kommen Sie zehn Minuten früher."
        ),
        listening_du_de=(
            "Dein Termin ist morgen um zehn Uhr; bitte komm zehn Minuten früher vorbei."
        ),
        listening_q_en="When is your doctor appointment scheduled?",
        listening_options=("Today at 15:00", "Tomorrow at 10:00", "Next Friday"),
        listening_correct_idx=1,
        reading_clause_ok_de="Terminbestätigung: Sprechstunde morgen um 10:00 Uhr",
        reading_trap_de="Ausfallgebühr: 1200 Euro auch bei rechtzeitiger Absage",
        reference_de="Guten Tag, ich bestätige meinen Termin morgen und komme pünktlich.",
    ),
    _ScenarioSpec(
        scen_de="Bankkonto eröffnen",
        scen_en="Bank Account Opening",
        key_word="der Vertrag",
        key_en="Contract",
        noun_core="Vertrag",
        context_de="Ich lese den Vertrag sorgfältig vor meiner Unterschrift.",
        context_en="I read the contract carefully before my signature.",
        voicemail_de="Der Berater fragt nach deiner Meldebescheinigung für den Vertrag.",
        voicemail_en="The advisor asks for your registration certificate for the contract.",
        blunder_wrong_de="Unterschreib schnell, ich lese kein Vertrag!",
        blunder_right_de="Guten Tag, ich habe eine kurze Frage zum Vertrag.",
        blunder_right_du_de="Hallo, ich habe eine kurze Frage zum Vertrag.",
        listening_de="Den unterschriebenen Vertrag schicken wir Ihnen am Montag per Post zu.",
        listening_du_de="Den unterschriebenen Vertrag schicken wir dir am Montag per Post zu.",
        listening_q_en="When will the bank send your signed contract by mail?",
        listening_options=("On Saturday", "On Monday", "In two months"),
        listening_correct_idx=1,
        reading_clause_ok_de="Kontoführung: Standard-Girokonto laut Vertrag",
        reading_trap_de="Monatliche Kontogebühr: 500 Euro ohne Gegenleistung",
        reference_de="Guten Tag, ich habe den Vertrag geprüft und bin pünktlich vor Ort.",
    ),
    _ScenarioSpec(
        scen_de="Heizung reparieren",
        scen_en="Apartment Heating Fix",
        key_word="die Heizung",
        key_en="Heater",
        noun_core="Heizung",
        context_de="Die Heizung im Wohnzimmer wird seit gestern nicht mehr warm.",
        context_en="The heater in the living room has not warmed up since yesterday.",
        voicemail_de=(
            "Der Hausmeister will genau wissen, in welchem Zimmer die Heizung kalt bleibt."
        ),
        voicemail_en="The caretaker wants to know exactly which room has the cold heater.",
        blunder_wrong_de="Heizung kaputt, komm sofort!",
        blunder_right_de="Guten Tag, die Heizung funktioniert leider nicht richtig.",
        blunder_right_du_de="Hallo, die Heizung wird im Wohnzimmer leider nicht warm.",
        listening_de="Der Techniker prüft die Heizung morgen zwischen neun und elf Uhr.",
        listening_du_de="Der Techniker prüft die Heizung morgen zwischen neun und elf Uhr.",
        listening_q_en="When will the technician inspect the heater?",
        listening_options=("Tonight at 22:00", "Tomorrow between 09:00 and 11:00", "Next week"),
        listening_correct_idx=1,
        reading_clause_ok_de="Wartung: Überprüfung der Heizung im Wohnzimmer",
        reading_trap_de="Mieteranteil: 4500 Euro Vorauszahlung für die Standardreparatur",
        reference_de=(
            "Guten Tag, ich bin morgen pünktlich zu Hause, damit die Heizung geprüft wird."
        ),
    ),
    _ScenarioSpec(
        scen_de="Paket bei der Post",
        scen_en="Post Office Pickup",
        key_word="das Paket",
        key_en="Parcel",
        noun_core="Paket",
        context_de="Ich möchte mein Paket mit dieser Abholkarte abholen.",
        context_en="I would like to pick up my parcel with this collection slip.",
        voicemail_de="In der Filiale brauchst du immer deinen Ausweis für das Paket.",
        voicemail_en="At the branch you always need your ID for the parcel.",
        blunder_wrong_de="Wo ist Paket, gib her!",
        blunder_right_de="Guten Tag, ich möchte bitte mein Paket abholen.",
        blunder_right_du_de="Hallo, ich möchte gern mein Paket abholen.",
        listening_de="Ihr Paket liegt bis Donnerstag um achtzehn Uhr in der Filiale bereit.",
        listening_du_de="Dein Paket liegt bis Donnerstag um achtzehn Uhr in der Filiale bereit.",
        listening_q_en="Until when is your parcel held at the post branch?",
        listening_options=("Until Tuesday 12:00", "Until Thursday 18:00", "Until Sunday"),
        listening_correct_idx=1,
        reading_clause_ok_de="Sendung: Paket zur Abholung gegen Ausweis",
        reading_trap_de="Lagergebühr: 300 Euro pro Stunde ab dem ersten Tag",
        reference_de="Guten Tag, ich hole mein Paket heute pünktlich in der Filiale ab.",
    ),
    _ScenarioSpec(
        scen_de="Vorstellungsgespräch",
        scen_en="Job Interview Pitch",
        key_word="die Erfahrung",
        key_en="Experience",
        noun_core="Erfahrung",
        context_de="Ich bringe praktische Erfahrung in KI-Systemen mit.",
        context_en="I bring practical experience in AI systems.",
        voicemail_de="Erkläre deine Erfahrung konkret anhand eines echten Projekts.",
        voicemail_en="Explain your experience concretely using a real project.",
        blunder_wrong_de="Ich kann alles, frag einfach nicht!",
        blunder_right_de="Guten Tag, ich erzähle Ihnen gern von meiner Erfahrung.",
        blunder_right_du_de="Hallo, ich erzähle dir gern kurz von meiner Erfahrung.",
        listening_de="Wir melden uns am Dienstag mit Feedback zu Ihrem Gespräch.",
        listening_du_de="Wir melden uns am Dienstag mit Feedback zu deinem Gespräch.",
        listening_q_en="When will the team follow up with feedback?",
        listening_options=("Next quarter", "On Tuesday", "Never"),
        listening_correct_idx=1,
        reading_clause_ok_de="Rückmeldung: Entscheidung nach dem Fachgespräch",
        reading_trap_de="Probezeit: 24 Monate unbezahlte Vollzeitarbeit",
        reference_de="Guten Tag, ich teile meine Erfahrung gern und bin pünktlich zum Gespräch da.",
    ),
    _ScenarioSpec(
        scen_de="Nachbarschaftsgespräch",
        scen_en="Neighbor Quiet-Hours Chat",
        key_word="die Ruhezeit",
        key_en="Quiet Hours",
        noun_core="Ruhezeit",
        context_de="Ich halte die Ruhezeit ab zweiundzwanzig Uhr immer ein.",
        context_en="I always respect quiet hours starting at 10 PM.",
        voicemail_de="In deutschen Mietshäusern ist die Ruhezeit ab 22 Uhr extrem wichtig.",
        voicemail_en=(
            "In German apartment buildings, quiet hours from 10 PM are extremely important."
        ),
        blunder_wrong_de="Ruhezeit interessiert mich nicht!",
        blunder_right_de="Guten Tag, ich achte selbstverständlich auf die Ruhezeit.",
        blunder_right_du_de="Hallo, ich achte natürlich immer auf die Ruhezeit.",
        listening_de="Im Haus gilt die Ruhezeit werktags ab zweiundzwanzig Uhr.",
        listening_du_de="Im Haus gilt die Ruhezeit werktags ab zweiundzwanzig Uhr.",
        listening_q_en="When do quiet hours start on weekdays in the building?",
        listening_options=("At 19:00", "At 22:00", "At midnight"),
        listening_correct_idx=1,
        reading_clause_ok_de="Hausordnung: Nachtruhe ab 22:00 Uhr im gesamten Haus",
        reading_trap_de="Hausordnung: Komplettes Sprechverbot tagsüber ab 14:00 Uhr",
        reference_de=(
            "Guten Tag, ich halte die Ruhezeit pünktlich ein und beachte die Hausordnung."
        ),
    ),
)


@dataclass(frozen=True)
class _TrickFamily:
    rule_id: str
    trigger_phrase: str
    snapped_phrase: str
    analogy_en: str
    explanation_en: str
    good_de: str
    bad_de: str


_RULE_TRICK_FAMILIES: tuple[_TrickFamily, ...] = (
    _TrickFamily(
        rule_id="PREP_DAT_FIXED",
        trigger_phrase="mit + der Bus",
        snapped_phrase="mit dem Bus",
        analogy_en="'mit' snaps blue 'der' into 'dem' like matching puzzle magnets",
        explanation_en="Swap 'der' to 'dem' right after 'mit', 'zu', or 'bei'",
        good_de="Ich fahre jeden Morgen mit dem Bus zur Arbeit.",
        bad_de="Ich fahre jeden Morgen mit der Bus zur Arbeit.",
    ),
    _TrickFamily(
        rule_id="PREP_ACC_FIXED",
        trigger_phrase="für + der Freund",
        snapped_phrase="für den Freund",
        analogy_en="'für' nudges blue 'der' into 'den' when aiming at someone",
        explanation_en="After 'für' or 'ohne', change 'der' to 'den'",
        good_de="Ich bringe das Paket für den Freund mit.",
        bad_de="Ich bringe das Paket für der Freund mit.",
    ),
    _TrickFamily(
        rule_id="ART_ACC_MASC",
        trigger_phrase="ich brauche + der Ausweis",
        snapped_phrase="ich brauche den Ausweis",
        analogy_en="Action verbs like 'haben' and 'brauchen' pull 'der' into 'den'",
        explanation_en="When you hold or need a blue 'der' noun, say 'den'",
        good_de="Ich brauche den Ausweis für den Termin.",
        bad_de="Ich brauche der Ausweis für den Termin.",
    ),
    _TrickFamily(
        rule_id="PREP_CONTRACTION",
        trigger_phrase="zu + der Arbeit",
        snapped_phrase="zur Arbeit",
        analogy_en="Germans fuse 'zu der' into one quick beat: 'zur'",
        explanation_en="Blend 'zu der' -> 'zur' and 'in dem' -> 'im' so you sound natural",
        good_de="Ich gehe heute pünktlich zur Arbeit.",
        bad_de="Ich gehe heute pünktlich zu der Arbeit.",
    ),
    _TrickFamily(
        rule_id="PREP_TWOWAY_LOC",
        trigger_phrase="in + das Büro (staying)",
        snapped_phrase="im Büro",
        analogy_en="Staying still in one spot freezes 'in + dem' into 'im'",
        explanation_en="When nobody is moving to a new place, lock in 'im' or 'auf dem'",
        good_de="Der Vertrag liegt bereits sicher im Büro.",
        bad_de="Der Vertrag liegt bereits sicher in das Büro.",
    ),
    _TrickFamily(
        rule_id="PREP_TWOWAY_DIR",
        trigger_phrase="in + der Park (moving)",
        snapped_phrase="in den Park",
        analogy_en="Stepping into a blue 'der' place pushes 'der' forward into 'den'",
        explanation_en="Movement toward a blue 'der' place uses 'in den'",
        good_de="Nach dem Termin gehen wir kurz in den Park.",
        bad_de="Nach dem Termin gehen wir kurz in der Park.",
    ),
    _TrickFamily(
        rule_id="ART_GENDER",
        trigger_phrase="die + -ung / -tion",
        snapped_phrase="die Wohnung / die Kaution",
        analogy_en="Words ending in -ung, -keit, or -tion are always pink 'die'",
        explanation_en="Spot endings like -ung and -tion to lock in 'die' instantly",
        good_de="Die Wohnung ist ruhig und die Kaution ist fair.",
        bad_de="Der Wohnung ist ruhig und der Kaution ist fair.",
    ),
    _TrickFamily(
        rule_id="OTHER",
        trigger_phrase="weil + verb at end",
        snapped_phrase="weil ich pünktlich bin",
        analogy_en="'weil' kicks the action word all the way to the very end",
        explanation_en="After 'weil', park the verb at the back of the sentence",
        good_de="Sie vertraut mir, weil ich immer pünktlich bin.",
        bad_de="Sie vertraut mir, weil ich bin immer pünktlich.",
    ),
)

_BAND_PROSE_PREFIX: dict[CefrBand, str] = {
    "A1": "",
    "A2": "Kurz zur Info: ",
    "B1": "Wichtig außerdem: ",
    "B2": "Um Missverständnisse zu vermeiden, gilt Folgendes: ",
    "C1": "Hinsichtlich unserer Vereinbarung möchte ich präzisieren: ",
    "C2": "Im Sinne einer verbindlichen und differenzierten Absprache halte ich fest: ",
}

_BAND_ARCS: dict[CefrBand, str] = {
    "A1": "Arrival & Daily Survival",
    "A2": "Settling In & Neighborhood Life",
    "B1": "Work, Bureaucracy & Real Pushback",
    "B2": "Career Negotiations & Nuanced Debate",
    "C1": "Leadership, Idioms & Complex Persuasion",
    "C2": "Native-Grade Rhetoric & Cultural Mastery",
}


def compute_mission_hash(mission: MissionBlueprint) -> str:
    """Compute canonical SHA-256 hash over immutable mission content fields."""
    raw = asdict(mission)
    raw.pop("lifecycle_state", None)
    raw.pop("content_hash", None)
    raw.pop("first_viewed_at", None)
    canonical = json.dumps(raw, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


def has_forbidden_jargon(text: str) -> bool:
    """Return True if learner-facing text contains banned textbook grammar jargon."""
    return find_jargon(text) is not None


def find_jargon(text: str) -> str | None:
    """Return the first banned textbook grammar term in the text, or None."""
    match = _JARGON_RE.search(text)
    return match.group(0) if match else None


def _mission_learner_texts(mission: MissionBlueprint) -> list[str]:
    """Collect every learner-facing text field from Stages A, B, and C."""
    pg = mission.playground
    seal = mission.seal_the_deal
    texts: list[str] = [
        mission.title,
        mission.arc_name,
        pg.mentor_intro_en,
        pg.rejected_applicant_voicemail_en,
        *mission.objectives_en,
        *pg.warmup_prompts,
        seal.listening_question_en,
        *seal.listening_options,
        seal.writing_prompt_en,
        mission.story_en,
        *(i.title for i in (*pg.psychology, *pg.culture)),
        *(i.text_en for i in (*pg.psychology, *pg.culture)),
    ]
    for card in pg.word_cards:
        texts.extend([card.english_meaning, card.phonetic_guide, card.context_sentence_en])
    for trick in pg.puzzle_tricks:
        texts.extend([trick.learner_analogy_en, trick.trick_title, trick.trick_explanation_en])
    for blunder in pg.blunder_previews:
        texts.append(blunder.explanation_en)
    for bp in pg.sentence_blueprints:
        texts.extend([bp.label_en, bp.example_en])
    for lego in pg.lego_exercises:
        texts.append(lego.english_prompt)
    if pg.doorstep_distraction is not None:
        texts.extend(
            [pg.doorstep_distraction.interruption_en, pg.doorstep_distraction.composure_tip_en]
        )
    return texts


def _mission_german_texts(mission: MissionBlueprint) -> list[str]:
    """Collect every learner-facing German sentence to validate against the lexicon."""
    pg = mission.playground
    seal = mission.seal_the_deal
    texts: list[str] = [
        pg.rejected_applicant_voicemail_de,
        seal.listening_voice_note_de,
        *seal.reading_clauses_de,
        *(card.context_sentence_de for card in pg.word_cards),
        *(trick.good_example_de for trick in pg.puzzle_tricks),
        *(b.right_de for b in pg.blunder_previews),
        *(b.npc_reaction_de for b in pg.blunder_previews),
        *(lego.target_sentence_de for lego in pg.lego_exercises),
        *pg.shadowing_sentences_de,
        *pg.sparring_prompts_de,
    ]
    if pg.doorstep_distraction is not None:
        texts.append(pg.doorstep_distraction.interruption_de)
    return [t for t in texts if t.strip()]


def mission_to_record(mission: MissionBlueprint) -> Record:
    """Serialize a `MissionBlueprint` into a ChromaDB `story` Record."""
    payload = json.dumps(asdict(mission), ensure_ascii=False, separators=(",", ":"))
    return Record(
        id=f"mission:{mission.mission_id}",
        document=f"{mission.mission_id} {mission.cefr} {mission.title} {mission.npc_name}",
        metadata={
            "mission_id": mission.mission_id,
            "cefr": mission.cefr,
            "band_index": mission.band_index,
            "global_order": mission.global_order,
            "track": mission.track,
            "is_boss_exam": mission.is_boss_exam,
            "title": mission.title,
            "lifecycle_state": mission.lifecycle_state,
            "content_hash": mission.content_hash,
            "first_viewed_at": mission.first_viewed_at or "",
            "payload": payload,
        },
    )


def _strings(raw: object) -> tuple[str, ...]:
    return tuple(str(x) for x in raw) if isinstance(raw, (list, tuple)) else ()


def _deserialize_goal(raw: dict[str, Any]) -> MissionGoal:
    groups = tuple(_strings(group) for group in raw.get("must_include", ()))
    return MissionGoal(**{**raw, "must_include": groups})


def _deserialize_playground(data: dict[str, Any]) -> TrainingPlaygroundPacket:
    distraction_raw = data.get("doorstep_distraction")
    distraction = (
        DoorstepDistractionEvent(**distraction_raw) if isinstance(distraction_raw, dict) else None
    )
    return TrainingPlaygroundPacket(
        mission_id=str(data["mission_id"]),
        mentor_intro_en=str(data["mentor_intro_en"]),
        word_cards=tuple(WordTrainingCard(**item) for item in data["word_cards"]),
        puzzle_tricks=tuple(PuzzleTrickCard(**item) for item in data["puzzle_tricks"]),
        warmup_prompts=tuple(str(x) for x in data["warmup_prompts"]),
        memory_palace_hotspots=tuple(str(x) for x in data.get("memory_palace_hotspots", ())),
        rejected_applicant_voicemail_de=str(data.get("rejected_applicant_voicemail_de", "")),
        rejected_applicant_voicemail_en=str(data.get("rejected_applicant_voicemail_en", "")),
        blunder_previews=tuple(BlunderPreview(**item) for item in data.get("blunder_previews", ())),
        sentence_blueprints=tuple(
            SentenceBlueprint(
                label_en=str(item["label_en"]),
                template_de=str(item["template_de"]),
                slot_options=tuple(str(s) for s in item["slot_options"]),
                example_en=str(item["example_en"]),
                template_en=str(item.get("template_en", "")),
                slot_options_en=_strings(item.get("slot_options_en")),
            )
            for item in data.get("sentence_blueprints", ())
        ),
        lego_exercises=tuple(
            LegoSentenceExercise(
                english_prompt=str(item["english_prompt"]),
                ordered_chunks=tuple(str(c) for c in item["ordered_chunks"]),
                target_sentence_de=str(item["target_sentence_de"]),
                ordered_chunks_en=_strings(item.get("ordered_chunks_en")),
            )
            for item in data.get("lego_exercises", ())
        ),
        shadowing_sentences_de=tuple(str(x) for x in data.get("shadowing_sentences_de", ())),
        sparring_prompts_de=tuple(str(x) for x in data.get("sparring_prompts_de", ())),
        rapid_fire_seconds=int(data.get("rapid_fire_seconds", 10)),
        doorstep_distraction=distraction,
        micro_expression_cues_enabled=bool(data.get("micro_expression_cues_enabled", True)),
        max_pocket_notes=int(data.get("max_pocket_notes", 3)),
        psychology=tuple(InsightCard(**i) for i in data.get("psychology", ())),
        culture=tuple(InsightCard(**i) for i in data.get("culture", ())),
        shadowing_sentences_en=_strings(data.get("shadowing_sentences_en")),
        sparring_prompts_en=_strings(data.get("sparring_prompts_en")),
    )


_STORY_TEXT_KEYS = (
    "title_de",
    "story_en",
    "city",
    "place_en",
    "scene_key",
    "npc_gender",
    "opener_de",
    "opener_en",
    "picture_prompt_en",
)


def mission_from_record(rec: Record) -> MissionBlueprint:
    """Deserialize a `MissionBlueprint` from a ChromaDB `story` Record."""
    raw = json.loads(str(rec.metadata["payload"]))
    seal_raw = raw["seal_the_deal"]
    seal = SealTheDealSpec(
        listening_voice_note_de=str(seal_raw["listening_voice_note_de"]),
        listening_question_en=str(seal_raw["listening_question_en"]),
        listening_options=tuple(str(o) for o in seal_raw["listening_options"]),
        listening_correct_index=int(seal_raw["listening_correct_index"]),
        reading_doc_title=str(seal_raw["reading_doc_title"]),
        reading_clauses_de=tuple(str(c) for c in seal_raw["reading_clauses_de"]),
        reading_trap_clause_index=int(seal_raw["reading_trap_clause_index"]),
        writing_prompt_en=str(seal_raw["writing_prompt_en"]),
        required_target_words=tuple(str(w) for w in seal_raw["required_target_words"]),
        required_internal_rule_ids=tuple(str(r) for r in seal_raw["required_internal_rule_ids"]),
        listening_voice_note_en=str(seal_raw.get("listening_voice_note_en", "")),
        reading_doc_title_en=str(seal_raw.get("reading_doc_title_en", "")),
        reading_clauses_en=_strings(seal_raw.get("reading_clauses_en")),
        reference_de=str(seal_raw.get("reference_de", "")),
        reference_en=str(seal_raw.get("reference_en", "")),
    )
    return MissionBlueprint(
        mission_id=str(raw["mission_id"]),
        cefr=cast(CefrBand, raw["cefr"]),
        band_index=int(raw["band_index"]),
        global_order=int(raw["global_order"]),
        track=cast(MissionTrack, raw["track"]),
        is_boss_exam=bool(raw["is_boss_exam"]),
        arc_name=str(raw["arc_name"]),
        title=str(raw["title"]),
        npc_name=str(raw["npc_name"]),
        npc_persona=str(raw["npc_persona"]),
        initial_hidden_tone=cast(ToneRegister, raw["initial_hidden_tone"]),
        objectives_en=tuple(str(o) for o in raw["objectives_en"]),
        cultural_codex_keys=tuple(str(k) for k in raw["cultural_codex_keys"]),
        playground=_deserialize_playground(raw["playground"]),
        seal_the_deal=seal,
        lifecycle_state=cast(MissionLifecycleState, raw.get("lifecycle_state", "draft")),
        content_hash=str(raw.get("content_hash", "")),
        first_viewed_at=raw.get("first_viewed_at") or None,
        goals=tuple(_deserialize_goal(g) for g in raw.get("goals", ())),
        viewers_de=_strings(raw.get("viewers_de")),
        viewers_en=_strings(raw.get("viewers_en")),
        **{key: str(raw.get(key, "")) for key in _STORY_TEXT_KEYS},
    )


def _article_color(german_phrase: str) -> Literal["der", "die", "das", "adj"]:
    lower = german_phrase.lower().strip()
    if lower.startswith("der "):
        return "der"
    if lower.startswith("die "):
        return "die"
    if lower.startswith("das "):
        return "das"
    return "adj"


_PHONETIC_GUIDES: dict[str, str] = {
    "Kaution": "kow-tsee-OHN",
    "Fahrkarte": "FAHR-kar-teh",
    "Ausweis": "OWS-vise",
    "Brötchen": "BROET-khen",
    "Termin": "tehr-MEEN",
    "Vertrag": "fehr-TRAHK",
    "Heizung": "HY-tsoong",
    "Paket": "pah-KEHT",
    "Erfahrung": "ehr-FAH-roong",
    "Ruhezeit": "ROO-eh-tsite",
}


def build_mission_blueprint(band: CefrBand, band_index: int) -> MissionBlueprint:
    """Deterministically generate one unique, grammatically accurate, zero-jargon mission."""
    if not (1 <= band_index <= MISSIONS_PER_BAND):
        msg = f"band_index must be in 1..{MISSIONS_PER_BAND}, got {band_index}"
        raise ValueError(msg)
    band_pos = CEFR_BANDS.index(band)
    global_order = band_pos * MISSIONS_PER_BAND + band_index
    mission_id = f"{band}-{band_index:03d}"
    track: MissionTrack = "core_sequential" if band_index <= CORE_MISSIONS_PER_BAND else "revision"
    is_boss_exam = band_index % BOSS_EXAM_INTERVAL == 0

    city = _CITIES[(global_order - 1) % len(_CITIES)]
    npc_idx = (band_index - 1 + band_pos * 3) % len(_NPCS)
    npc_name, npc_persona, initial_tone = _NPCS[npc_idx]
    spec = _SCENARIOS[(global_order - 1) % len(_SCENARIOS)]

    track_tag = "Boss Exam" if is_boss_exam else ("Core" if track == "core_sequential" else "Rev")
    title = f"{band} #{band_index:02d} [{track_tag}]: {spec.scen_en} in {city}"
    first_name = npc_name.split()[0]
    is_informal = initial_tone == "sweet_du"
    greeting = f"Hallo {first_name}" if is_informal else f"Guten Tag {npc_name}"
    prose_prefix = _BAND_PROSE_PREFIX[band]

    word_cards = (
        WordTrainingCard(
            word_id=f"word:{mission_id.lower()}:1",
            english_meaning=spec.key_en,
            german_word=spec.key_word,
            phonetic_guide=_PHONETIC_GUIDES.get(spec.noun_core, spec.noun_core),
            gender_color=_article_color(spec.key_word),
            context_sentence_de=spec.context_de,
            context_sentence_en=spec.context_en,
            visual_scene_prompt=f"{city} {spec.scen_en} scene highlighting {spec.key_en}",
        ),
        WordTrainingCard(
            word_id=f"word:{mission_id.lower()}:2",
            english_meaning="On time / punctual",
            german_word="pünktlich",
            phonetic_guide="PUENKT-likh",
            gender_color="adj",
            context_sentence_de=f"Ich komme in {city} immer pünktlich zum Gespräch.",
            context_sentence_en=f"In {city} I always arrive on time to the meeting.",
            visual_scene_prompt=f"Clock showing punctual arrival in {city}",
        ),
    )

    tricks: list[PuzzleTrickCard] = []
    for slot in range(TRICKS_PER_MISSION):
        trick_seq = (global_order - 1) * TRICKS_PER_MISSION + slot + 1
        fam = _RULE_TRICK_FAMILIES[(trick_seq - 1) % len(_RULE_TRICK_FAMILIES)]
        tricks.append(
            PuzzleTrickCard(
                trick_id=f"trick:{trick_seq:04d}",
                cefr=band,
                internal_rule_id=fam.rule_id,
                trigger_phrase=fam.trigger_phrase,
                snapped_phrase=fam.snapped_phrase,
                learner_analogy_en=f"[{band} {city}] {fam.analogy_en}.",
                trick_title=f"{spec.scen_en} Pattern #{slot + 1} ({mission_id})",
                trick_explanation_en=(
                    f"{fam.explanation_en} during {spec.scen_en.lower()} in {city}."
                ),
                good_example_de=fam.good_de,
                bad_example_de=fam.bad_de,
            )
        )

    sparring_q = (
        f"Warum bist du heute in {city}?" if is_informal else f"Warum sind Sie heute in {city}?"
    )
    blunder_react = (
        "Hey, bleib bitte freundlich!" if is_informal else "Moment mal, bitte bleiben Sie höflich!"
    )
    distraction_de = (
        "Entschuldigung, hast du kurz Zeit?"
        if is_informal
        else "Entschuldigung, haben Sie kurz Zeit?"
    )

    playground = TrainingPlaygroundPacket(
        mission_id=mission_id,
        mentor_intro_en=f"Lukas: Before meeting {npc_name} in {city}, lock in these essentials.",
        word_cards=word_cards,
        puzzle_tricks=tuple(tricks),
        warmup_prompts=(
            f"Say you arrive on time in {city} using 'pünktlich'.",
            f"Use '{spec.key_word}' naturally with {npc_name}.",
        ),
        memory_palace_hotspots=(spec.noun_core.lower(), city.lower(), "puenktlich"),
        rejected_applicant_voicemail_de=spec.voicemail_de,
        rejected_applicant_voicemail_en=spec.voicemail_en,
        blunder_previews=(
            BlunderPreview(
                wrong_de=spec.blunder_wrong_de,
                right_de=spec.blunder_right_du_de if is_informal else spec.blunder_right_de,
                npc_reaction_de=blunder_react,
                explanation_en=f"Match {npc_name}'s tone before bringing up {spec.key_en.lower()}.",
            ),
        ),
        sentence_blueprints=(
            SentenceBlueprint(
                label_en=f"{spec.scen_en} Opener",
                template_de=f"{greeting}, ich bin heute in {city} und bin sehr {{slot}}.",
                slot_options=("pünktlich", "zuverlässig"),
                example_en=f"Polite opener in {city} highlighting reliability.",
            ),
        ),
        lego_exercises=(
            LegoSentenceExercise(
                english_prompt=f"I go by bus in {city} and arrive on time.",
                ordered_chunks=("Ich fahre", "mit dem Bus", f"in {city}", "und bin pünktlich."),
                target_sentence_de=f"Ich fahre mit dem Bus in {city} und bin pünktlich.",
            ),
        ),
        shadowing_sentences_de=(f"{greeting}, ich komme pünktlich zum Termin.",),
        sparring_prompts_de=(sparring_q,),
        doorstep_distraction=DoorstepDistractionEvent(
            trigger_label=f"{city} Phone Buzz",
            interruption_de=distraction_de,
            interruption_en="Excuse me, do you have a quick moment?",
            composure_tip_en="Stay calm and keep your German sentence order steady.",
        ),
    )

    # Rotate trap clause position deterministically across missions (0, 1, or 2)
    clauses = [
        f"Ort: {city} Zentrum ({spec.scen_de})",
        spec.reading_clause_ok_de,
        spec.reading_trap_de,
    ]
    trap_pos = (global_order - 1) % len(clauses)
    clauses[2], clauses[trap_pos] = clauses[trap_pos], clauses[2]

    voice_intro = (
        f"Hallo, hier ist {first_name} aus {city}. "
        if is_informal
        else f"Guten Tag, hier ist {npc_name} aus {city}. "
    )
    listening_body = spec.listening_du_de if is_informal else spec.listening_de
    seal = SealTheDealSpec(
        listening_voice_note_de=f"{voice_intro}{prose_prefix}{listening_body}",
        listening_question_en=spec.listening_q_en,
        listening_options=spec.listening_options,
        listening_correct_index=spec.listening_correct_idx,
        reading_doc_title=f"{spec.scen_de} — {city} Bestätigung",
        reading_clauses_de=tuple(clauses),
        reading_trap_clause_index=trap_pos,
        writing_prompt_en=(
            f"Write 2–3 natural German sentences to {npc_name} "
            f"confirming {spec.key_en.lower()} in {city}."
        ),
        required_target_words=(spec.noun_core, "pünktlich"),
        required_internal_rule_ids=(tricks[0].internal_rule_id,),
    )

    draft = MissionBlueprint(
        mission_id=mission_id,
        cefr=band,
        band_index=band_index,
        global_order=global_order,
        track=track,
        is_boss_exam=is_boss_exam,
        arc_name=f"{band}: {_BAND_ARCS[band]}",
        title=title,
        npc_name=npc_name,
        npc_persona=npc_persona,
        initial_hidden_tone=initial_tone,
        objectives_en=(
            f"Greet {npc_name} in matching German register in {city}",
            f"Explain your situation around {spec.key_en.lower()} using a puzzle pattern",
            f"Confirm next steps cleanly for {spec.scen_en}",
        ),
        cultural_codex_keys=(spec.noun_core.lower(), city.lower(), initial_tone),
        playground=playground,
        seal_the_deal=seal,
    )
    return replace(draft, content_hash=compute_mission_hash(draft))


def build_campaign_mission(
    band: CefrBand,
    band_index: int,
    stories: dict[str, dict[str, Any]],
) -> MissionBlueprint:
    """Build a mission from its written story, or from the older template when none exists yet."""
    mission_id = f"{band}-{band_index:03d}"
    core_id = f"{band}-{band_index - CORE_MISSIONS_PER_BAND:03d}"
    is_core = band_index <= CORE_MISSIONS_PER_BAND
    own = mission_id if mission_id in stories else core_id if not is_core else ""
    if own not in stories:
        return build_mission_blueprint(band, band_index)
    source_index = int(own.split("-")[1])
    draft = blueprint_from_story(
        stories[own],
        mission_id=own,
        cefr=band,
        band_index=source_index,
        global_order=CEFR_BANDS.index(band) * MISSIONS_PER_BAND + source_index,
        track="core_sequential" if source_index <= CORE_MISSIONS_PER_BAND else "revision",
    )
    if own != mission_id:
        draft = as_revision(draft, mission_id, band_index)
    return replace(draft, content_hash=compute_mission_hash(draft))


def main_story_lengths() -> dict[str, int]:
    """The last written main mission of each level, 0 for none. The map ends there."""
    lengths: dict[str, int] = dict.fromkeys(CEFR_BANDS, 0)
    for mission_id in load_stories():
        band, number = mission_id.split("-")
        if int(number) <= CORE_MISSIONS_PER_BAND:
            lengths[band] = max(lengths[band], int(number))
    return lengths


def archive_record(mission: MissionBlueprint) -> Record:
    """History copy of an opened mission whose story is being replaced. Nothing is lost."""
    rec = mission_to_record(mission)
    return Record(
        id=f"archive:{mission.mission_id}:{mission.content_hash}",
        document=rec.document,
        metadata={
            "archived_mission_id": mission.mission_id,
            "content_hash": mission.content_hash,
            "payload": rec.metadata["payload"],
        },
    )


class MissionPublicationGate:
    """5-check pre-publication eval gate enforcing immutability after first learner view."""

    def __init__(self, lexicon: Lexicon | None = None) -> None:
        self._lexicon = lexicon

    def generate_draft(self, mission_id: str, cefr: CefrBand) -> MissionBlueprint:
        parts = mission_id.split("-")
        band_index = int(parts[1]) if len(parts) == MISSION_ID_PARTS and parts[1].isdigit() else 1
        return build_mission_blueprint(cefr, band_index)

    def _check_lexicon_valid(self, draft: MissionBlueprint) -> tuple[bool, list[str]]:
        if self._lexicon is None:
            return True, []
        unknown: list[str] = []
        for sentence in _mission_german_texts(draft):
            res = self._lexicon.validate_surface(sentence)
            if not res.ok:
                unknown.extend(res.unknown_tokens)
        if unknown:
            sample = ", ".join(dict.fromkeys(unknown[:5]))
            return False, [f"Unvalidated German tokens: {sample}"]
        return True, []

    def _check_uniqueness(self, store: Store, draft: MissionBlueprint) -> tuple[bool, list[str]]:
        existing = store.list_records("story")
        for rec in existing:
            rec_mid = str(rec.metadata.get("mission_id", ""))
            if rec_mid == draft.mission_id:
                continue
            if str(rec.metadata.get("title", "")).casefold() == draft.title.casefold():
                return False, [
                    f"Duplicate mission title '{draft.title}' already exists in {rec_mid}"
                ]
        return True, []

    def _check_stage_consistency(self, draft: MissionBlueprint) -> tuple[bool, list[str]]:
        errors: list[str] = []
        pg = draft.playground
        seal = draft.seal_the_deal
        if pg.mission_id != draft.mission_id:
            errors.append("Playground mission_id does not match MissionBlueprint mission_id")
        if not pg.word_cards or not pg.puzzle_tricks:
            errors.append("Playground requires at least one word card and one puzzle trick")
        if not (0 <= seal.listening_correct_index < len(seal.listening_options)):
            errors.append("listening_correct_index out of bounds")
        if not (0 <= seal.reading_trap_clause_index < len(seal.reading_clauses_de)):
            errors.append("reading_trap_clause_index out of bounds")
        return not errors, errors

    def evaluate_before_publish(self, store: Store, draft: MissionBlueprint) -> MissionEvalReport:
        """Run all 5 pre-publication checks before any learner can view a mission."""
        reasons: list[str] = []
        lex_ok, lex_errs = self._check_lexicon_valid(draft)
        reasons.extend(lex_errs)

        jargon_hits = [t for t in _mission_learner_texts(draft) if has_forbidden_jargon(t)]
        zero_jargon_ok = not jargon_hits
        if not zero_jargon_ok:
            reasons.append("Forbidden textbook grammar jargon found in learner-facing text")

        unique_ok, unique_errs = self._check_uniqueness(store, draft)
        reasons.extend(unique_errs)

        stage_ok, stage_errs = self._check_stage_consistency(draft)
        reasons.extend(stage_errs)

        schema_ok = bool(
            draft.mission_id and draft.title and draft.npc_name and draft.objectives_en
        )
        if not schema_ok:
            reasons.append("Incomplete mission schema metadata")

        passed = lex_ok and zero_jargon_ok and unique_ok and stage_ok and schema_ok
        content_hash = compute_mission_hash(draft)
        return MissionEvalReport(
            mission_id=draft.mission_id,
            lexicon_valid=lex_ok,
            zero_jargon_valid=zero_jargon_ok,
            uniqueness_valid=unique_ok,
            stage_consistency_valid=stage_ok,
            schema_complete=schema_ok,
            passed=passed,
            content_hash=content_hash,
            failure_reasons=tuple(reasons),
        )

    def publish_verified(
        self,
        store: Store,
        draft: MissionBlueprint,
        report: MissionEvalReport,
    ) -> MissionBlueprint:
        """Persist an eval-passed mission, verifying hash match and immutability."""
        if not report.passed:
            reasons = "; ".join(report.failure_reasons)
            msg = f"Cannot publish unverified mission '{draft.mission_id}': {reasons}"
            raise ValueError(msg)
        if report.mission_id != draft.mission_id:
            msg = f"Eval report mission_id '{report.mission_id}' != draft '{draft.mission_id}'"
            raise ValueError(msg)
        draft_hash = compute_mission_hash(draft)
        if report.content_hash != draft_hash:
            msg = f"Draft '{draft.mission_id}' mutated after eval (hash mismatch)"
            raise ValueError(msg)
        existing = store.get("story", [f"mission:{draft.mission_id}"])
        if existing and existing[0].metadata.get("first_viewed_at"):
            msg = f"Mission '{draft.mission_id}' is published_immutable after first view"
            raise ImmutableMissionError(msg)
        published = replace(
            draft,
            lifecycle_state="eval_passed",
            content_hash=draft_hash,
            first_viewed_at=None,
        )
        store.put("story", [mission_to_record(published)])
        return published

    def mark_viewed_and_freeze(
        self,
        store: Store,
        mission_id: str,
        *,
        viewed_at: str | None = None,
    ) -> MissionBlueprint:
        """Stamp `first_viewed_at` on first open and freeze eval-passed mission permanently."""
        recs = store.get("story", [f"mission:{mission_id}"])
        if not recs:
            msg = f"Mission not found in store: '{mission_id}'"
            raise KeyError(msg)
        mission = mission_from_record(recs[0])
        if mission.first_viewed_at is not None:
            return mission
        if mission.lifecycle_state != "eval_passed":
            msg = (
                f"Cannot freeze mission '{mission_id}' in state '{mission.lifecycle_state}'; "
                "must pass pre-publication eval first."
            )
            raise ValueError(msg)
        ts = viewed_at or datetime.now(UTC).isoformat()
        frozen = replace(
            mission,
            lifecycle_state="published_immutable",
            first_viewed_at=ts,
        )
        store.put("story", [mission_to_record(frozen)])
        return frozen


def _trick_to_record(mission: MissionBlueprint, trick: PuzzleTrickCard) -> Record:
    return Record(
        id=trick.trick_id,
        document=f"{trick.trick_title} — {trick.trigger_phrase} -> {trick.snapped_phrase}",
        metadata={
            "trick_id": trick.trick_id,
            "mission_id": mission.mission_id,
            "cefr": trick.cefr,
            "internal_rule_id": trick.internal_rule_id,
            "trigger_phrase": trick.trigger_phrase,
            "snapped_phrase": trick.snapped_phrase,
            "learner_analogy_en": trick.learner_analogy_en,
            "trick_title": trick.trick_title,
            "trick_explanation_en": trick.trick_explanation_en,
            "good_example_de": trick.good_example_de,
            "bad_example_de": trick.bad_example_de,
        },
    )


def _boss_exam_record(mission: MissionBlueprint) -> Record:
    seal = mission.seal_the_deal
    spec = _SCENARIOS[(mission.global_order - 1) % len(_SCENARIOS)]
    payload = {
        "listening_voice_note_en": seal.listening_voice_note_en,
        "reading_doc_title_en": seal.reading_doc_title_en,
        "reading_clauses_en": list(seal.reading_clauses_en),
        "exam_id": f"boss:{mission.mission_id}",
        "mission_id": mission.mission_id,
        "cefr": mission.cefr,
        "band_index": mission.band_index,
        "title": f"Boss exam: {mission.title}",
        "listening_voice_note_de": seal.listening_voice_note_de,
        "listening_question_en": seal.listening_question_en,
        "listening_options": list(seal.listening_options),
        "listening_correct_index": seal.listening_correct_index,
        "reading_doc_title": seal.reading_doc_title,
        "reading_clauses_de": list(seal.reading_clauses_de),
        "reading_trap_clause_index": seal.reading_trap_clause_index,
        "writing_prompt_en": seal.writing_prompt_en,
        "required_target_words": list(seal.required_target_words),
        "reference_answer": seal.reference_de or spec.reference_de,
    }
    return Record(
        id=f"boss:{mission.mission_id}",
        document=f"Goethe Boss Exam {mission.mission_id} ({mission.cefr})",
        metadata={
            "exam_id": f"boss:{mission.mission_id}",
            "mission_id": mission.mission_id,
            "cefr": mission.cefr,
            "band_index": mission.band_index,
            "payload": json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        },
    )


class CampaignSeeder:
    """One-time validated curriculum seeder populating 600 missions, 2,400 tricks & 120 exams."""

    def __init__(
        self,
        *,
        vocabforge_dir: Path | None = None,
        lexicon: Lexicon | None = None,
        stories_dir: Path = STORIES_DIR,
    ) -> None:
        self._stories = load_stories(stories_dir)
        self._vocabforge_dir = vocabforge_dir
        self._lexicon = lexicon

    def _seed_vocab(self, store: Store, missions: Sequence[MissionBlueprint]) -> tuple[int, int]:
        records: list[Record] = []
        rejected = 0
        seen_ids: set[str] = set()

        if self._vocabforge_dir is not None and self._vocabforge_dir.is_dir():
            entries, report = load_vocabforge_cefr(self._vocabforge_dir)
            rejected += report.quarantined
            for idx, entry in enumerate(entries, start=1):
                wid = f"vocab:{entry.cefr.lower()}:{idx:05d}"
                if wid in seen_ids:
                    continue
                seen_ids.add(wid)
                records.append(
                    Record(
                        id=wid,
                        document=f"{entry.lemma} ({entry.cefr}): {entry.gloss_en}",
                        metadata={
                            "lemma": entry.lemma,
                            "cefr": entry.cefr,
                            "gloss_en": entry.gloss_en,
                            "pos": entry.pos,
                            "gender": entry.gender,
                            "source": "vocabforge",
                        },
                    )
                )

        for mission in missions:
            for card in mission.playground.word_cards:
                if card.word_id in seen_ids:
                    continue
                seen_ids.add(card.word_id)
                records.append(
                    Record(
                        id=card.word_id,
                        document=f"{card.german_word}: {card.english_meaning}",
                        metadata={
                            "lemma": card.german_word,
                            "cefr": mission.cefr,
                            "gloss_en": card.english_meaning,
                            "gender": card.gender_color,
                            "mission_id": mission.mission_id,
                            "source": "campaign_seed",
                        },
                    )
                )

        if records:
            store.put("words", records)
        return len(records), rejected

    def has_new_stories(self, store: Store) -> bool:
        """True when a written story differs from the version currently in the store."""
        stored = {rec.id: rec.metadata.get("content_hash") for rec in store.list_records("story")}
        return any(
            stored.get(f"mission:{mission.mission_id}") != mission.content_hash
            for mission in self._story_missions()
        )

    def _story_missions(self) -> list[MissionBlueprint]:
        return [
            build_campaign_mission(band, idx, self._stories)
            for band in CEFR_BANDS
            for idx in range(1, MISSIONS_PER_BAND + 1)
            if self._has_story(band, idx)
        ]

    def _has_story(self, band: CefrBand, idx: int) -> bool:
        core = f"{band}-{idx - CORE_MISSIONS_PER_BAND:03d}"
        return f"{band}-{idx:03d}" in self._stories or core in self._stories

    def _keep_viewed(self, store: Store, draft: MissionBlueprint) -> MissionBlueprint | None:
        """Return an opened mission unchanged, unless a different written story replaces it.

        A replaced version is first copied to append-only history, so past work stays reviewable.
        """
        recs = store.get("story", [f"mission:{draft.mission_id}"])
        if not recs:
            return None
        existing = mission_from_record(recs[0])
        written = self._has_story(draft.cefr, draft.band_index)
        if not written or existing.content_hash == draft.content_hash:
            return existing
        store.append("story_runs", archive_record(existing), idempotent=True)
        return None

    def seed_all(self, store: Store) -> SeedSummary:
        """Seed 600 validated A1-C2 missions, preserving any already-viewed immutable missions."""
        gate = MissionPublicationGate(lexicon=self._lexicon)
        frozen_ids = {
            str(rec.metadata.get("mission_id", ""))
            for rec in store.list_records("story")
            if rec.metadata.get("first_viewed_at")
        }
        missions: list[MissionBlueprint] = []
        story_records: list[Record] = []
        trick_records: list[Record] = []
        exam_records: list[Record] = []
        seen_titles: set[str] = set()
        rejected = 0

        for band in CEFR_BANDS:
            for idx in range(1, MISSIONS_PER_BAND + 1):
                draft = build_campaign_mission(band, idx, self._stories)
                if draft.mission_id in frozen_ids:
                    kept = self._keep_viewed(store, draft)
                    if kept is not None:
                        missions.append(kept)
                        seen_titles.add(kept.title.casefold())
                        continue
                lex_ok, _ = gate._check_lexicon_valid(draft)  # noqa: SLF001
                stage_ok, _ = gate._check_stage_consistency(draft)  # noqa: SLF001
                jargon_ok = not any(has_forbidden_jargon(t) for t in _mission_learner_texts(draft))
                title_key = draft.title.casefold()
                if not (lex_ok and stage_ok and jargon_ok) or title_key in seen_titles:
                    rejected += 1
                    continue
                seen_titles.add(title_key)
                published = replace(draft, lifecycle_state="eval_passed")
                missions.append(published)
                story_records.append(mission_to_record(published))
                trick_records.extend(
                    _trick_to_record(published, t) for t in published.playground.puzzle_tricks
                )
                if published.is_boss_exam:
                    exam_records.append(_boss_exam_record(published))

        if story_records:
            store.put("story", story_records)
        if trick_records:
            # Practice replays share trick ids with their core mission; a batch needs unique ids.
            store.put("grammar", list({rec.id: rec for rec in trick_records}.values()))
        if exam_records:
            store.put("exercises", exam_records)
        vocab_count, vocab_rejected = self._seed_vocab(store, missions)

        return SeedSummary(
            missions_seeded=len(missions),
            tricks_seeded=len(trick_records),
            vocab_seeded=vocab_count,
            boss_exams_seeded=len(exam_records),
            rejected_items=rejected + vocab_rejected,
        )
