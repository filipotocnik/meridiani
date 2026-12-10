import type { MapRegion } from '@meridiani/components';
import type { LngLat } from '@/api/types';

export const gameText = {
  metadata: {
    title: 'Meridiani | Razišči svet',
    description: 'Razišči svet z interaktivnimi kvizi na zemljevidu.',
  },
  regions: {
    europe: 'Evropa',
    africa: 'Afrika',
    asia: 'Azija',
    north_america: 'Severna Amerika',
    south_america: 'Južna Amerika',
    oceania: 'Oceanija',
    antarctica: 'Antarktika',
  } satisfies Record<MapRegion, string>,
  modes: {
    capitalCities: { name: 'Glavna mesta', description: 'Označi mesto na zemljevidu.' },
    countriesAndRegions: { name: 'Države in regije', description: 'Izberi pravi obris.' },
    guessCountry: { name: 'Ugotovi državo', description: 'Po obrisu prepoznaj označeno državo.' },
    landforms: { name: 'Relief', description: 'Poišči gorstva, nižine in vrhove.' },
    seas: { name: 'Morja', description: 'Označi morje, zaliv ali ožino.' },
    lakes: { name: 'Jezera', description: 'Poišči jezero.' },
    rivers: { name: 'Reke', description: 'Označi točko na reki.' },
  },
  leaderboard: {
    tabsLabel: 'Igra', loadingState: 'Nalaganje rezultatov …',
    eyebrow: '', title: 'Tedenska lestvica', subtitle: 'Najboljši osebni rezultati zadnjih sedmih dni.',
    periodLabel: '', scoreNote: '', youLabel: 'ti', pointsLabel: 'Točke', playerLabel: 'Igralec',
    emptyState: 'Za to igro v zadnjih sedmih dneh še ni rezultatov.',
    currentPlayerSummary: (rank: number) => `Tvoje mesto: ${rank}.`,
  },
  results: {
    heading: 'Igra zaključena!', earlyHeading: 'Povzetek igre',
    playedLabel: (played: number, total: number) => `Odigrana vprašanja: ${played} od ${total}`,
    scoreLabel: 'Točke', selectionLabel: 'Izbira', distanceLabel: 'Oddaljenost', factLabel: 'Ali veš?',
    correctLabel: 'Pravilno', partiallyCorrectLabel: 'Delno pravilno', incorrectLabel: 'Napačno', skippedLabel: 'Preskočeno',
    answersHeading: 'Pregled odgovorov',
    correctAnswerLabel: (answer: string) => `Rešitev: ${answer}`, correctCountLabel: 'Pravilni odgovori', replayLabel: 'Nova igra',
  },
  question: {
    label: (n: number, total: number) => `Vprašanje ${n} od ${total}`, skippedAnswer: 'Brez odgovora',
  },
  countryGuess: {
    prompt: 'Katera država je označena?', inputLabel: 'Ime države', placeholder: 'Vpiši ime države',
    wrongAnswer: 'To ni prava država. Poskusi znova ali izberi Preskoči.',
    practice: { name: 'Vadba', description: 'Brez časa in točk. Rezultat ne šteje za lestvico.' },
    competition: { name: 'Tekmovanje', description: 'Hitrejši pravilni odgovori prinesejo več točk. Za lestvico igraj s prijavo.' },
  },
  errors: {
    unknown: 'Poskusi znova.', loadMap: () => 'Zemljevida ni bilo mogoče naložiti.',
    leaderboardUnavailable: () => 'Lestvice ni bilo mogoče naložiti.',
    noQuestions: 'Za to igro še ni vprašanj. Izberi drugo.',
    loadQuestions: () => 'Vprašanj ni bilo mogoče naložiti. Poskusi znova.',
    checkAnswer: () => 'Odgovora ni bilo mogoče preveriti. Poskusi znova.',
    updateGame: () => 'Igre ni bilo mogoče posodobiti. Poskusi znova.',
    saveResult: () => 'Rezultata ni bilo mogoče shraniti na lestvico.',
  },
  auth: {
    eyebrow: 'MERIDIANI',
    openLabel: 'Prijava',
    logoutLabel: 'Odjava',
    closeLabel: 'Zapri',
    emailLabel: 'E-pošta',
    usernameLabel: 'Uporabniško ime',
    passwordLabel: 'Geslo',
    passwordHint: 'Vsaj 8 znakov',
    showPassword: 'Pokaži geslo',
    hidePassword: 'Skrij geslo',
    login: {
      title: 'Prijava',
      description: 'Vpiši e-pošto in geslo.',
      submit: 'Prijavi se',
      switchQuestion: 'Še nimaš računa?',
      switchAction: 'Ustvari ga',
    },
    register: {
      title: 'Nov račun',
      description: 'Igraj pod svojim uporabniškim imenom.',
      submit: 'Ustvari račun',
      switchQuestion: 'Že imaš račun?',
      switchAction: 'Prijavi se',
    },
    errors: {
      email: 'Vpiši veljaven e-poštni naslov.',
      username: 'Uporabniško ime ima od 3 do 50 znakov: črke, številke, pike, vezaje in podčrtaje.',
      passwordRequired: 'Vpiši geslo.',
      passwordLength: 'Geslo mora imeti od 8 do 128 znakov.',
      unavailable: 'Strežnik trenutno ni dosegljiv. Poskusi znova.',
    },
  },
} as const;

export const formatTime = (milliseconds: number) => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${Math.floor(totalSeconds / 60)}:${seconds}`;
};

const degrees = new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 2 });
export const formatCoordinates = ({ lng, lat }: LngLat) =>
  `${degrees.format(Math.abs(lat))}° ${lat < 0 ? 'J' : 'S'}, ${degrees.format(Math.abs(lng))}° ${lng < 0 ? 'Z' : 'V'}`;

export const formatDistance = (km: number) => km < 0.001 ? 'manj kot 1 m'
  : km < 1 ? `${Math.round(km * 1000)} m` : `${Math.round(km).toLocaleString('sl-SI')} km`;
