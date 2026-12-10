import { type ReactNode } from 'react';
import GameButton from './GameButton';
import styles from './QuestionPanel.module.css';

export type QuestionFeedback = 'correct' | 'incorrect' | 'close';

export type QuestionPanelQuestion = {
  prompt: ReactNode;
};

export type QuestionPanelProps = {
  question?: QuestionPanelQuestion;
  selectedAnswer?: string;
  onSubmit: (answer: string) => void;
  feedback?: QuestionFeedback;
  feedbackDetail?: ReactNode;
  busy?: boolean;
  onNext?: () => void;
  questionLabel?: ReactNode;
  submitLabel?: ReactNode;
  nextLabel?: ReactNode;
  // Brez onSkip ni gumba za preskok
  onSkip?: () => void;
  skipLabel?: ReactNode;
};

type QuestionContentProps = Pick<QuestionPanelProps, 'question' | 'questionLabel'> & {
  footer?: ReactNode;
};

const QuestionContent = ({ question, questionLabel, footer }: QuestionContentProps) => (
  <div className={styles.content}>
    <div className={styles.prompt}>
      {questionLabel && <span className={styles.eyebrow}>{questionLabel}</span>}
      <h2 className={styles.question}>{question?.prompt}</h2>
    </div>
    {footer}
  </div>
);

const QuestionPanel = ({
  question,
  selectedAnswer,
  onSubmit,
  feedback,
  feedbackDetail,
  busy,
  onNext,
  questionLabel,
  submitLabel,
  nextLabel,
  onSkip,
  skipLabel,
}: QuestionPanelProps) => {
  const isAnswerSubmitted = feedback !== undefined;

  return (
    <section className={styles.panel}>
      <QuestionContent question={question} questionLabel={questionLabel} footer={feedbackDetail} />
      {isAnswerSubmitted ? (
        onNext && <GameButton disabled={busy} type="next" onClick={onNext} label={nextLabel} />
      ) : (
        <div className={styles.actions}>
          <GameButton
            type="submit"
            disabled={!selectedAnswer || !question}
            onClick={() => question && selectedAnswer && onSubmit(selectedAnswer)}
            label={submitLabel}
          />
          {onSkip && (
            <button className={styles.skipButton} type="button" disabled={busy} onClick={onSkip}>
              {skipLabel}
            </button>
          )}
        </div>
      )}
    </section>
  );
};

export default QuestionPanel;
