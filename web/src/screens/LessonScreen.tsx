/** The practice lesson: one small step at a time, with instant feedback. */

import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { MissionPublic } from '../lib/api';
import { EMPTY_LESSON, lessonKey, useApp, type LessonProgress, type Stage } from '../lib/app';
import { voiceOf } from '../lib/content';
import { playSfx } from '../lib/sound';
import { usePersisted } from '../lib/storage';
import { Bruno } from '../art/Bruno';
import { Character } from '../art/Characters';
import { Icon } from '../ui/Icon';
import { InsightSide } from '../ui/insight';
import { Confetti, German, Progress, Speak } from '../ui/kit';
import { planLesson, SECTIONS, type StepKind } from './lesson/plan';
import { RapidStep, RehearsalStep } from './lesson/RehearsalSteps';
import { BlunderStep, BuildStep, FreehandStep, PocketStep, SlotsStep, TrickStep } from './lesson/SentenceSteps';
import type { Result, StepProps } from './lesson/shared';
import { GenderStep, MatchStep, PictureStep, SceneStep, ShadowStep, VoicemailStep, WordStep } from './lesson/WordSteps';

const VIEWS: Record<StepKind, ComponentType<StepProps>> = {
  scene: SceneStep, word: WordStep, picture: PictureStep, gender: GenderStep, match: MatchStep, voicemail: VoicemailStep,
  trick: TrickStep, blunder: BlunderStep, slots: SlotsStep, build: BuildStep, freehand: FreehandStep,
  shadow: ShadowStep, pocket: PocketStep, rehearsal: RehearsalStep, rapid: RapidStep,
};

/** Steps that only present something. Continue is available straight away. */
const OPEN_STEPS: readonly StepKind[] = ['word', 'voicemail', 'slots', 'shadow', 'pocket'];

export function LessonScreen({ mission, onGo }: { mission: MissionPublic; onGo: (stage: Stage) => void }) {
  const { markActive, stopSpeaking } = useApp();
  const steps = useMemo(() => planLesson(mission), [mission]);
  const [progress, setProgress] = usePersisted<LessonProgress>(lessonKey(mission), EMPTY_LESSON);
  const [result, setResult] = useState<Result | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [ending, setEnding] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  const at = Math.max(0, steps.findIndex((s) => s.id === progress.step));
  const step = steps[at];

  useEffect(() => {
    window.scrollTo({ top: 0 });
    body.current?.focus({ preventScroll: true });
  }, [step?.id, ending]);

  if (!step) return null;
  const canContinue = unlocked || result?.ok === true || OPEN_STEPS.includes(step.kind);
  const View = VIEWS[step.kind];

  function show(id: string) {
    stopSpeaking();
    setResult(null);
    setUnlocked(false);
    setEnding(false);
    setProgress((p) => ({ ...p, step: id }));
  }

  function advance(completed: boolean) {
    if (!step) return;
    const done = completed && !progress.done.includes(step.id) ? [...progress.done, step.id] : progress.done;
    if (completed) markActive();
    const next = steps[at + 1];
    stopSpeaking();
    setResult(null);
    setUnlocked(false);
    if (next) {
      setProgress({ ...progress, done, step: next.id });
      playSfx('tap');
    } else {
      setProgress({ step: '', done, finished: true });
      setEnding(true);
      playSfx('win');
    }
  }

  if (ending) {
    return (
      <div className="lesson lesson-end" ref={body} tabIndex={-1}>
        <Confetti />
        <Bruno mood="cheer" className="hop" />
        <h1>You’re ready!</h1>
        <p className="lead">You practised {progress.done.length} of {steps.length} steps. {mission.npc_name} is waiting for you.</p>
        <Character name={mission.npc_name} gender={mission.npc_gender} mood="warming" disc className="step-avatar" />
        <button type="button" className="btn btn-sun btn-big" onClick={() => onGo('live')}>Start the conversation <Icon name="arrow" /></button>
        <button type="button" className="btn btn-quiet" onClick={() => show(steps[0]?.id ?? '')}><Icon name="redo" /> Go through it again</button>
      </div>
    );
  }

  return (
    <div className="lesson-wide">
    <div className="lesson">
      <div className="lesson-top">
        <button type="button" className="icon-btn" aria-label="Leave the lesson" onClick={() => onGo('brief')}><Icon name="x" /></button>
        <Progress value={(progress.done.length / steps.length) * 100} label="Lesson progress" />
        <span className="muted">{at + 1}/{steps.length}</span>
      </div>
      <nav className="section-chips" aria-label="Parts of the lesson">
        {SECTIONS.map((s) => {
          const own = steps.filter((x) => x.section === s.key);
          const complete = own.every((x) => progress.done.includes(x.id));
          return (
            <button key={s.key} type="button" className={step.section === s.key ? 'is-on' : ''} aria-current={step.section === s.key ? 'step' : undefined} onClick={() => show(own[0]?.id ?? '')}>
              {complete && <Icon name="check" size={15} />}{s.label}
            </button>
          );
        })}
      </nav>
      <div key={step.id} className="lesson-body" ref={body} tabIndex={-1}>
        <View
          mission={mission}
          index={step.index}
          ready={() => setUnlocked(true)}
          report={(r) => { setResult(r); playSfx(r.ok ? 'correct' : 'wrong'); }}
        />
      </div>
    </div>
      <InsightSide mission={mission} turn={Math.floor(at / 3)} />
      <footer className={`lesson-foot ${result ? (result.ok ? 'is-right' : 'is-wrong') : ''}`}>
        <div className="lesson-foot-in">
          <div className="verdict" aria-live="polite">
            {result && (
              <>
                <Bruno mood={result.ok ? 'cheer' : 'oops'} />
                <div>
                  <b>{result.title}</b>
                  <p>{result.note}</p>
                  {result.de && <p><German text={result.de} /> <Speak text={result.de} voice={voiceOf(mission)} /><small>{result.en}</small></p>}
                </div>
              </>
            )}
          </div>
          <div className="foot-buttons">
            {at > 0 && <button type="button" className="icon-btn" aria-label="Previous step" onClick={() => show(steps[at - 1]?.id ?? '')}><Icon name="back" /></button>}
            {!canContinue && <button type="button" className="btn btn-quiet" onClick={() => advance(false)}>Skip</button>}
            <button type="button" className={`btn btn-big ${result?.ok ? 'btn-leaf' : 'btn-sun'}`} disabled={!canContinue} onClick={() => advance(true)}>Continue</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
