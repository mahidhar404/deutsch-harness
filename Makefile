.PHONY: sync format lint typecheck test check smoke

sync:
	uv sync

format:
	uv run --no-sync ruff format . .agents/hooks

lint:
	uv run --no-sync ruff format --check . .agents/hooks
	uv run --no-sync ruff check . .agents/hooks

typecheck:
	uv run --no-sync pyright

test:
	uv run --no-sync pytest --cov

check: lint typecheck test

smoke:
	uv run --no-sync python -m backend.smoke
