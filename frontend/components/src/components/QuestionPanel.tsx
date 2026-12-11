import { type ReactNode, type Ref } from 'react';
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
  nextButtonRef?: Ref<HTMLButtonElement>;
  // Brez onSkip ni gumba za preskok
  onSkip?: () => void;
  skipLabel?: ReactNode;
};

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
  nextButtonRef,
  onSkip,
  skipLabel,
}: QuestionPanelProps) => {
  const isAnswerSubmitted = feedback !== undefined;

  return (
    <section className={styles.panel}>
      <div className={styles.prompt}>
        {questionLabel && <span className={styles.eyebrow}>{questionLabel}</span>}
        <h2 className={styles.question}>{question?.prompt}</h2>
      </div>
      <div className={styles.response}>
        {feedbackDetail}
        {isAnswerSubmitted ? (
          onNext && <GameButton ref={nextButtonRef} disabled={busy} type="next" onClick={onNext} label={nextLabel} />
        ) : (
          <div className={styles.actions}>
            <GameButton
              type="submit"
              disabled={busy || !selectedAnswer || !question}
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
      </div>
    </section>
  );
};

export default QuestionPanel;
