"""Phase 6: Offline German Speech Synthesizer (Piper ONNX + Graceful Degradation)."""

from __future__ import annotations

import hashlib
import shutil
import subprocess
import wave
from collections.abc import Callable
from pathlib import Path

from backend.config import ROOT
from backend.interfaces import VoiceProfile

VOICE_MODELS: dict[VoiceProfile, str] = {
    "npc_female_eva": "de_DE-eva_k-x_low.onnx",
    "npc_male_thorsten": "de_DE-thorsten-medium.onnx",
    "learner_de": "de_DE-thorsten-medium.onnx",
}

MIN_RATE = 0.5
MAX_RATE = 1.6

SynthesizeBackendFn = Callable[[str, Path, Path, float], None]


class TtsUnavailableError(RuntimeError):
    """Raised when local Piper/system German TTS cannot synthesize audio."""


def _run_piper_cli(text_de: str, model_path: Path, out_wav: Path, rate: float) -> None:
    piper_bin = shutil.which("piper")
    if piper_bin is None:
        raise TtsUnavailableError("Piper CLI binary not found on PATH")
    length_scale = round(1.0 / max(MIN_RATE, min(MAX_RATE, rate)), 3)
    try:
        subprocess.run(  # noqa: S603
            [
                piper_bin,
                "--model",
                str(model_path),
                "--output_file",
                str(out_wav),
                "--length_scale",
                str(length_scale),
            ],
            input=text_de.encode("utf-8"),
            capture_output=True,
            check=True,
            timeout=15,
        )
    except (subprocess.SubprocessError, OSError) as exc:
        msg = f"Piper synthesis failed: {type(exc).__name__}"
        raise TtsUnavailableError(msg) from exc


def write_valid_wav_stub(out_wav: Path, *, duration_ms: int = 80, sample_rate: int = 16000) -> None:
    """Write a valid silent PCM WAV file (strictly for deterministic offline unit tests)."""
    frames = max(1, int(sample_rate * (duration_ms / 1000.0)))
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_wav), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(b"\x00\x00" * frames)


class PiperSpeechSynthesizer:
    """Caches offline German WAV synthesis for NPC replies and learner sentences."""

    def __init__(
        self,
        *,
        models_dir: Path | None = None,
        cache_dir: Path | None = None,
        backend_fn: SynthesizeBackendFn | None = None,
    ) -> None:
        self._models_dir = models_dir or (ROOT / "data" / "models" / "piper")
        self._cache_dir = cache_dir or (ROOT / "data" / "tts_cache")
        self._backend_fn = backend_fn or _run_piper_cli

    @property
    def cache_dir(self) -> Path:
        return self._cache_dir

    def model_path_for(self, voice: VoiceProfile) -> Path:
        return self._models_dir / VOICE_MODELS[voice]

    def cache_key(self, text_de: str, voice: VoiceProfile, rate: float) -> str:
        raw = f"{voice}:{rate:.2f}:{text_de.strip()}".encode()
        return hashlib.sha256(raw).hexdigest()[:20]

    def synthesize(
        self,
        text_de: str,
        *,
        voice: VoiceProfile,
        rate: float = 1.0,
    ) -> Path:
        """Synthesize German text into a cached WAV file, degrading loudly if voice missing."""
        cleaned = text_de.strip()
        if not cleaned:
            raise ValueError("Cannot synthesize empty German text")
        model_path = self.model_path_for(voice)
        if not model_path.is_file():
            msg = f"Piper ONNX model missing for voice '{voice}': {model_path.name}"
            raise TtsUnavailableError(msg)
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        out_path = self._cache_dir / f"{self.cache_key(cleaned, voice, rate)}.wav"
        if out_path.is_file() and out_path.stat().st_size > 0:
            return out_path
        self._backend_fn(cleaned, model_path, out_path, rate)
        if not out_path.is_file() or out_path.stat().st_size == 0:
            raise TtsUnavailableError("Synthesizer exited without producing a valid WAV file")
        return out_path
