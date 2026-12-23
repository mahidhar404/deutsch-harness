/** Pick which AI plays the characters, judges your German and creates missions. */

import { useEffect, useState } from 'react';
import { api, type AiChoices } from '../lib/api';
import { useApp } from '../lib/app';

export function AiSwitch() {
  const { toast } = useApp();
  const [ai, setAi] = useState<AiChoices | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.getAi().then(setAi).catch(() => undefined); }, []);

  async function choose(id: string, name: string) {
    if (busy || id === ai?.active) return;
    setBusy(true);
    try {
      setAi(await api.chooseAi(id));
      toast(`${name} now plays your missions.`);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'No connection.');
    } finally {
      setBusy(false);
    }
  }

  if (!ai) return null;
  if (ai.choices.length === 0) return <span className="stat" title="Characters use their written lines until an AI key is connected">No AI connected</span>;
  return (
    <div className="segmented ai-switch" role="group" aria-label="AI for your missions">
      {ai.choices.map((c) => <button key={c.id} type="button" aria-pressed={c.id === ai.active} disabled={busy} onClick={() => void choose(c.id, c.name)}>{c.name}</button>)}
    </div>
  );
}
