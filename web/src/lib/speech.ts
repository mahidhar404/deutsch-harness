/** German speech output (local Piper first, browser voice second) and optional dictation. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type VoiceProfile } from './api';

export type SpeakFn = (text: string, voice: VoiceProfile, rate?: number) => void;

export interface SpeechState {
  speak: SpeakFn;
  stop: () => void;
  /** The line being spoken right now, or null. Drives talking mouths and pulsing buttons. */
  speaking: string | null;
}

export function useSpeech(onUnavailable: () => void): SpeechState {
  const [speaking, setSpeaking] = useState<string | null>(null);
  const token = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const guard = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    token.current += 1;
    window.clearTimeout(guard.current);
    audioRef.current?.pause();
    audioRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(null);
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback<SpeakFn>(
    (text, voice, rate = 0.95) => {
      const line = text.trim();
      if (!line) return;
      stop();
      const mine = token.current;
      const isCurrent = () => token.current === mine;
      const finish = () => {
        if (isCurrent()) setSpeaking(null);
      };
      setSpeaking(line);

      const speakInBrowser = () => {
        if (!isCurrent()) return;
        if (!('speechSynthesis' in window)) {
          finish();
          onUnavailable();
          return;
        }
        const utter = new SpeechSynthesisUtterance(line);
        utter.lang = 'de-DE';
        utter.rate = rate;
        const german = window.speechSynthesis
          .getVoices()
          .find((v) => v.lang.toLowerCase().startsWith('de'));
        if (german) utter.voice = german;
        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
        // Some browsers never fire `onend`; do not leave a mouth moving forever.
        guard.current = window.setTimeout(finish, 2500 + (line.length * 95) / rate);
      };

      api
        .synthesizeTts(line, voice, rate)
        .then((res) => {
          if (!isCurrent()) return;
          if (!res.available || !res.audio_url) {
            speakInBrowser();
            return;
          }
          const audio = new Audio(res.audio_url);
          audioRef.current = audio;
          audio.onended = finish;
          audio.onerror = speakInBrowser;
          audio.play().catch(speakInBrowser);
        })
        .catch(speakInBrowser);
    },
    [onUnavailable, stop],
  );

  return { speak, stop, speaking };
}

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Speak a German line instead of typing it. Only offered where the browser supports it. */
export function useDictation(onText: (text: string) => void, onProblem: (msg: string) => void) {
  const [listening, setListening] = useState(false);
  const current = useRef<Recognition | null>(null);

  useEffect(
    () => () => {
      current.current?.abort();
    },
    [],
  );

  const toggle = useCallback(() => {
    if (current.current) {
      current.current.abort();
      current.current = null;
      setListening(false);
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'de-DE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript;
      if (said) onText(said);
    };
    rec.onerror = (event) => {
      if (event.error !== 'aborted') {
        onProblem("I couldn't hear that. Check the microphone, or type it instead.");
      }
    };
    rec.onend = () => {
      current.current = null;
      setListening(false);
    };
    current.current = rec;
    setListening(true);
    rec.start();
  }, [onText, onProblem]);

  return { supported: recognitionCtor() !== null, listening, toggle };
}
