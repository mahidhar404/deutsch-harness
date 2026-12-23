# DeutschHarness

**Learn German by talking your way through a story.** You land in Hamburg, open your suitcase, and nothing inside is yours. The luggage desk closes in ten minutes. To get out of there you have to convince a tired clerk, in German, in the right tone.

DeutschHarness is a web app that runs on your own computer. Every lesson is a *mission*: a short scene with a person, a problem and three goals. An AI plays the person and judges whether your German really met each goal.

![The conversation after all three goals are met](docs/images/talk-goals-met.jpg)

| | |
|---|---|
| Written missions | **225**, across A1, A2, B1, B2 and the first half of C1 |
| Words taught in them | **2,250**, ten per mission, each with a picture and an example sentence |
| Conversation goals | **675**, three per mission |
| Notes on German culture and psychology | **900**, four per mission |
| Boss exams | **45**, one every fifth mission |
| Your own missions | Describe a situation and the app writes a mission for it |

**Contents:** [What a mission is](#what-a-mission-is) · [The levels](#the-levels) · [What makes it different](#what-makes-it-different) · [Compared with Duolingo](#compared-with-duolingo) · [How it works inside](#how-it-works-inside) · [Run it yourself](#run-it-yourself) · [Limits](#limits-and-what-comes-next) · [Who built it](#who-built-it)

## What a mission is

A mission takes you through four steps. This is the first one, *The Swapped Suitcase*.

### 1. Meet

You read the scene and see who you will talk to: Frau Lindner, "luggage clerk on hour nine of her shift. Correct, tired, and fair to anyone who stays polite." That description is your first hint about tone.

![The Meet page of the first mission](docs/images/meet.jpg)

### 2. Learn

About 28 small steps prepare you for the conversation, in four parts:

- **Words.** All ten words sit in one picture, so you remember them as a scene. Then come picture questions, *der, die, das*, and matching.
- **Tricks.** Two grammar patterns shown as puzzle pieces that snap together. The app avoids terms such as "accusative" and tells you what changes and why, in plain English.
- **Sentences.** You fill gaps, build a sentence from blocks, write one yourself, and speak along.
- **Rehearsal.** A dry run and a quick round before the real conversation.

![Learning the ten words in one picture](docs/images/learn.jpg)

### 3. Talk

You write or dictate your side of the conversation. Three goals have to be met, and for Frau Lindner they are:

1. Greet her and stay formal with her
2. Say that this suitcase is not yours, and describe your own
3. Name one strange thing you found inside

She answers what you say, pushes back when something is missing, and trusts you more as you go. English pauses the mission.

### 4. Finish

Three short tasks close the mission: understand a voice note, find the unfair line in a document, and write a short text. The finish stays locked until every goal is met. Every fifth mission this step is a boss exam.

What you used is then saved in **Review**: words, tricks, listening, reading, your messages and your texts. Flashcards bring back what you are closest to forgetting first.

![The review page after one mission](docs/images/review.jpg)

## The levels

Each level is its own story, in its own city, with ten chapters of five missions. You unlock missions in order.

| Level | City | Story | Example missions | Written |
|---|---|---|---|---|
| **A1** | Hamburg | *The Swapped Suitcase.* Someone else's bag, a brass key and a photo of five friends | One Ticket, Three Zones · The Room in Altona · A Doctor's Note for Monday | 50 of 50 |
| **A2** | Cologne | *The Fool in the Courtyard.* A carnival workshop is about to be torn down | The Sofa on the Fourth Floor · Internet in Six Weeks · The House Meeting | 50 of 50 |
| **B1** | Leipzig | *The Man Who Never Was.* A name in the city archive that belongs to nobody | The Data Protection Form · The Statement at the Police Station | 50 of 50 |
| **B2** | Frankfurt | *Pallet 417.* A colleague vanished, and so did a shipment of medicine | The Salary Question · The Tax Audit · The Panel on the Four-Day Week | 50 of 50 |
| **C1** | Munich | *The Last Barrel.* You ghostwrite for a brewery owner whose memories do not add up | The Costume Question · The Public Lecture | 25 of 50 |
| **C2** | Berlin | *One Wrong Word.* You interpret at a summit and overhear a sentence | | Outline only |

The app expects more from you as you climb. A message needs at least 4 words to earn a goal in A1, 7 in B1 and 11 in C1.

![The mission map](docs/images/map.jpg)

## What makes it different

### It listens to your tone

German has two words for "you". *Sie* is for strangers, officials and most work situations, and *du* is for friends and family. Picking the wrong one can cost you more goodwill than a grammar mistake.

Every character has a tone they expect: 150 of the 225 want *Sie*, and 75 want *du*. Use the wrong one and your message cannot earn a goal, even if the grammar is perfect. Match it and you earn ten tips.

![Frau Lindner reacts to "du"](docs/images/talk-wrong-tone.jpg)

*"Hallo, **kannst du** mir bitte mit dem Koffer helfen?" is correct German. Said to a luggage clerk you have never met, it gets: "Excuse me? Do we know each other?"*

### Goals are judged on what you actually said

You cannot ramble through a mission. The AI has to quote the words in your message that meet a goal, and the app then checks that you really wrote them. Lists of loose words, copies of what the character just said and repeated phrases earn nothing.

### Hints, not answers

- **Ideas** shows a natural sentence, one with a small slip, one in English and one in the wrong tone, and how the character would react to each.
- **Still missing** tells you in English what your message lacked, without giving you the German.
- **Tips** you earned buy a word to try, or a look at which tone the character wants.
- **Live viewers** comment on your conversation like a stream chat. Oma Erna worries, Max from Berlin jokes, and Ravi is learning German too.

### German culture and psychology are part of the lesson

Every mission carries two notes on each, chosen for that situation:

> **The WG casting.** In big cities a free room can get hundreds of messages, so flats invite people to a "casting" in the kitchen.
>
> **Direct is a form of respect.** "Was ist passiert?" can sound cold, but it is not an attack. Many people in Germany get to the point first and show warmth by solving your problem.

### English under every German line

You are never stuck on a line you cannot read. Missions are rejected on import if a German line has no English one. You can hide the English in the conversation when you want a challenge.

### Missions for your own life

Type what you need German for, such as "returning a broken phone to the shop", and pick a level. The app writes a full mission: story, ten words, tricks, conversation and finish. A second AI call checks each part, and a part that keeps failing is not published.

![Creating your own mission](docs/images/create.jpg)

## Compared with Duolingo

Duolingo is the app most people know, so here is a fair comparison. It is based on what Duolingo publishes about itself, checked in December 2026.

| | Duolingo | DeutschHarness |
|---|---|---|
| Best at | Short daily practice, on any phone, in many languages | Preparing for real conversations in Germany |
| Levels for German | [Up to B2](https://blog.duolingo.com/courses-teach-advanced-content/) | A1 to B2, and half of C1 |
| AI conversation | [Roleplay and Video Call](https://blog.duolingo.com/duolingo-max), in the Max subscription | The centre of every mission |
| Feedback | Roleplay comments on the accuracy and complexity of your answers | Corrects your sentence, and says which goal you met and what is still missing |
| What lets you move on | Completing lessons | Meeting three goals in your own German, then listening, reading and writing |
| *Sie* or *du* | Not mentioned on the pages linked above | The wrong one blocks the goal, and the character reacts |
| Story | Separate stories and lessons | One connected story per level |
| Missions about your own situation | Not mentioned on the pages linked above | Yes, from one sentence |
| Phone app | Yes | Not yet, web on a computer only |
| Proven with learners | Used by millions | Not yet, see [Limits](#limits-and-what-comes-next) |

Nobody has measured which one teaches more German. The point of this app is depth: fewer languages and no phone app, but a conversation that you can fail and learn from.

## How it works inside

```mermaid
flowchart TD
    You["You write in German"] --> Gate{"Is it German?"}
    Gate -- No --> Nudge["In German, please"]
    Gate -- Yes --> Rules["Fixed rules: tone, length, real sentence"]
    Rules --> Judge["AI judge: goals, correction"]
    Judge --> Proof["App checks the quoted proof"]
    Proof --> Second["Second AI look at the correction"]
    Proof --> Reply["AI character replies"]
    Second --> Log[("Learning history")]
    Reply --> Log
    Log --> Review["Review and flashcards"]
```

**The AI writes and judges language. Ordinary code decides what counts.** The rules for tone, the proof behind a goal, unlocking, exam scoring and review dates all sit in plain Python, where they can be tested.

- **Fewer false corrections.** Telling a learner that correct German is wrong does real harm. So a second AI call re-examines each correction, and the app drops it when the original was fine.
- **Two AI services, one switch.** Google Vertex AI is the default and DeepSeek is the alternative. If neither answers, the conversation continues from a written script, and the screen says so.
- **History you can trust.** Everything you do goes into a log that is only ever added to. Each entry is chained to the one before, so a changed entry is detected.
- **Spaced repetition.** Review dates come from FSRS-5, a published memory model.
- **Missions do not change under you.** A mission passes five checks before it is published and is frozen once you have opened it.

| Folder | What is in it |
|---|---|
| `web/` | The app you see: React 19 and TypeScript |
| `backend/` | Rules, missions, history, review and the local server: Python 3.13 and FastAPI |
| `agent/` | Everything that talks to an AI, with its instructions in `agent/instructions/` |
| `context/stories/` | The written missions, one file per level |
| `evals/` | Tools for measuring the quality of the AI's answers |
| `.agents/skills/` | The 15 skill files that guided the AI coding tools |
| `docs/` | Plan, architecture and the reasons behind each decision |

Data is stored on your computer in ChromaDB. When you use a cloud AI, your messages are sent to that service.

## Run it yourself

You need Python 3.13 with [uv](https://docs.astral.sh/uv/), and Node.js.

```bash
git clone -b experiment https://github.com/mahidhar404/deutsch-harness
cd deutsch-harness
uv sync
(cd web && npm ci && npm run build)
uv run python -m backend.cli serve --port 8088
```

Open <http://127.0.0.1:8088>. The missions load by themselves on the first start.

**Without a key** you can play every written mission with scripted replies. The app checks goals with its fixed rules, and it does not check grammar.

**For live AI**, copy `.env.example` to `.env` and fill in Google Vertex AI, DeepSeek or both. `.env` is ignored by git. You need live AI to create your own missions.

**Voices** come from your browser unless you install the Piper voice models. Dictation depends on your browser too.

**Tests:** `uv run pytest`. All 113 passed on 23 December 2026.

## Limits and what comes next

- **No native speaker has checked the German yet.** AI wrote the missions, and automated checks do not replace a person.
- **The AI judge has not been measured.** The tools for it exist, but the first ten test cases are still unverified.
- **C1 stops halfway and C2 is not written.**
- **One learner so far.** There are no accounts, and the app is made for one person on one computer.
- **Replies take a few seconds,** about 5 to 9 with Google Vertex AI in testing.
- **Computer only.** There is no phone version.

Before a public release it needs the native speaker check, sign-in, usage limits and a test with real learners.

## Who built it

Mahidhar Gedela ([@mahidhar404](https://github.com/mahidhar404)) designed and directed it: the idea of missions, the tone rule, the culture and psychology notes, the quality rules, and the testing that shaped each version. AI coding tools, Google Antigravity and Claude Code, wrote most of the code. Claude wrote the 225 missions.

The [decision records](docs/DECISIONS.md) explain why it is built this way.
