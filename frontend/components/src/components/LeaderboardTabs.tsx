import styles from './Leaderboards.module.css';
import type { LeaderboardTab } from './leaderboardTypes';

type LeaderboardTabsProps = {
  tabs: readonly LeaderboardTab[];
  activeTabId: string;
  label: string;
  onTabChange: (tabId: string) => void;
};

// Spustni seznam namesto zavihkov, ker se vsi načini ne vidijo v eni vrstici
const LeaderboardTabs = ({ tabs, activeTabId, label, onTabChange }: LeaderboardTabsProps) => (
  <div className={styles.tabs}>
    <select
      aria-label={label}
      className={styles.tabSelect}
      onChange={(event) => onTabChange(event.target.value)}
      value={activeTabId}
    >
      {tabs.map((tab) => (
        <option key={tab.id} value={tab.id}>
          {tab.label}
        </option>
      ))}
    </select>
  </div>
);

export default LeaderboardTabs;
