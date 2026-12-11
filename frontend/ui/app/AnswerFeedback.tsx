import { AnswerOutcome, resultLabelKey } from '@meridiani/components';
import type { QuestionResult } from './useGame';
import { gameText } from './gameText';
import styles from './AnswerFeedback.module.css';

export default function AnswerFeedback({ result, showSelection }: { result: QuestionResult; showSelection: boolean }) {
  const { results } = gameText;
  return <div className={styles.feedback} role="status">
    <p className={styles.headline}>
      <AnswerOutcome result={result}>{results[resultLabelKey(result)]}.</AnswerOutcome>
      {result.correctAnswer && <> {results.correctAnswerLabel(result.correctAnswer)}</>}
    </p>
    {showSelection && !result.skipped && !result.isCorrect && <p className={styles.detail}>{results.selectionLabel}: {result.submittedAnswer}</p>}
    {result.distanceLabel && <p className={styles.detail}>{results.distanceLabel}: {result.distanceLabel}</p>}
    {result.fact && <p className={styles.fact}><b>{results.factLabel}</b> {result.fact}</p>}
  </div>;
}
