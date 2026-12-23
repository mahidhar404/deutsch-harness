import type { MissionPublic } from '../../lib/api';

export interface Result {
  ok: boolean;
  title: string;
  note: string;
  /** A German line worth reading or hearing again. */
  de?: string;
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
  options, picked, answer, onPick, german = true,
}: { options: readonly string[]; picked: string | null; answer: string; onPick: (option: string) => void; german?: boolean }) {
  return (
    <div className="choices">
      {options.map((opt) => (
        <button key={opt} type="button" lang={german ? 'de' : undefined} className={`choice ${picked === opt ? (opt === answer ? 'is-right' : 'is-wrong') : ''}`} onClick={() => onPick(opt)}>
          {opt}
        </button>
      ))}
    </div>
  );
}
