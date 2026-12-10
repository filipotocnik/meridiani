import type { ReactNode } from 'react';
import type { LeaderboardContent, LeaderboardEntry } from './leaderboardTypes';
import styles from './Leaderboards.module.css';

type Props = { entries: LeaderboardEntry[]; currentPlayerName: string; content: LeaderboardContent; isLoading: boolean; loadingLabel: ReactNode };
export default function LeaderboardEntries({ entries, currentPlayerName, content, isLoading, loadingLabel }: Props) {
  if (isLoading || !entries.length) return <div className={styles.empty} role="status">{isLoading ? loadingLabel : content.emptyState}</div>;
  return <table className={styles.entries}>
    <thead><tr><th scope="col">{content.playerLabel}</th><th scope="col">{content.pointsLabel}</th></tr></thead>
    <tbody>{entries.map(entry =>
      <tr key={entry.name} data-rank={entry.rank}>
        <th scope="row"><span className={styles.rank}>{entry.rank}.</span>{' '}
          {entry.displayName ?? entry.name}{entry.name === currentPlayerName && ` (${content.youLabel})`}</th>
        <td>{entry.score.toLocaleString('sl-SI')}</td>
      </tr>
    )}</tbody>
  </table>;
}
