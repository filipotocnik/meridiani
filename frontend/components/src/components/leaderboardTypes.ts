import type { ReactNode } from 'react';

export type LeaderboardEntry = {
  name: string;
  displayName?: ReactNode;
  score: number;
  rank: number;
};

export type LeaderboardContent = {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle: ReactNode;
  periodLabel: ReactNode;
  scoreNote?: ReactNode;
  youLabel: ReactNode;
  playerLabel: ReactNode;
  pointsLabel: ReactNode;
  emptyState: ReactNode;
  currentPlayerSummary: (rank: number) => ReactNode;
  tabsLabel?: string;
};

export type LeaderboardTab = {
  id: string;
  label: ReactNode;
};

export type LeaderboardNotice = {
  text: ReactNode;
  actionLabel?: ReactNode;
  onAction?: () => void;
};

// Izbira, katere igralce lestvica prikaže, npr. razred ali vse
export type LeaderboardScopes = {
  label: string;
  options: readonly LeaderboardTab[];
  activeId: string;
  onChange: (id: string) => void;
};

type LeaderboardsBaseProps = {
  className?: string;
  entries: LeaderboardEntry[];
  currentPlayerName: string;
  content: LeaderboardContent;
  isLoading?: boolean;
  error?: string | null;
  loadingLabel?: ReactNode;
  scopes?: LeaderboardScopes;
  // Kartica pod lestvico, npr. poziv k prijavi
  notice?: LeaderboardNotice;
};

export type LeaderboardsProps = LeaderboardsBaseProps &
  (
    | {
        tabs: readonly LeaderboardTab[];
        activeTabId: string;
        onTabChange: (tabId: string) => void;
      }
    | {
        tabs?: never;
        activeTabId?: never;
        onTabChange?: never;
      }
  );
