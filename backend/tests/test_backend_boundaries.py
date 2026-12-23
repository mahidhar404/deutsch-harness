"""AST architectural boundary checks for backend/."""

from __future__ import annotations

import ast
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ALLOWED_CHROMA_FILES = frozenset({"store.py", "smoke.py"})
FORBIDDEN_STORE_IMPORTS = frozenset({"httpx", "requests", "urllib", "openai", "ollama"})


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


def test_only_store_and_smoke_import_chromadb() -> None:
    violations: list[str] = []
    for py_file in sorted(BACKEND_DIR.rglob("*.py")):
        if "tests" in py_file.parts:
            continue
        if "chromadb" in _imported_roots(py_file) and py_file.name not in ALLOWED_CHROMA_FILES:
            violations.append(str(py_file.relative_to(BACKEND_DIR)))
    assert violations == []


def test_store_imports_zero_network_or_llm_libraries() -> None:
    store_path = BACKEND_DIR / "store.py"
    bad = sorted(_imported_roots(store_path).intersection(FORBIDDEN_STORE_IMPORTS))
    assert bad == []


def test_only_service_imports_agent() -> None:
    violations: list[str] = []
    for py_file in sorted(BACKEND_DIR.rglob("*.py")):
        if "tests" in py_file.parts:
            continue
        if "agent" in _imported_roots(py_file) and py_file.name != "service.py":
            violations.append(str(py_file.relative_to(BACKEND_DIR)))
    assert violations == []
