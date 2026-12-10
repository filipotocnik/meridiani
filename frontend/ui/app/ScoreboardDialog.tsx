import { useEffect, useState } from 'react';
import { Leaderboards, Modal, type LeaderboardEntry } from '@meridiani/components';
import { getLeaderboard } from '@/api/apiQuestionsService';
import AppLoadingSpinner from './AppLoadingSpinner';
import { GAME_MODES } from './useGame';
import { gameText } from './gameText';
import styles from './page.module.css';

const tabs = GAME_MODES.map(({ id, name }) => ({ id: String(id), label: name }));

export function Scoreboard({ currentPlayer, initialMode }: { currentPlayer: string; initialMode: number }) {
  const [mode, setMode] = useState(initialMode);
  const [attempt, setAttempt] = useState(0);
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    getLeaderboard(mode)
      .then(rows => { if (current) setEntries(rows); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [mode, attempt]);

  const load = (id: number) => {
    setError(false);
    setEntries(null);
    setMode(id);
    setAttempt(n => n + 1);
  };

  return <>
    <Leaderboards entries={entries ?? []} currentPlayerName={currentPlayer} content={gameText.leaderboard}
      tabs={tabs} activeTabId={String(mode)} onTabChange={id => load(Number(id))} isLoading={!entries && !error}
      error={error ? gameText.errors.leaderboardUnavailable() : null} loadingLabel={<AppLoadingSpinner label={gameText.leaderboard.loadingState} />} />
    {error && <button className={styles.link} onClick={() => load(mode)}>Poskusi znova</button>}
  </>;
}

export default function ScoreboardDialog({ currentPlayer, initialMode, onClose }: {
  currentPlayer: string; initialMode: number; onClose: () => void;
}) {
  return <Modal isOpen label={gameText.leaderboard.title} onCancel={onClose}>
    <Scoreboard currentPlayer={currentPlayer} initialMode={initialMode} />
    <button className={styles.secondary} onClick={onClose}>Zapri lestvico</button>
  </Modal>;
}
