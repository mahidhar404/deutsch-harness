"""Architectural boundary invariants enforced via AST inspection."""

from __future__ import annotations

import ast
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parent.parent
FORBIDDEN_PREFIXES = ("backend", "evals")


def _imported_roots(file_path: Path) -> set[str]:
    tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
    roots: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                roots.add(alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom) and node.module:
            roots.add(node.module.split(".")[0])
    return roots


def test_agent_never_imports_backend_or_evals() -> None:
    violations: list[str] = []
    for py_file in sorted(AGENT_DIR.rglob("*.py")):
        if "tests" in py_file.parts:
            continue
        imported = _imported_roots(py_file)
        bad = sorted(imported.intersection(FORBIDDEN_PREFIXES))
        if bad:
            violations.append(f"{py_file.relative_to(AGENT_DIR)}: {', '.join(bad)}")
    assert violations == []
