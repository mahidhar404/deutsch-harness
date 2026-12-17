---
name: ai-security-guardrails
description: >-
  Agentic AI Security, Threat Modeling, Policy Guardrails, and Tamper-Evident
  Audit specialist for DeutschHarness, grounded in awesome-generative-ai-guide.
  Use when designing or auditing input/output guardrails, prompt-injection and
  memory-poisoning defenses, MCP tool security, RBAC/least-privilege scopes,
  PII/secret boundaries, append-only hash-chained audit logs, or local server
  hardening.
---

# AI Security & Guardrails (Defense-in-Depth for Agentic Systems)

Secure DeutschHarness and Jana's MCP server against real agentic attack vectors.
*"Auth and deterministic access control — not prompt guardrails alone — are the
real battleground."*

**Source of Truth (`awesome-generative-ai-guide/`):**
`resources/securing_agentic_ai_systems.md`, `topics/safety-security.md`,
`interview_prep/system-design/security-compliance-agent/` (`README.md`,
`code/policy.py`, `code/audit.py`), `document-decisioning/code/{policy,audit,documents}.py`,
`text-to-sql-analytics/code/guardrails.py`, `free_courses/openclaw_mastery_for_everyone/days/day-01-install-secure/`,
and [threat-model-checklist.md](./references/threat-model-checklist.md).

## 1. Break the Lethal Trifecta (Architectural First Rule)

Simon Willison's **Lethal Trifecta**: combining (1) **untrusted content** (user
text, retrieved clips/docs, tool outputs, persisted memory), (2) **access to
private data** (learner history, secrets, filesystem), and (3) **ability to
act/communicate externally** (writes, deletes, outbound calls) creates critical
exfiltration/hijacking risk.
- **Always break at least one leg structurally**: treat all user/retrieved/memory
  text strictly as untrusted data, bind permissions in deterministic code, isolate
  secrets out of agent reach, and gate irreversible writes behind explicit approval.

## 2. Three Defense-in-Depth Pillars

### Pillar A — Input, Retrieval & Output Guardrails
- **Input Rails**: Separate `system` instructions from untrusted content with explicit delimiters; scan for indirect prompt-injection markers; never assume prompt guardrails are 100% effective (detection drops to ~75–77% on indirect/stealth injections — always layer deterministic controls underneath).
- **Deterministic Layered Detector First**: Run fast, deterministic Python checks *before* and *after* every LLM call (`backend/lexicon.py`, schema validation, rule allowlists). Never let an LLM auto-trigger an enforcement or write without a deterministic policy check.
- **Output Rails**: Validate strict Pydantic schemas, enforce B1 syllabus rules, verify cited clip/lesson IDs came from retrieved results, and redact secrets/PII at boundaries (`_mask_*` pattern so raw secrets/PII never enter state, prompts, or logs).
- **Compaction Constraint Survival**: Reload core standing constraints from disk/config on every turn so long-conversation compaction can never drop safety or syllabus rules.

### Pillar B — Least-Privilege Tools, MCP & Memory Protection
- **Default-Deny Tool Allowlisting**: Expose only minimal, typed, read-only-by-default tools; enforce parameter validation (path traversal `target.is_relative_to(...)`, `not p.is_symlink()`, strict enum/rule allowlists) in **code**, never inside the LLM.
- **Application-Owned AuthZ (Prevent Confused Deputy / OBO)**: Never let the model pass DB paths, raw SQL, file roots, or caller roles as tool parameters; bind identity/workspace inside application closures or `ContextVar`.
- **MCP & Supply-Chain Hardening**: Inspect every external MCP tool name/description/schema before connecting (defend against **MCP Tool Poisoning**); pin dependencies via `uv.lock`; audit third-party skills before installation.
- **Memory Poisoning Defense (`MemoryGraft` / UEBA Baseline Poisoning)**: Authenticate memory writes in deterministic code, attach provenance metadata (`day`, `source`, `verified`), validate/sanitize retrieved episodic memories before injection, and enforce strict temporal/scope isolation (`day < current_day`).

### Pillar C — Tamper-Evident Append-Only Audit & Local Hardening
- **Append-Only Audit Trail**: Learner `events`, `memory`, `story_runs`, and `model_calls` are strictly append-only in `backend/store.py` (reject updates/deletes in code). Record pinned model ID, prompt content hash, tool args, guardrail outcomes, and UTC timestamps; use SHA-256 hash chaining (`prev_hash + canonical_json`) where tamper-evidence is required.
- **Secret & Local Server Hygiene**:
  - NEVER read, print, log, or commit `.env` or API keys (`AGENTS.md` Invariant #7).
  - Bind local FastAPI/dev servers strictly to `127.0.0.1` (never `0.0.0.0`), keep `jana-mcp` disabled until Phase 5 is verified, and maintain an explicit kill-switch / circuit breaker on external API calls.
  - Fold adversarial prompt-injection and boundary-bypass cases permanently into `evals/` and `pytest`.
