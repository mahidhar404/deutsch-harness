"""Phase 6: Least-Privilege Stdio MCP Server (`jana-mcp`).

SECURITY INVARIANTS:
- Server owns its `Store` & `MissionService` binding (never accepts file paths from callers).
- Exposes strictly read/check tools: `get_mission_board`, `check_sentence`,
  `retrieve_clips`, `get_mastery_ledger` (zero raw Chroma write/delete tools).
"""

from __future__ import annotations

import json
import sys
from typing import Any

from backend.config import Settings
from backend.service import MissionService
from backend.store import Store

MAX_TEXT_DE_LEN = 1000
MAX_QUERY_LEN = 300

MCP_TOOLS: tuple[dict[str, Any], ...] = (
    {
        "name": "get_mission_board",
        "description": "Return active CEFR tier, recommended mission, and 6-section progress.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "check_sentence",
        "description": "Validate a German sentence with deterministic German-only & lexicon gates.",
        "inputSchema": {
            "type": "object",
            "properties": {"text_de": {"type": "string", "minLength": 1}},
            "required": ["text_de"],
            "additionalProperties": False,
        },
    },
    {
        "name": "retrieve_clips",
        "description": "Retrieve grounded native German audio clips via Hybrid RAG (BM25+Dense).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "minLength": 1},
                "top_k": {"type": "integer", "minimum": 1, "maximum": 10},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_mastery_ledger",
        "description": "Return honest 6-section Skill Ledger metrics and event-chain health.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
)


class JanaMcpServer:
    """Typed, least-privilege stdio JSON-RPC 2.0 MCP tool server."""

    def __init__(self, service: MissionService) -> None:
        self._service = service

    def get_mission_board(self) -> dict[str, object]:
        return self._service.get_mission_board()

    def check_sentence(self, text_de: str) -> dict[str, object]:
        return self._service.check_sentence_quick(text_de)

    def retrieve_clips(self, query: str, top_k: int = 3) -> list[dict[str, object]]:
        safe_k = max(1, min(10, top_k))
        return self._service.retrieve_clips(query, top_k=safe_k)

    def get_mastery_ledger(self) -> dict[str, object]:
        return {
            "board": self._service.get_mission_board(),
            "health": self._service.get_health(),
        }

    def _check_extra_keys(self, args: dict[str, Any], allowed: frozenset[str]) -> None:
        extra = set(args) - allowed
        if extra:
            msg = f"Unexpected arguments: {', '.join(sorted(extra))}"
            raise ValueError(msg)

    def _dispatch_tool(self, name: str, args: dict[str, Any]) -> object:
        if name == "get_mission_board":
            self._check_extra_keys(args, frozenset())
            return self.get_mission_board()
        if name == "check_sentence":
            self._check_extra_keys(args, frozenset({"text_de"}))
            text = args.get("text_de")
            if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_DE_LEN:
                raise ValueError(
                    f"Missing required non-empty string 'text_de' (<= {MAX_TEXT_DE_LEN} chars)"
                )
            return self.check_sentence(text)
        if name == "retrieve_clips":
            self._check_extra_keys(args, frozenset({"query", "top_k"}))
            query = args.get("query")
            if not isinstance(query, str) or not query.strip() or len(query) > MAX_QUERY_LEN:
                raise ValueError(
                    f"Missing required non-empty string 'query' (<= {MAX_QUERY_LEN} chars)"
                )
            top_k = args.get("top_k", 3)
            if not isinstance(top_k, int) or isinstance(top_k, bool):
                raise ValueError("'top_k' must be an integer")
            return self.retrieve_clips(query, top_k=top_k)
        if name == "get_mastery_ledger":
            self._check_extra_keys(args, frozenset())
            return self.get_mastery_ledger()
        msg = f"Unknown tool: '{name}'"
        raise KeyError(msg)

    def handle_request(self, request: object) -> dict[str, Any]:
        """Process one JSON-RPC 2.0 MCP request cleanly."""
        if not isinstance(request, dict):
            return {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32600, "message": "Invalid Request: expected JSON object"},
            }
        req_id = request.get("id")
        method = str(request.get("method", ""))
        raw_params = request.get("params")
        params: dict[str, Any] = raw_params if isinstance(raw_params, dict) else {}

        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "serverInfo": {"name": "jana-mcp", "version": "1.0.0"},
                    "capabilities": {"tools": {}},
                },
            }
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": list(MCP_TOOLS)}}
        if method == "tools/call":
            tool_name = str(params.get("name", ""))
            raw_args = params.get("arguments")
            tool_args: dict[str, Any] = raw_args if isinstance(raw_args, dict) else {}
            try:
                result = self._dispatch_tool(tool_name, tool_args)
            except (KeyError, ValueError) as exc:
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "error": {"code": -32602, "message": str(exc)},
                }
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}]
                },
            }
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Method not found: {method}"},
        }


def run_stdio() -> int:
    service = MissionService(Store(Settings.from_env().chroma_dir))
    server = JanaMcpServer(service)
    for line in sys.stdin:
        stripped = line.strip()
        if not stripped:
            continue
        try:
            req = json.loads(stripped)
            resp = server.handle_request(req)
        except ValueError as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(run_stdio())
