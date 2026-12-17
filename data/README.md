# data/

Local learner history, Goethe B1 corpus, curated open German datasets, and
lightweight local voice models. Almost nothing here is committed — `.gitignore`
excludes `data/chroma/`, `data/clips/`, `data/models/`, `data/train/`, and
`data/raw/*` (keeping only `data/README.md` and `data/raw/.gitkeep`), and
`.agents/hooks/safety_guard.py` mechanically blocks destructive `rm`/`mv`/`find -delete`
commands targeting `data/`.

**Do not delete `data/chroma/` or `data/clips/`.** They hold the verified 768-d
ChromaDB store and 4,938 native German audio clips and are not rebuilt from git.

## Directories

| Path | Contents | Role in DeutschHarness |
|---|---|---|
| `chroma/` | Single AI-native ChromaDB store (`chroma.sqlite3`, 768-d `nomic-embed-text`). Content collections (`words`, `lexicon`, `clips`, `grammar`, `exercises`, `story`) vs. strictly append-only history (`events`, `memory`, `story_runs`, `model_calls`). | Accessed exclusively via `backend/store.py` (override path with `DEUTSCH_HARNESS_CHROMA_DIR`; tests always use `conftest.py` `isolated_chroma`). |
| `clips/` | 4,938 Whisper-aligned native German `.mp3` clips (~188 MB). | Served via Hybrid RAG (`backend/rag.py`) for Streamer Chat rule cards and in-world Listening voicemails. |
| `raw/` | Official Goethe A1/A2/B1 Wortliste, Modellsatz & Übungssatz PDFs + `raw/audio/`. | Source syllabus for B1 coverage & every-5-missions Goethe Boss Exams. |
| `raw/datasets/` | Curated open German datasets (~790 MB total, gitignored — see table below). | Fuels morphology (`lexicon.py`), non-synthetic evals (`evals/`), Difficulty Thermostat, and Reading/Paragraphs. |
| `models/piper/` | Offline German neural TTS voices (`de_DE-thorsten-medium.onnx` CC0 male + `de_DE-eva_k-x_low.onnx` female, ~81 MB). | Fast, cool local German NPC voices for Phase 5 conversational missions. |

## Curated Open German Datasets (`data/raw/datasets/`)

| Folder | Size | Records | License | DeutschHarness Use |
|---|---:|---|---|---|
| `kaikki_german/kaikki-german.jsonl.gz` | 96 MB | 371,793 German entries | CC BY-SA 4.0 / GFDL (Wiktionary) | Full `der/die/das`, plurals, verb conjugations, separable verbs & `form_of` mappings (`lexicon.py`, `WordCard`). |
| `falko_merlin/` | 660 MB | 24,077 real learner GEC pairs (`fm-train/dev/test` + `.m2`) + Wiki edits | Falko CC BY 3.0 · MERLIN CC BY-SA 4.0 | Real non-synthetic learner errors for `evals/cases/` & Streamer Chat Coach calibration. |
| `universal_cefr/` | 1.6 MB | 1,033 MERLIN learner texts + 509 ELG German reading texts (A1–C1) | CC BY-SA 4.0 / CC BY-NC 4.0 | Difficulty Thermostat calibration, Reading/Paragraphs & Goethe Boss Exam benchmarks. |
| `vocabforge_cefr_german/` | 21 MB | CEFR A1–C2 word lists, level cache & candidate glosses | Open-source | Frequency & CEFR tier ordering for mission vocabulary progression. |
| `tatoeba/deu_sentences.tsv.bz2` | 12 MB | 789,356 natural German sentences | CC BY 2.0 France | Everyday conversational phrasing & clean-German false-alarm eval cases. |

## Local Ollama Models (Installed Outside Repo)

- `nomic-embed-text:latest` (274 MB, 768-d) — local embeddings matching `data/chroma/`.
- `gemma4:12b-mlx` (7.7 GB) — strictly optional local model for Phase 4 sequential DeepSeek vs. Gemma eval comparisons.
