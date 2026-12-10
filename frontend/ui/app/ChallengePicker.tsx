import Image from 'next/image';
import { Card, type MapRegion } from '@meridiani/components';
import { QuestionType } from '@/api/types';
import { GAME_MODES, type GameMode } from './useGame';
import { gameText } from './gameText';
import styles from './page.module.css';

function availableModes(region: MapRegion) {
  if (region === 'africa') return GAME_MODES.filter(mode => mode.kind === 'map' && mode.type === QuestionType.COUNTRIES);
  return region === 'europe' ? GAME_MODES : [];
}

type PickerProps = {
  pickingRegion: boolean;
  region: MapRegion;
  guessMode: GameMode | null;
  busy: boolean;
  selectRegion: (region: MapRegion) => void;
  selectMode: (mode: GameMode, practice?: boolean) => void;
  selectGuessType: (mode: GameMode) => void;
};

export default function ChallengePicker({ pickingRegion, region, guessMode, busy, selectRegion, selectMode, selectGuessType }: PickerProps) {
  if (pickingRegion) {
    const regions = Object.keys(gameText.regions) as MapRegion[];
    const unavailable = regions.filter(id => !availableModes(id).length);
    return <>
      {regions.filter(id => availableModes(id).length).map(id => (
        <Card key={id} onClick={() => selectRegion(id)}>
          <Image src={`/regions/${id}.svg`} alt="" width={132} height={112} />
          <span><strong>{gameText.regions[id]}</strong><small>{id === 'africa' ? 'Države in regije' : `${availableModes(id).length} iger`}</small></span>
          <span className={styles.arrow} aria-hidden="true">→</span>
        </Card>
      ))}
      <p className={styles.unavailable}>Še brez vprašanj: {unavailable.map(id => gameText.regions[id]).join(', ')}.</p>
    </>;
  }
  return <div className={styles.modeGrid} aria-busy={busy}>
    {busy && <p role="status">Priprava igre …</p>}
    {guessMode ? [gameText.countryGuess.practice, gameText.countryGuess.competition].map((type, i) =>
      <Card key={type.name} disabled={busy} onClick={() => selectMode(guessMode, i === 0)}>
        <span><strong>{type.name}</strong><small>{type.description}</small></span><span className={styles.arrow} aria-hidden="true">→</span>
      </Card>
    ) : availableModes(region).map(mode =>
      <Card key={mode.id} disabled={busy} onClick={() => mode.kind === 'countryGuess' ? selectGuessType(mode) : selectMode(mode)}>
        <span><strong>{mode.name}</strong><small>{mode.description}</small></span><span className={styles.arrow} aria-hidden="true">→</span>
      </Card>
    )}
  </div>;
}
