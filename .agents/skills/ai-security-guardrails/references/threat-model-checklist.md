# Reference: Agentic Threat Model & Hardening Checklist

Distilled from `awesome-generative-ai-guide/resources/securing_agentic_ai_systems.md` and `interview_prep/system-design/security-compliance-agent/`.

## 1. OWASP Top 10 for Agentic Applications (2026) & MITRE ATLAS

Check every new agent loop, RAG index, or MCP tool against these vectors:
1. **Goal Hijacking**: Subtle long-horizon drift redirecting the agent's objective.
2. **Identity Abuse / Confused Deputy**: Agent using broad shared credentials instead of scoped On-Behalf-Of (OBO) / least-privilege permissions.
3. **Human Trust Manipulation**: Confident, fluent hallucinations tricking humans into rubber-stamping unsafe actions ("review theater").
4. **Rogue Autonomous Behaviors / Excessive Agency (LLM06)**: Unbounded loops, unapproved writes, or overly broad tool scopes.
5. **Tool Misuse & Toxic Tool Chaining**: Chaining benign tools (e.g., `Read Private -> Encode -> Write External`) to exfiltrate data.
6. **Memory Poisoning (`MemoryGraft`)**: Injecting fabricated "past experiences" into vector memory that hijack future retrievals via embedding centrality (>95% attack success in Dec 2025 study; persists across restarts).
7. **Supply Chain & MCP Tool Poisoning**: Malicious instructions hidden inside MCP tool descriptions/metadata or unvetted packages/skills.
8. **Multi-Agent Coordination Exploits**: Compromised sub-agent output trusted blindly by an orchestrator (100% exploit rate in Oct 2025 multi-agent trust study).
9. **Context Manipulation (RAG Poisoning / Indirect Prompt Injection, LLM01)**: Instructions hidden inside retrieved docs, transcripts, or user fields.
10. **Insufficient Monitoring & Containment**: Governance–Containment Gap (monitoring without real kill-switches, quotas, circuit breakers, or tamper-evident logs).

## 2. Pre-Ship Security Gate Checklist

- [ ] **Secrets**: `.env` untouched, untracked, and never printed or logged; no keys in prompts or telemetry.
- [ ] **Delimiters & Injection**: Untrusted learner text, retrieved clips, and episodic memories wrapped in explicit delimiters; adversarial injection test passes.
- [ ] **Deterministic Policy First**: Hard rules (B1 lexicon, append-only enforcement, day-unlock locks, schema checks) run in Python independent of LLM compliance.
- [ ] **Least Privilege**: Every tool/endpoint uses strict allowlists (never blocklists), path-traversal guards, and application-bound DB/workspace handles.
- [ ] **Bounds & Kill-Switch**: Hard `MAX_RETRIES`, `MAX_STEPS`, per-attempt timeouts, and rate/cost caps enforced in code.
- [ ] **Local Binding**: FastAPI/local services bind strictly to `127.0.0.1` unless explicitly configured.
- [ ] **Auditability**: Model ID, prompt hash, guardrail verdicts, and errors logged to append-only telemetry (never swallowed).
