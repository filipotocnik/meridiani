import { useEffect, useState } from 'react';
import { Leaderboards, Modal, type LeaderboardEntry } from '@meridiani/components';
import { getLeaderboard } from '@/api/apiQuestionsService';
import type { AuthUser, LeaderboardScope } from '@/api/types';
import AppLoadingSpinner from './AppLoadingSpinner';
import { GAME_MODES } from './useGame';
import { gameText } from './gameText';
import styles from './page.module.css';

const tabs = GAME_MODES.map(({ id, name }) => ({ id: String(id), label: name }));
const text = gameText.leaderboard;
const scopes = [{ id: 'class', label: text.classScope }, { id: 'all', label: text.allScope }];
type Props = { user: AuthUser | null; initialMode: number; onLogin: () => void };

export function Scoreboard({ user, initialMode, onLogin }: Props) {
  const [mode, setMode] = useState(initialMode);
  const [preferredScope, setScope] = useState<LeaderboardScope>('class');
  const [attempt, setAttempt] = useState(0);
  const hasClass = Boolean(user?.school && user.grade && user.classLetter);
  const scope = hasClass ? preferredScope : 'all';
  const key = JSON.stringify([mode, scope, user?.id, user?.school, user?.grade, user?.classLetter, attempt]);
  const [result, setResult] = useState<{ key: string; entries: LeaderboardEntry[] | null } | null>(null);
  useEffect(() => {
    let current = true;
    getLeaderboard(mode, scope)
      .then(entries => { if (current) setResult({ key, entries }); })
      .catch(() => { if (current) setResult({ key, entries: null }); });
    return () => { current = false; };
  }, [key, mode, scope]);
  const loaded = result?.key === key;
  const error = loaded && !result.entries;
  const content = scope === 'class' && user?.school && user.grade && user.classLetter
    ? { ...text, title: text.classTitle(user.grade, user.classLetter), subtitle: user.school }
    : text;
  return <>
    <Leaderboards entries={loaded ? result.entries ?? [] : []} currentPlayerName={user?.username ?? ''} content={content}
      tabs={tabs} activeTabId={String(mode)} onTabChange={id => setMode(Number(id))} isLoading={!loaded}
      scopes={hasClass ? { label: text.scopesLabel, options: scopes, activeId: scope,
        onChange: id => { if (id === 'all' || id === 'class') setScope(id); } } : undefined}
      notice={user ? undefined : { text: text.guestNotice, actionLabel: text.guestAction, onAction: onLogin }}
      error={error ? gameText.errors.leaderboardUnavailable() : null} loadingLabel={<AppLoadingSpinner label={text.loadingState} />} />
    {error && <button className={styles.link} onClick={() => setAttempt(n => n + 1)}>Poskusi znova</button>}
  </>;
}

export default function ScoreboardDialog({ onClose, ...props }: Props & { onClose: () => void }) {
  return <Modal isOpen label={text.title} onCancel={onClose}>
    <Scoreboard {...props} />
    <button className={styles.secondary} onClick={onClose}>Zapri lestvico</button>
  </Modal>;
}
