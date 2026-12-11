import styles from './page.module.css';

export default function SoundButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button className={styles.themeButton} type="button" onClick={onToggle} aria-label="Zvok igre"
      aria-pressed={!muted} title={muted ? 'Vklopi zvok' : 'Izklopi zvok'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 9h4l5-4v14l-5-4H3z" />
        {muted ? <path d="m16 10 5 5m0-5-5 5" /> : <path d="M16 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13" />}
      </svg>
    </button>
  );
}
