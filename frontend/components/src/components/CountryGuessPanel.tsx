import { useState, type ReactNode, type Ref } from 'react';
import styles from './CountryGuessPanel.module.css';
import questionStyles from './QuestionPanel.module.css';

export type CountryGuessPanelProps = {
  prompt: ReactNode;
  questionLabel?: ReactNode;
  inputLabel: string;
  inputRef?: Ref<HTMLInputElement>;
  placeholder?: string;
  submitLabel?: ReactNode;
  skipLabel?: ReactNode;
  wrongAnswerMessage?: ReactNode;
  onSubmit: (answer: string) => Promise<boolean | undefined>;
  onSkip: () => void;
  busy?: boolean;
};

const CountryGuessPanel = ({ prompt, questionLabel, inputLabel, inputRef, placeholder, submitLabel, skipLabel, wrongAnswerMessage, onSubmit, onSkip, busy }: CountryGuessPanelProps) => {
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <section className={questionStyles.panel + ' ' + styles.panel}>
      <div className={questionStyles.prompt}>
        <span className={questionStyles.eyebrow}>{questionLabel}</span>
        <h2 className={questionStyles.question}>{prompt}</h2>
      </div>
      <form className={styles.form} onSubmit={async event => {
        event.preventDefault();
        if (answer.trim() && !busy) setWrong(await onSubmit(answer.trim()) === false);
      }}>
        <label htmlFor="guess-country">{inputLabel}</label>
        <input ref={inputRef} id="guess-country" placeholder={placeholder} value={answer} autoComplete="off" maxLength={100}
          spellCheck={false} readOnly={busy} aria-invalid={wrong} aria-describedby={wrong ? 'guess-error' : undefined}
          onChange={event => { setAnswer(event.target.value); setWrong(false); }} />
        {wrong && <p id="guess-error" role="status">{wrongAnswerMessage}</p>}
        <div><button className={styles.submit} disabled={busy || !answer.trim()}>{submitLabel}</button>
          <button type="button" className={questionStyles.skipButton} disabled={busy} onClick={onSkip}>{skipLabel}</button></div>
      </form>
    </section>
  );
};
export default CountryGuessPanel;
