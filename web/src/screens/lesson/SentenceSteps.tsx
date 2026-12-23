import { useMemo, useState } from 'react';
import { pocketKey, trickPieces, useApp } from '../../lib/app';
import { cleanTip, normalizeGerman, seededShuffle, translationFor, voiceOf, withoutMark } from '../../lib/content';
import { playSfx } from '../../lib/sound';
import { usePersisted } from '../../lib/storage';
import { Character } from '../../art/Characters';
import { Icon } from '../../ui/Icon';
import { German, Speak } from '../../ui/kit';
import { Choices, type Line, type StepProps } from './shared';

/** Snap two pieces together, then spot the natural sentence. */
export function TrickStep({ mission, index, report }: StepProps) {
  const { speak } = useApp();
  const trick = mission.playground.puzzle_tricks[index];
  const [snapped, setSnapped] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const options = useMemo<Line[]>(
    () => (trick ? seededShuffle([
      { de: trick.good_example_de, en: trick.good_example_en },
      { de: trick.bad_example_de, en: withoutMark(trick.bad_example_en) },
    ], trick.trick_id + mission.mission_id) : []),
    [trick, mission.mission_id],
  );
  if (!trick) return null;
  const pieces = trickPieces(trick.trigger_phrase);
  const english = trickPieces(trick.trigger_phrase_en);

  function snap() {
    if (snapped || !trick) return;
    playSfx('snap');
    setSnapped(true);
    speak(trick.snapped_phrase, 'npc_male_thorsten', 0.88);
  }

  return (
    <>
      <h1>{snapped ? 'Now, which sentence sounds natural?' : 'Tap the pieces to snap them together'}</h1>
      <button type="button" className={`snap ${snapped ? 'is-snapped' : ''}`} onClick={snap} aria-label={snapped ? trick.snapped_phrase : `Snap together: ${pieces.join(' and ')}`}>
        {snapped
          ? <span className="piece piece-whole"><span lang="de">{trick.snapped_phrase}</span><small>{trick.snapped_phrase_en}</small></span>
          : pieces.map((p, i) => <span key={p} className={`piece piece-${i}`}><German text={p} /><small>{pieces.length === english.length ? english[i] : i === 0 ? trick.trigger_phrase_en : ''}</small></span>)}
      </button>
      {snapped && (
        <>
          <p className="lead"><Icon name="bulb" /> {cleanTip(trick.learner_analogy_en)}</p>
          <Choices options={options} picked={picked} answer={trick.good_example_de} onPick={(opt) => {
            setPicked(opt);
            const ok = opt === trick.good_example_de;
            if (ok) speak(trick.good_example_de, 'npc_male_thorsten', 0.92);
            report(ok
              ? { ok, title: 'Nice ear!', note: cleanTip(trick.trick_explanation_en), de: trick.good_example_de, en: trick.good_example_en }
              : { ok, title: 'Listen again', note: cleanTip(trick.trick_explanation_en) });
          }} />
        </>
      )}
    </>
  );
}

export function BlunderStep({ mission, index, ready }: StepProps) {
  const { speak, speaking } = useApp();
  const blunder = mission.playground.blunder_previews[index];
  const [tried, setTried] = useState(false);
  if (!blunder) return null;
  return (
    <>
      <h1>What not to say. Try it, it’s safe here!</h1>
      <div className="blunder">
        <Character name={mission.npc_name} gender={mission.npc_gender} mood={tried ? 'offended' : 'neutral'} talking={speaking === blunder.npc_reaction_de.trim()} disc className={tried ? 'shake' : ''} />
        <div className="bubble bubble-left" aria-live="polite">
          {tried ? <><German text={blunder.npc_reaction_de} /> <Speak text={blunder.npc_reaction_de} voice={voiceOf(mission)} /><small>{blunder.npc_reaction_en}</small></> : <span className="muted">Waiting to hear from you…</span>}
        </div>
      </div>
      {!tried ? (
        <button type="button" className="btn btn-coral btn-big" onClick={() => { setTried(true); playSfx('wrong'); speak(blunder.npc_reaction_de, voiceOf(mission)); ready(); }}>
          <span>Say: <span lang="de">“{blunder.wrong_de}”</span><small>{blunder.wrong_en}</small></span>
        </button>
      ) : (
        <div className="versus">
          <div className="versus-bad"><Icon name="x" /><div><German text={blunder.wrong_de} /><small>{blunder.wrong_en}</small></div></div>
          <div className="versus-good"><Icon name="check" /><div><German text={blunder.right_de} /><small>{blunder.right_en}</small></div><Speak text={blunder.right_de} voice="learner_de" /></div>
          <p>{blunder.explanation_en}</p>
        </div>
      )}
    </>
  );
}

const fillSlot = (template: string, slot: string): string => {
  if (template.includes('{slot}')) return template.replace('{slot}', slot);
  if (template.includes('___')) return template.replace('___', slot);
  if (/\[[^\]]+\]/.test(template)) return template.replace(/\[[^\]]+\]/, slot);
  return `${template} ${slot}`;
};

export function SlotsStep({ mission, index, ready }: StepProps) {
  const { speak } = useApp();
  const bp = mission.playground.sentence_blueprints[index];
  const [at, setAt] = useState(0);
  if (!bp) return null;
  const slot = bp.slot_options[at] ?? '';
  const slotEn = bp.slot_options_en[at] ?? '';
  const sentence = fillSlot(bp.template_de, slot);
  const [before = '', after = ''] = fillSlot(bp.template_de, '\u0000').split('\u0000');
  return (
    <>
      <h1>One sentence, many uses. Swap the word.</h1>
      <p className="lead">{bp.label_en}</p>
      <div className="slot-sentence">
        <span lang="de">{before}<span key={slot} className="slot">{slot}</span>{after}</span> <Speak text={sentence} voice="learner_de" />
        <small>{bp.template_en ? fillSlot(bp.template_en, slotEn) : bp.example_en}</small>
      </div>
      <div className="chips center">
        {bp.slot_options.map((opt, i) => (
          <button key={opt} type="button" className={`tile ${i === at ? 'is-on' : ''}`} aria-pressed={i === at}
            onClick={() => { playSfx('snap'); setAt(i); speak(fillSlot(bp.template_de, opt), 'learner_de', 0.9); ready(); }}><span lang="de">{opt}</span><small>{bp.slot_options_en[i]}</small></button>
        ))}
      </div>
    </>
  );
}

/** Put the chunks in order. */
export function BuildStep({ mission, index, report }: StepProps) {
  const { speak } = useApp();
  const ex = mission.playground.lego_exercises[index];
  const tiles = useMemo(() => {
    if (!ex) return [];
    const mixed = seededShuffle(ex.ordered_chunks.map((text, i) => ({ text, en: ex.ordered_chunks_en[i] ?? '', i })), `${mission.mission_id}lego${index}`);
    return mixed.every((t, i) => t.i === i) ? [...mixed].reverse() : mixed;
  }, [ex, mission.mission_id, index]);
  const [order, setOrder] = useState<number[]>([]);
  if (!ex) return null;

  function place(i: number) {
    if (!ex) return;
    playSfx('snap');
    const next = [...order, i];
    setOrder(next);
    if (next.length < tiles.length) return;
    const built = next.map((n) => tiles[n]?.text ?? '').join(' ');
    const ok = normalizeGerman(built) === normalizeGerman(ex.target_sentence_de);
    if (ok) speak(ex.target_sentence_de, 'learner_de', 0.92);
    report(ok
      ? { ok, title: 'Perfect order!', note: 'Say it out loud once more.', de: ex.target_sentence_de, en: ex.english_prompt }
      : { ok, title: 'Almost!', note: 'Tap a block to send it back, then try another order.' });
  }

  return (
    <>
      <h1>Build this sentence in German</h1>
      <p className="lead">“{ex.english_prompt}”</p>
      <div className="build-line" aria-label="Your sentence" aria-live="polite">
        {order.length === 0 && <span className="muted">Tap the blocks in order</span>}
        {order.map((n) => (
          <button key={n} type="button" className="tile is-placed" onClick={() => { playSfx('tap'); setOrder((o) => o.filter((x) => x !== n)); }}><span lang="de">{tiles[n]?.text}</span><small>{tiles[n]?.en}</small></button>
        ))}
      </div>
      <div className="chips center">
        {tiles.map((t, i) => <button key={t.i} type="button" className="tile" disabled={order.includes(i)} onClick={() => place(i)}><span lang="de">{t.text}</span><small>{t.en}</small></button>)}
      </div>
      {order.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => setOrder([])}><Icon name="redo" /> Start over</button>}
    </>
  );
}

export function FreehandStep({ mission, index, report }: StepProps) {
  const { speak } = useApp();
  const ex = mission.playground.lego_exercises[index];
  const [text, setText] = useState('');
  const [peek, setPeek] = useState(false);
  if (!ex) return null;

  function check() {
    if (!ex || !text.trim()) return;
    const ok = normalizeGerman(text) === normalizeGerman(ex.target_sentence_de);
    if (ok) speak(ex.target_sentence_de, 'learner_de', 0.92);
    report(ok
      ? { ok, title: 'From memory. Wow!', note: 'Say it out loud once more.', de: ex.target_sentence_de, en: ex.english_prompt }
      : { ok, title: 'So close', note: 'Compare it with the answer and fix the difference.', de: ex.target_sentence_de, en: ex.english_prompt });
  }

  return (
    <>
      <h1>Now type it from memory</h1>
      <p className="lead">“{ex.english_prompt}”</p>
      <form className="type-box" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <textarea lang="de" rows={2} value={text} aria-label="Your German sentence" placeholder="Auf Deutsch…" autoCapitalize="sentences" autoCorrect="off" spellCheck={false}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(); } }} />
        <UmlautKeys onKey={(k) => setText((t) => t + k)} />
        <div className="row">
          <button type="submit" className="btn btn-sky" disabled={!text.trim()}>Check</button>
          <button type="button" className="btn btn-quiet" onClick={() => setPeek((p) => !p)}><Icon name="eye" /> {peek ? 'Hide' : 'Peek'}</button>
        </div>
      </form>
      {peek && <div className="example"><div><German text={ex.target_sentence_de} /><small>{ex.english_prompt}</small></div></div>}
    </>
  );
}

export function UmlautKeys({ onKey }: { onKey: (key: string) => void }) {
  return (
    <div className="umlauts" role="group" aria-label="German letters">
      {['ä', 'ö', 'ü', 'ß'].map((k) => <button key={k} type="button" onClick={() => onKey(k)}>{k}</button>)}
    </div>
  );
}

/** Save up to three lines to use as a cheat sheet in the live conversation. */
export function PocketStep({ mission }: StepProps) {
  const { toast } = useApp();
  const pg = mission.playground;
  const [notes, setNotes] = usePersisted<string[]>(pocketKey(mission), []);
  const lines = [...new Set([
    ...pg.shadowing_sentences_de,
    ...pg.word_cards.map((w) => w.context_sentence_de),
    ...pg.blunder_previews.map((b) => b.right_de),
  ])].slice(0, 6);

  function toggle(line: string) {
    if (notes.includes(line)) setNotes(notes.filter((n) => n !== line));
    else if (notes.length >= pg.max_pocket_notes) toast(`Your pocket holds ${pg.max_pocket_notes} notes. Take one out first.`);
    else { playSfx('pop'); setNotes([...notes, line]); }
  }

  return (
    <>
      <h1>Pack your pocket</h1>
      <p className="lead">Pick up to {pg.max_pocket_notes} lines to keep on your phone during the conversation.</p>
      <div className="pocket">
        {lines.map((line) => {
          const on = notes.includes(line);
          return (
            <div key={line} className={`pocket-row ${on ? 'is-on' : ''}`}>
              <Speak text={line} voice="learner_de" />
              <div><German text={line} /><small>{translationFor(mission, line)}</small></div>
              <button type="button" className={`btn ${on ? 'btn-leaf' : 'btn-white'}`} aria-pressed={on} onClick={() => toggle(line)}><Icon name={on ? 'check' : 'pin'} /> {on ? 'Packed' : 'Pack'}</button>
            </div>
          );
        })}
      </div>
      <p className="muted center">{notes.length} of {pg.max_pocket_notes} packed</p>
    </>
  );
}
