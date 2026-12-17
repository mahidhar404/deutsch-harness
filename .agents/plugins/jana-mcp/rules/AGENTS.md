# Jana MCP Plugin Rules

This plugin exposes the local Jana tutor (`backend.mcp_server`) over stdio MCP.

- Kept `"disabled": true` in `plugin.json` until Phase 5 implements `backend/mcp_server.py`.
- Once Phase 5 passes its tests, set `"disabled": false` (or enable `jana-mcp` in the Plugins UI) so external agents can quiz Mahi, inspect FSRS progress, and retrieve course clips through MCP.
- MCP tools must never bypass deterministic B1 syllabus validation or leak typed-question answers.
