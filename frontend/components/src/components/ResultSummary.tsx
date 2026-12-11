import type { ReactNode } from 'react';
import AnswerOutcome from './AnswerOutcome';
import GameButton from './GameButton';
import styles from './ResultSummary.module.css';

import { resultLabelKey, type QuestionResult } from './answerFeedback';

export type ResultSummaryContent = {
  heading: ReactNode;
  playedLabel: (played: number, total: number) => ReactNode;
  scoreLabel: ReactNode;
  selectionLabel: ReactNode;
  distanceLabel: ReactNode;
  factLabel: ReactNode;
  correctLabel: ReactNode;
  partiallyCorrectLabel: ReactNode;
  incorrectLabel: ReactNode;
  // Potreben samo, ko je kakšno vprašanje preskočeno
  skippedLabel?: ReactNode;
  answersHeading: ReactNode;
  correctAnswerLabel: (answer: ReactNode) => ReactNode;
  correctCountLabel: ReactNode;
  replayLabel: ReactNode;
};

export type ResultSummaryProps = {
  points: number;
  correctAnswers: number;
  totalQuestions: number;
  maxPointsPerQuestion: number;
  questionResults: QuestionResult[];
  onReplay: () => void;
  content: ResultSummaryContent;
  stat?: { label: ReactNode; value: ReactNode };
  // Brez točk ostanejo samo pravilni in napačni odgovori
  showPoints?: boolean;
};

const ResultSummary = ({
  points,
  correctAnswers,
  totalQuestions,
  maxPointsPerQuestion,
  questionResults,
  onReplay,
  content,
  stat,
  showPoints = true,
}: ResultSummaryProps) => {
  const played = questionResults.length;
  const hasSeparateScore = showPoints && maxPointsPerQuestion > 1;
  return (
    <section className={styles.summary}>
      <header className={styles.heading}>
        {totalQuestions > 0 && played === totalQuestions && <svg className={styles.finish} aria-hidden="true" viewBox="0 0 132 36" fill="none">
          <path d="M5 26c12-12 21 9 34-1s22-9 30-3" stroke="#847bdc" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 6" />
          <circle cx="5" cy="26" r="3" fill="#ffb57d" />
          <path d="m75 30 4-25 23 4-9 5 7 7-23-4" fill="var(--lime)" stroke="var(--night)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <path d="m111 8 4-4m-2 12 7-1m-9 9 5 3" stroke="#796dd2" strokeWidth="3" strokeLinecap="round" />
        </svg>}
        <h2>{content.heading}</h2>
        <dl className={styles.tally}>
          <dt>{hasSeparateScore ? content.scoreLabel : content.correctCountLabel}</dt>
          <dd>{(hasSeparateScore ? points : correctAnswers).toLocaleString('sl-SI')}</dd>
        </dl>
        <div>
          <p>{content.playedLabel(played, totalQuestions)}</p>
          {(hasSeparateScore || stat) && <dl className={styles.details}>
            {hasSeparateScore && <div><dt>{content.correctCountLabel}</dt><dd>{correctAnswers}</dd></div>}
            {stat && <div><dt>{stat.label}</dt><dd>{stat.value}</dd></div>}
          </dl>}
        </div>
        <GameButton type="new-game" label={content.replayLabel} onClick={onReplay} />
      </header>
      {played > 0 && <section className={styles.review}>
        <h3>{content.answersHeading}</h3>
        <ol>{questionResults.map((result, index) => {
          const label = content[resultLabelKey(result)];
          return <li key={index} data-outcome={result.skipped ? 'skipped' : result.quality}>
            <details><summary>
              <span>{index + 1}. {result.prompt}</span>
              <AnswerOutcome result={result}>{label}</AnswerOutcome>
            </summary>
            {hasSeparateScore && <p>{content.scoreLabel}: {result.pointsEarned ?? (result.isCorrect ? maxPointsPerQuestion : 0)}</p>}
            {result.distanceLabel && <p>{content.distanceLabel}: {result.distanceLabel}</p>}
            {result.submittedAnswer && !result.skipped && <p>{content.selectionLabel}: {result.submittedAnswer}</p>}
            {result.correctAnswer && <p>{content.correctAnswerLabel(result.correctAnswer)}</p>}
            {result.fact && <p><b>{content.factLabel}</b> {result.fact}</p>}
            </details>
          </li>;
        })}</ol>
      </section>}
    </section>
  );
};
export default ResultSummary;
