import LeaderboardEntries from './LeaderboardEntries';
import type { LeaderboardsProps } from './leaderboardTypes';
import styles from './Leaderboards.module.css';

export type { LeaderboardContent, LeaderboardEntry, LeaderboardTab, LeaderboardsProps } from './leaderboardTypes';

export default function Leaderboards({ entries, currentPlayerName, content, tabs, activeTabId, onTabChange,
  isLoading = false, loadingLabel, error }: LeaderboardsProps) {
  return <section className={styles.leaderboard}>
    <header><h2>{content.title}</h2><p>{content.subtitle}</p></header>
    {tabs && <label>{content.tabsLabel}
      <span className={styles.picker}>
        <select value={activeTabId} onChange={event => onTabChange(event.target.value)}>
          {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
        </select>
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 6 5 5 5-5" /></svg>
      </span>
    </label>}
    {error ? <p role="alert">{error}</p> : <LeaderboardEntries entries={entries} currentPlayerName={currentPlayerName} content={content}
      isLoading={isLoading} loadingLabel={loadingLabel} />}
  </section>;
}
