/** Turn a real situation into a mission. Needs a live AI connection on the server. */

import { useEffect, useState } from 'react';
import { api, type CefrBand, type CoCreateResponse } from '../lib/api';
import { BAND_INFO, BANDS, cleanTitle } from '../lib/content';
import { usePersisted } from '../lib/storage';
import { Character } from '../art/Characters';
import { Bruno } from '../art/Bruno';
import { Icon } from '../ui/Icon';
import { Modal, Notice } from '../ui/kit';

const STAGES = ['Thinking up the story and the people…', 'Choosing ten words and their pictures…', 'Writing tricks and practice sentences…', 'Adding German culture, a letter and a voice note…', 'Checking everything. Nearly there…'];
const STAGE_MS = 25000;
const EXAMPLES = ['Returning a broken phone to the shop', 'Asking a neighbour to water my plants', 'Ordering a birthday cake'];

interface CoCreateDialogProps {
  defaultBand: CefrBand;
  onCreated: (missionId: string) => void;
  onOpen: (missionId: string) => void;
  onClose: () => void;
}

export function CoCreateDialog({ defaultBand, onCreated, onOpen, onClose }: CoCreateDialogProps) {
  const [pitch, setPitch] = usePersisted('cocreate:pitch', '');
  const [band, setBand] = useState<CefrBand>(defaultBand);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<CoCreateResponse | null>(null);

  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setStage(0);
    const t = window.setInterval(() => setStage((n) => Math.min(n + 1, STAGES.length - 1)), STAGE_MS);
    return () => window.clearInterval(t);
  }, [busy]);

  async function create() {
    if (pitch.trim().length < 5 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.coCreateMission(pitch.trim(), band);
      setMade(res);
      setPitch('');
      onCreated(res.mission_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={made ? 'Your mission is ready!' : 'Make your own mission'} onClose={onClose}>
      {made ? (
        <div className="bonus">
          <Character name={made.npc_name} mood="sweet" disc className="step-avatar" />
          <h3>{cleanTitle(made.title)}</h3>
          <p>With {made.npc_name} · level {made.cefr} · {made.mission_id}</p>
          <button type="button" className="btn btn-sun btn-wide" onClick={() => onOpen(made.mission_id)}>Play it now <Icon name="arrow" /></button>
        </div>
      ) : (
        <form className="create" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <label htmlFor="pitch">What do you need German for?</label>
          <textarea id="pitch" rows={3} value={pitch} placeholder="Describe the situation in English" onChange={(e) => setPitch(e.target.value)} />
          <div className="chips">{EXAMPLES.map((x) => <button key={x} type="button" className="chip" onClick={() => setPitch(x)}>{x}</button>)}</div>
          <fieldset><legend>Level</legend>
            <div className="segmented segmented-wrap">{BANDS.map((b) => <button key={b} type="button" aria-pressed={b === band} title={BAND_INFO[b].name} onClick={() => setBand(b)}>{b}</button>)}</div>
          </fieldset>
          {busy && <div className="loading"><Bruno mood="think" /><p>{STAGES[stage]}</p></div>}
          {error && <Notice icon="x" tone="coral"><p role="alert"><b>No mission this time.</b> {error}</p></Notice>}
          <button type="submit" className="btn btn-sun btn-wide" disabled={busy || pitch.trim().length < 5}>{busy ? 'Creating…' : 'Create my mission'}</button>
          <p className="muted">{busy ? 'This takes a few minutes. You can close this window and keep learning. I’ll tell you when it’s ready.' : 'You get a full mission: story, ten words, tricks, conversation and finish. It appears on the map under My missions.'}</p>
        </form>
      )}
    </Modal>
  );
}
