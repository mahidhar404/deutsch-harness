/** Top-Bar 600-Mission Switcher & Campaign History Drawer (A1->C2 Core #1-50 + Revision #51-100). */

import { useEffect, useState } from 'react';
import {
  api,
  type CefrBand,
  type MissionHistorySummary,
  type MissionTrack,
} from '../lib/api';

const BANDS: readonly CefrBand[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

interface MissionSwitcherModalProps {
  currentMissionId: string;
  onSelectMission: (missionId: string) => void;
  onClose: () => void;
}

export function MissionSwitcherModal({
  currentMissionId,
  onSelectMission,
  onClose,
}: MissionSwitcherModalProps) {
  const [band, setBand] = useState<CefrBand>('A1');
  const [track, setTrack] = useState<MissionTrack>('core_sequential');
  const [rows, setRows] = useState<MissionHistorySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .listBandMissions(band, track)
      .then((res) => {
        if (active) setRows(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setRows([]);
          setLoadError(err instanceof Error ? err.message : 'Failed to load missions.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [band, track]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="600-Mission Campaign Switcher">
      <div className="modal-sheet">
        <div className="hud-header">
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>
              600-Mission Progressive Campaign (A1 → C2)
            </div>
            <h2 className="heading-md">Switch Unlocked Mission or Revisit Completed History</h2>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid var(--border-hairline)' }}>
          <div className="nav-pills">
            {BANDS.map((b) => (
              <button
                key={b}
                type="button"
                className={`btn ${band === b ? 'btn-focal' : ''}`}
                style={{ padding: '6px 12px' }}
                onClick={() => setBand(b)}
              >
                {b}
              </button>
            ))}
          </div>
          <div className="nav-pills">
            <button
              type="button"
              className={`btn ${track === 'core_sequential' ? 'btn-ghost-active' : ''}`}
              onClick={() => setTrack('core_sequential')}
            >
              Core #1–50
            </button>
            <button
              type="button"
              className={`btn ${track === 'revision' ? 'btn-ghost-active' : ''}`}
              onClick={() => setTrack('revision')}
            >
              Revision #51–100
            </button>
          </div>
        </div>

        <div className="panel-scroll" style={{ maxHeight: '60vh' }}>
          {loadError && (
            <div className="status-badge status-rose" style={{ borderRadius: 10, padding: '8px 12px' }}>
              ⚠ {loadError}
            </div>
          )}
          {loading ? (
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Loading {band} missions...
            </div>
          ) : (
            <div className="grid-2">
              {rows.map((row) => {
                const locked = row.status === 'locked';
                const isActive = row.mission_id === currentMissionId;
                return (
                  <button
                    key={row.mission_id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      onSelectMission(row.mission_id);
                      onClose();
                    }}
                    className={`btn ${isActive ? 'btn-ghost-active' : ''}`}
                    style={{
                      justifyContent: 'space-between',
                      textAlign: 'left',
                      padding: '12px 14px',
                      width: '100%',
                    }}
                  >
                    <div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--accent-solid)' }}>
                        {row.mission_id} {row.status === 'boss_exam' ? '· 👑 GOETHE BOSS EXAM' : ''}
                      </div>
                      <div className="german-text" style={{ fontSize: 13, marginTop: 2 }}>
                        {row.title}
                      </div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                        {row.completed_runs > 0 ? `Runs: ${row.completed_runs}` : 'Not played yet'}
                        {row.fsrs_recall_pct !== null ? ` · FSRS Recall: ${row.fsrs_recall_pct}%` : ''}
                      </div>
                    </div>
                    <span
                      className={`status-badge ${
                        row.status === 'completed'
                          ? 'status-green'
                          : row.status === 'boss_exam'
                            ? 'status-amber'
                            : row.status === 'unlocked'
                              ? 'status-neutral'
                              : 'status-rose'
                      }`}
                    >
                      {row.status === 'completed'
                        ? '✓ DONE'
                        : row.status === 'boss_exam'
                          ? 'BOSS'
                          : row.status === 'unlocked'
                            ? 'PLAY'
                            : '🔒'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
