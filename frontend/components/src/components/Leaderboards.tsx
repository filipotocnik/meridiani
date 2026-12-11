import FloatingPanel from './FloatingPanel';
import LeaderboardEntries from './LeaderboardEntries';
import LeaderboardHeader from './LeaderboardHeader';
import LeaderboardTabs from './LeaderboardTabs';
import type { LeaderboardsProps } from './leaderboardTypes';
import styles from './Leaderboards.module.css';

export type {
  LeaderboardContent,
  LeaderboardEntry,
  LeaderboardNotice,
  LeaderboardScopes,
  LeaderboardTab,
  LeaderboardsProps,
} from './leaderboardTypes';

const Leaderboards = ({
  className = '',
  entries,
  currentPlayerName,
  content,
  tabs,
  activeTabId,
  onTabChange,
  isLoading = false,
  loadingLabel = 'Loading leaderboard…',
  scopes,
  notice,
}: LeaderboardsProps) => {
  const hasTabs = tabs !== undefined && tabs.length > 0;

  return (
    <FloatingPanel position="top-right" mobilePosition="bottom-right" size="wide">
      <section className={`${styles.leaderboard} ${className}`}>
        <LeaderboardHeader
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
          periodLabel={content.periodLabel}
        />
        {scopes && (
          <div className={styles.scopeBar}>
            <div className={styles.scopes} role="group" aria-label={scopes.label}>
              {scopes.options.map((option) => (
                <button
                  aria-pressed={option.id === scopes.activeId}
                  className={styles.scope}
                  key={option.id}
                  onClick={() => scopes.onChange(option.id)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {hasTabs && onTabChange && activeTabId !== undefined && (
          <LeaderboardTabs
            tabs={tabs}
            activeTabId={activeTabId}
            label={content.tabsLabel ?? 'Leaderboard categories'}
            onTabChange={onTabChange}
          />
        )}
        <div aria-busy={isLoading} className={styles.panel}>
          <LeaderboardEntries
            entries={entries}
            currentPlayerName={currentPlayerName}
            content={content}
            isLoading={isLoading}
            loadingLabel={loadingLabel}
          />
        </div>
        {notice && (
          <div className={styles.notice}>
            <p>{notice.text}</p>
            {notice.actionLabel && notice.onAction && (
              <button className={styles.noticeAction} onClick={notice.onAction} type="button">
                {notice.actionLabel}
              </button>
            )}
          </div>
        )}
      </section>
    </FloatingPanel>
  );
};

export default Leaderboards;
