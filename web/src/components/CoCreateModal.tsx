/** Co-Create Custom Story Mission Modal — Live LLM + 5-Check Eval Gate -> Top-50 Core Track. */

import { useState } from 'react';
import { api, type CefrBand, type CoCreateResponse } from '../lib/api';

const BANDS: readonly CefrBand[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

interface CoCreateModalProps {
  defaultBand: CefrBand;
  onMissionCreated: (missionId: string) => void;
  onClose: () => void;
}

export function CoCreateModal({
  defaultBand,
  onMissionCreated,
  onClose,
}: CoCreateModalProps) {
  const [pitch, setPitch] = useState('');
  const [cefr, setCefr] = useState<CefrBand>(defaultBand);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CoCreateResponse | null>(null);

  async function handleGenerate() {
    if (pitch.trim().length < 5 || loading) return;
    setLoading(true);
    setError(null);
    setCreated(null);
    try {
      const res = await api.coCreateMission(pitch.trim(), cefr);
      setCreated(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Co-Create failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Co-Create Custom German Story Mission"
    >
      <div className="modal-sheet" style={{ maxWidth: 660 }}>
        <div className="hud-header">
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>
              Co-Create Story Mission → Push to Band Top-50 Core Track
            </div>
            <h2 className="heading-md">Pitch Any Real-World German Scenario</h2>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Calls the live LLM router (Vertex AI Hydrogen → DeepSeek → Ollama), runs our deterministic
            5-check Pre-Publication Eval Gate, and publishes your custom mission into the next
            unviewed slot in your chosen CEFR band.
          </p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input-field"
              style={{ flex: '1 1 320px' }}
              placeholder="e.g., Registering my address at the Hamburg Bürgeramt, Ordering at a bakery..."
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleGenerate();
                }
              }}
            />
            <select
              aria-label="CEFR Level"
              className="input-field mono"
              style={{ width: 150 }}
              value={cefr}
              onChange={(e) => setCefr(e.target.value as CefrBand)}
            >
              {BANDS.map((b) => (
                <option key={b} value={b}>
                  Level: {b} (Core)
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Never overwrites viewed/frozen missions · Zero offline faking
            </span>
            <button
              type="button"
              className="btn btn-focal"
              disabled={loading || pitch.trim().length < 5}
              onClick={() => void handleGenerate()}
            >
              {loading ? 'Generating & Evaluating...' : '✨ Generate, Eval & Push to Top-50'}
            </button>
          </div>

          {error && (
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'rgba(251,113,133,0.12)',
                border: '1px solid rgba(251,113,133,0.4)',
                fontSize: 13,
                color: '#fda4af',
                lineHeight: 1.45,
              }}
            >
              <strong>Live LLM Gate:</strong> {error}
            </div>
          )}

          {created && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'rgba(52,211,153,0.1)',
                border: '1px solid rgba(52,211,153,0.4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="mono" style={{ fontSize: 11, color: 'var(--green)' }}>
                ✓ PASSED 5-CHECK EVAL GATE · PUBLISHED TO {created.mission_id} ({created.provider})
              </div>
              <div className="german-text" style={{ fontSize: 15, fontWeight: 700 }}>
                {created.title}
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                NPC: {created.npc_name} · Hash: {created.content_hash}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-focal"
                  onClick={() => {
                    onMissionCreated(created.mission_id);
                    onClose();
                  }}
                >
                  Open {created.mission_id} Now →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
