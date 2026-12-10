import type { ReactNode } from 'react';
import type { QuestionResult } from './answerFeedback';
import styles from './AnswerOutcome.module.css';

export default function AnswerOutcome({ result, children }: { result: Pick<QuestionResult, 'quality' | 'skipped'>; children: ReactNode }) {
  const outcome = result.skipped ? 'skipped' : result.quality;
  const path = { good: 'm4 10 4 4 8-8', medium: 'M4 13h12M4 8h6', bad: 'm5 5 10 10M15 5 5 15', skipped: 'm4 10 10 0m-4-4 4 4-4 4' }[outcome];
  return <strong className={styles.label} data-outcome={outcome}>
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    {children}
  </strong>;
}
