import type { ReactNode } from 'react';

export type QuestionResult = {
  prompt: ReactNode;
  submittedAnswer: ReactNode;
  correctAnswer: ReactNode;
  isCorrect: boolean;
  pointsEarned?: number;
  quality: 'good' | 'medium' | 'bad';
  distanceLabel?: string;
  fact?: string;
  skipped?: boolean;
};

export function resultLabelKey(result: Pick<QuestionResult, 'skipped' | 'quality'>) {
  if (result.skipped) return 'skippedLabel';
  if (result.quality === 'good') return 'correctLabel';
  return result.quality === 'medium' ? 'partiallyCorrectLabel' : 'incorrectLabel';
}
