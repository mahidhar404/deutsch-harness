import type { MissionPublic } from '../../lib/api';

export interface Result {
  ok: boolean;
  title: string;
  note: string;
  /** A German line worth reading or hearing again, always with its English. */
  de?: string;
  en?: string;
}

/** German never stands alone: every line in a lesson carries its English. */
export interface Line {
  de: string;
  en: string;
}

export interface StepProps {
  mission: MissionPublic;
  index: number;
  /** Show the feedback bar. A right answer unlocks Continue; a wrong one invites another try. */
  report: (result: Result) => void;
  /** Unlock Continue without a graded answer. */
  ready: () => void;
}

/** Big tap targets for "pick the right line" questions. */
export function Choices({
  options, picked, answer, onPick,
}: { options: readonly Line[]; picked: string | null; answer: string; onPick: (german: string) => void }) {
  return (
    <div className="choices">
      {options.map((opt) => (
        <button key={opt.de} type="button" className={`choice ${picked === opt.de ? (opt.de === answer ? 'is-right' : 'is-wrong') : ''}`} onClick={() => onPick(opt.de)}>
          <span lang="de">{opt.de}</span><small>{opt.en}</small>
        </button>
      ))}
    </div>
  );
}
