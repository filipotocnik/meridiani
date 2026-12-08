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
    capitalCities: {
      name: 'Glavna mesta',
      description: 'Razišči glavna mesta Evrope.',
      icon: '🏙️',
    },
    countriesAndRegions: {
      name: 'Države in regije',
      description: 'Odkrij države in njihove regije.',
      icon: '🗺️',
    },
    guessCountry: {
      name: 'Ugotovi državo',
      description: 'Na zemljevidu je označena država. Čim hitreje vpiši njeno ime.',
      icon: '⏱️',
    },
    landforms: {
      name: 'Relief',
      description: 'Poišči gorstva, nižine, polotoke in vulkane.',
      icon: '⛰️',
    },
    seas: {
      name: 'Morja',
      description: 'Poišči morja, zalive in ožine okoli Evrope.',
      icon: '🌊',
    },
    lakes: {
      name: 'Jezera',
      description: 'Poišči največja in najbolj znana evropska jezera.',
      icon: '💧',
    },
    rivers: {
      name: 'Reke',
      description: 'Poišči velike evropske reke.',
      icon: '🏞️',
    },
    startAction: 'Začni igrati',
    loadingAction: 'Nalaganje vprašanj…',
    actionArrow: '→',
  },
  leaderboard: {
    tabsLabel: 'Lestvice po načinu igre',
    loadingState: 'Nalaganje lestvice…',
    scopesLabel: 'Katere igralce prikaže lestvica',
    classScope: 'Moj razred',
    allScope: 'Vsi',
    guestNotice: 'Vpiši šolo in razred ter se pomeri s sošolci.',
    guestAction: 'Prijava',
    title: 'Vsi igralci',
    subtitle: 'Najboljši rezultati tega tedna',
    classTitle: (grade: number, classLetter: string) => `${grade}. ${classLetter}`,
    periodLabel: 'TEDENSKO',
    youLabel: 'TI',
    pointsLabel: 'točk',
    emptyState: 'Na lestvici še ni rezultatov. Bodi prvi, ki bo igral!',
    currentPlayerSummary: (rank: number) => `Trenutno si na ${rank}. mestu.`,
  },
  map: {
    loadingState: 'Nalaganje zemljevida…',
  },
  results: {
    heading: 'Konec igre',
    pointsLabel: (maximumPoints: number) => `od ${maximumPoints} točk`,
    resultMessage: (correctAnswers: number, totalQuestions: number, percentage: number) =>
      percentage === 100
        ? 'Odlično — pravilno si odgovoril na vsa vprašanja.'
        : `Pravilno si odgovoril na ${correctAnswers} od ${totalQuestions} vprašanj.`,
    correctLabel: 'Pravilno',
    partiallyCorrectLabel: 'Deloma',
    incorrectLabel: 'Napačno',
    skippedLabel: 'Preskočeno',
    reviewLabel: 'Pregled',
    answersHeading: 'Tvoji odgovori',
    questionLabel: (questionNumber: number) => `Vprašanje ${questionNumber}`,
    correctAnswerLabel: (answer: string) => `Odgovor: ${answer}`,
    pointsUnit: 'točk',
    replayLabel: 'Igraj znova',
  },
  playerName: 'Raziskovalec',
  playerPointsLabel: 'Točke',
  question: {
    label: (questionNumber: number, totalQuestions: number) => `Vprašanje ${questionNumber} od ${totalQuestions}`,
    selectedAnswerLabel: 'Izbrano:',
    correctAreaLabel: 'Pravilno:',
    checkingAnswerLabel: 'Preverjanje odgovora…',
    submitLabel: 'Oddaj odgovor',
    nextLabel: 'Naslednje vprašanje',
    skipLabel: 'Preskoči',
    skippedAnswer: 'Brez odgovora',
  },
  countryGuess: {
    label: (questionNumber: number, totalQuestions: number) => `Država ${questionNumber} od ${totalQuestions}`,
    prompt: 'Katera država je označena?',
    inputLabel: 'Ime označene države',
    placeholder: 'Vpiši ime države',
    skipLabel: 'Naprej',
    wrongAnswer: 'To ni prava država. Poskusi znova ali pojdi naprej.',
    previousCorrect: (country: string) => `Pravilno: ${country}`,
    previousSkipped: (country: string) => `Prejšnji odgovor: ${country}`,
    skippedAnswer: 'Brez odgovora',
    submittedAnswer: (answer: string) => `Tvoj odgovor: ${answer}`,
    timeLabel: 'Čas',
    correctAnswersLabel: 'Pravilni odgovori',
    chooseTypeTitle: 'Vadba ali tekmovanje?',
    chooseTypeDescription: 'Izberi, ali želiš vaditi ali tekmovati za mesto na lestvici.',
    practice: {
      name: 'Vadba',
      description: 'Igra brez merjenja časa in točk. Rezultat se ne shrani.',
      icon: '🎯',
    },
    competition: {
      name: 'Tekmovanje',
      description: 'Igra s časom in točkami. Rezultat gre na lestvico.',
      icon: '🏆',
    },
    results: {
      resultMessage: (correctAnswers: number, totalQuestions: number, percentage: number) =>
        percentage === 100
          ? 'Odlično — prepoznal si vse države.'
          : `Prepoznal si ${correctAnswers} od ${totalQuestions} držav.`,
    },
  },
  errors: {
    unknown: 'Prišlo je do napake. Poskusi znova.',
    loadMap: (error: string) =>
      `Zemljevida ni bilo mogoče naložiti. Osveži stran in poskusi znova. ${error}`,
    leaderboardUnavailable: (error: string) => `Lestvica trenutno ni na voljo. ${error}`,
    noQuestions: 'Za ta način igre še ni na voljo vprašanj.',
    loadQuestions: (error: string) => `Vprašanj ni bilo mogoče naložiti. ${error}`,
    checkAnswer: (error: string) => `Odgovora ni bilo mogoče preveriti. ${error}`,
    updateGame: (error: string) => `Igre ni bilo mogoče posodobiti. ${error}`,
    saveResult: (error: string) => `Rezultata ni bilo mogoče shraniti. ${error}`,
  },
  feedback: {
    correct: 'Pravilno!',
    partiallyCorrect: 'Skoraj — odgovor je delno pravilen.',
    correctLocation: (coordinates: string) => `Pravilna lokacija je ${coordinates}.`,
  },
  instructions: {
    backLabel: 'Nazaj',
    eyebrow: 'KAKO IGRATI',
    title: 'Razišči svet, vprašanje za vprašanjem.',
    description: 'Izberi izziv, poišči odgovor na zemljevidu in ga oddaj za točke.',
    steps: [
      {
        title: 'Izberi izziv.',
        description: 'Najprej izberi regijo, nato način igre.',
      },
      {
        title: 'Poišči odgovor.',
        description: 'Preberi vprašanje in na zemljevidu izberi kraj.',
      },
      {
        title: 'Oddaj odgovor in zbiraj točke.',
        description: 'Za pravilne odgovore na vprašanja v izbranem načinu igre osvoji točke.',
      },
    ],
  },
  controls: {
    pause: 'Začasno ustavi igro',
    stop: 'Končaj igro',
    back: 'Nazaj',
    pausedEyebrow: 'IGRA JE ZAČASNO USTAVLJENA',
    chooseRegionTitle: 'Izberi regijo',
    chooseRegionDescription: 'Kje želiš vaditi?',
    pausedTitle: 'Igra je začasno ustavljena',
    chooseModeTitle: 'Izberi način igre',
    pausedDescription: 'Nadaljuj trenutno igro ali začni novo.',
    chooseModeDescription: 'Izberi izziv za svoj krog.',
    noModes: 'Za to regijo še ni načinov igre.',
    resume: 'Nadaljuj igro',
    newGame: 'Začni novo igro',
  },
  auth: {
    eyebrow: 'MERIDIANI',
    openLabel: 'Prijava',
    logoutLabel: 'Odjava',
    closeLabel: 'Zapri',
    emailLabel: 'E-pošta',
    firstNameLabel: 'Ime',
    lastNameLabel: 'Priimek',
    usernameLabel: 'Uporabniško ime',
    usernameHint: 'Prikazano je na lestvicah namesto imena in priimka.',
    passwordLabel: 'Geslo',
    passwordHint: 'Vsaj 8 znakov',
    passwordConfirmLabel: 'Ponovi geslo',
    schoolClassLegend: 'Šola in razred (neobvezno)',
    schoolClassHint: 'Za razredno lestvico s sošolci vpiši vse tri podatke.',
    schoolLabel: 'Šola',
    schoolPlaceholder: 'npr. Gimnazija Ljubljana',
    gradeLabel: 'Letnik',
    gradeOption: (grade: string) => `${grade}. letnik`,
    classLetterLabel: 'Oddelek',
    emptyOption: '–',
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
      firstName: 'Vpiši ime.',
      lastName: 'Vpiši priimek.',
      username: 'Uporabniško ime ima od 3 do 50 znakov: črke, številke, pike, vezaje in podčrtaje.',
      passwordRequired: 'Vpiši geslo.',
      passwordLength: 'Geslo mora imeti od 8 do 128 znakov.',
      passwordConfirm: 'Gesli se ne ujemata.',
      school: 'Ime šole mora imeti od 2 do 150 znakov.',
      grade: 'Izberi letnik.',
      classLetter: 'Izberi oddelek.',
      unavailable: 'Strežnik trenutno ni dosegljiv. Poskusi znova.',
    },
  },
  footer: {
    name: 'Meridiani',
    description: 'Šolski projekt',
  },
} as const;

export const formatTime = (milliseconds: number) => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${Math.floor(totalSeconds / 60)}:${seconds}`;
};

export const formatCoordinates = ({ lng, lat }: LngLat) => `${lat.toFixed(2)}, ${lng.toFixed(2)}`;

export const formatPlaceName = (city: string | undefined, country: string | undefined, coordinates: LngLat) =>
  city && country ? `${city}, ${country}` : (country ?? formatCoordinates(coordinates));
