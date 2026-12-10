'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import ChallengePicker from './ChallengePicker';
import type {
  WorldMapClickEvent,
  WorldMapDisplay,
  MapRegion,
  WorldMapRefHandle,
} from '@meridiani/components';
import {
  Modal,
  CountryGuessPanel,
  WorldMap,
  GameButton,
  QuestionPanel,
  ResultSummary,
  resultLabelKey,
  AnswerOutcome,
} from '@meridiani/components';
import type {
  ResultSummaryContent,
} from '@meridiani/components';
import { getMapGeoData } from '@/api/apiGeoService';
import { QuestionType, type MapGeoData } from '@/api/types';
import {
  checkCountryGuess,
  createCountryGuessGame,
  finishCountryGuessGame,
  pauseCountryGuessGame,
  resumeCountryGuessGame,
  skipCountry,
} from '@/api/apiCountryGuessService';
import { checkQuestionAnswer, getQuestionsForType, saveGameResult } from '@/api/apiQuestionsService';
import { formatCoordinates, formatDistance, formatTime, gameText } from './gameText';
import { GAME_MODES, type GameMode, type GamePhase, type QuestionResult, useGame } from './useGame';
import { useAuth } from './useAuth';
import { useTheme } from './useTheme';
import { areaName } from './areaSelection';
import AccountControls from './AccountControls';
import ScoreboardDialog, { Scoreboard } from './ScoreboardDialog';
import AuthDialog from './AuthDialog';
import ProfileDialog from './ProfileDialog';
import styles from './page.module.css';

import { LngLat as MapLngLat, Marker, setWorkerUrl } from 'maplibre-gl';
setWorkerUrl('maplibre-gl-worker.mjs');

const RESULT_SUMMARY_CONTENT: ResultSummaryContent = {
  ...gameText.results,
  correctAnswerLabel: (answer) => gameText.results.correctAnswerLabel(String(answer)),
};
const maxPointsPerQuestion = 1000;
const pointsPerCountryHit = 1;
// Najhitrejši pogodek v Ugotovi državo, točke računa strežnik
const maxPointsPerCountryGuess = 100;
const STOPWATCH_INTERVAL_MS = 100;
const DEFAULT_DISPLAY: WorldMapDisplay = { country: true, navigation: true };

const resultLabel = (result: QuestionResult) => gameText.results[resultLabelKey(result)];

function Game() {
  const [game, dispatch] = useGame();
  const [region, setRegion] = useState<MapRegion>('europe');
  const auth = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const boardProps = { user: auth.user, onLogin: () => { setBoardOpen(false); setIsAuthOpen(true); } };
  const mapRef = useRef<WorldMapRefHandle>(null);
  const selectedMarker = useRef<Marker | null>(null);
  const checkingAnswer = useRef(false);
  const modeRequestId = useRef(0);
  const answerRequestId = useRef(0);
  const [geojson, setGeojson] = useState<MapGeoData | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  // Način Ugotovi državo, za katerega igralec še izbira med vadbo in tekmovanjem
  const [countryGuessMode, setCountryGuessMode] = useState<GameMode | null>(null);
  const [leaderboardModeId, setLeaderboardModeId] = useState(GAME_MODES[0].id);
  const [mapError, setMapError] = useState<string | null>(null);
  const gameState = game.phase;
  const display = game.activeMode?.display ?? DEFAULT_DISPLAY;
  const currentQuestion = game.questions[game.questionIndex];
  const result = game.questionResults[game.questionIndex];
  const isAnswerSubmitted = result !== undefined;
  const feedback = !result ? undefined : result.isCorrect ? 'correct' : result.quality === 'medium' ? 'close' : 'incorrect';
  const isQuizComplete = game.phase === 'completed';
  const isLast = game.questionIndex === game.questions.length - 1;
  const isPaused = game.phase === 'paused';
  const isSelectingMode = game.phase === 'selectingMode';
  const isCountryGuess = game.activeMode?.kind === 'countryGuess';
  const isCountriesMode = game.activeMode?.kind === 'map' && game.activeMode.type === QuestionType.COUNTRIES;
  const timed = isCountryGuess && !game.isPractice;
  const isCountryGuessRunning = isCountryGuess && game.phase === 'started';
  const highlightedCountry =
    (isCountryGuessRunning || (isCountryGuess && isPaused)) && currentQuestion && 'mapName' in currentQuestion
      ? currentQuestion.mapName
      : null;
  useEffect(() => {
    (isQuizComplete ? resultRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [gameState, game.questionIndex, countryGuessMode, isAnswerSubmitted, isQuizComplete]);

  const clearMap = () => {
    selectedMarker.current = null;
    mapRef.current?.clear();
  };

  const resetGame = (phase: GamePhase) => {
    modeRequestId.current += 1;
    answerRequestId.current += 1;
    checkingAnswer.current = false;
    setBusy(false);
    setConfirmQuit(false);
    clearMap();
    dispatch({ type: 'reset', phase });
  };

  const openRegionPicker = () => {
    setCountryGuessMode(null);
    resetGame('selectingRegion');
  };

  const selectRegion = (id: MapRegion) => {
    setRegion(id);
    dispatch({ type: 'phase', phase: 'selectingMode' });
  };

  const backFromMode = () => {
    if (countryGuessMode) {
      setCountryGuessMode(null);
      resetGame('selectingMode');
      return;
    }
    openRegionPicker();
  };

  const togglePause = async (pausing: boolean) => {
    if (checkingAnswer.current || !game.countryGuessGameId) return;
    checkingAnswer.current = true;
    setBusy(true);
    try {
      if (pausing) await pauseCountryGuessGame(game.countryGuessGameId);
      else await resumeCountryGuessGame(game.countryGuessGameId);
      dispatch({ type: 'error', message: null });
      dispatch({ type: 'phase', phase: pausing ? 'paused' : 'started' });
      return true;
    } catch {
      dispatch({ type: 'error', message: gameText.errors.updateGame() });
    } finally {
      checkingAnswer.current = false;
      setBusy(false);
    }
  };

  const selectMode = async (mode: GameMode, isPractice = false) => {
    resetGame('selectingMode');
    const requestId = ++modeRequestId.current;
    dispatch({ type: 'loading', modeId: mode.id });
    try {
      const countryGuessGame = mode.kind === 'countryGuess' ? await createCountryGuessGame(isPractice, region) : null;
      const questions = mode.kind === 'countryGuess' ? (countryGuessGame?.questions ?? []) : await getQuestionsForType(mode.type, region);
      if (requestId !== modeRequestId.current) return;
      if (questions.length === 0) {
        dispatch({ type: 'error', message: gameText.errors.noQuestions });
        return;
      }
      setLeaderboardModeId(mode.id);
      dispatch({ type: 'modeLoaded', mode, questions, countryGuessGameId: countryGuessGame?.id, isPractice });
    } catch {
      if (requestId === modeRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.loadQuestions(),
        });
      }
    } finally {
      if (requestId === modeRequestId.current) {
        dispatch({ type: 'loading', modeId: null });
      }
    }
  };

  const selectMapLocation = (data: WorldMapClickEvent) => {
    if (game.phase !== 'started' || isCountryGuess || isAnswerSubmitted || checkingAnswer.current) {
      return;
    }
    const coordinates = { lng: data.lngLat.lng, lat: data.lngLat.lat };
    if (isCountriesMode) {
      const country = data.country;
      mapRef.current?.setSelectedCountries(country ? [country] : null);
      dispatch({ type: 'selectAnswer', country, coordinates: country ? coordinates : null, answer: country && geojson ? areaName(country, geojson) : null });
      return;
    }
    const answer = formatCoordinates(coordinates);
    if (selectedMarker.current) {
      mapRef.current?.remove(selectedMarker.current);
    }
    selectedMarker.current = mapRef.current?.addMarker(data.lngLat) ?? null;
    dispatch({ type: 'selectAnswer', coordinates, answer });
  };

  const submitAnswer = async (answer: string) => {
    if (
      game.phase !== 'started' ||
      !currentQuestion ||
      !game.selectedCoordinates ||
      !answer ||
      isAnswerSubmitted ||
      checkingAnswer.current
    ) {
      return;
    }

    checkingAnswer.current = true;
    setBusy(true);
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const result = await checkQuestionAnswer({
        questionId: currentQuestion.id,
        answer: game.selectedCoordinates,
        selectedCountry: game.selectedCountry ?? undefined,
      });
      if (requestId !== answerRequestId.current) return;

      const [lng, lat] = result.labelPoint.coordinates;
      const correctLocation = new MapLngLat(lng, lat);
      if (isCountriesMode) {
        mapRef.current?.setAnswerCountries(
          [result.name],
          result.correctness === 'no' ? { guess: game.selectedCoordinates, target: correctLocation } : undefined,
        );
      } else {
        mapRef.current?.showAnswerGeometry(result.correctAnswer, game.selectedCoordinates, correctLocation);
      }

      const questionResult: QuestionResult = {
        prompt: currentQuestion.prompt,
        fact: currentQuestion.fact,
        submittedAnswer: answer,
        correctAnswer: isCountriesMode && geojson ? areaName(result.name, geojson) : result.name,
        isCorrect: result.correctness === 'yes',
        pointsEarned: result.points,
        quality:
          result.correctness === 'yes'
            ? 'good'
            : result.correctness === 'partially'
              ? 'medium'
              : 'bad',
        distanceLabel: !isCountriesMode && result.distanceKm > 0 ? formatDistance(result.distanceKm) : undefined,
      };
      if (!isCountriesMode) {
        const label = [resultLabel(questionResult), questionResult.distanceLabel].filter(Boolean).join(' · ');
        mapRef.current?.addAnswerPopup(correctLocation, label);
      }
      dispatch({
        type: 'submitAnswer',
        result: questionResult,
      });
    } catch {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
        setBusy(false);
      }
    }
  };

  const skipQuestion = () => {
    if (game.phase !== 'started' || !currentQuestion || isAnswerSubmitted || checkingAnswer.current) {
      return;
    }
    if (selectedMarker.current) {
      mapRef.current?.remove(selectedMarker.current);
      selectedMarker.current = null;
    }
    dispatch({
      type: 'submitAnswer',
      result: {
        prompt: currentQuestion.prompt,
        fact: currentQuestion.fact,
        submittedAnswer: gameText.question.skippedAnswer,
        correctAnswer: '',
        isCorrect: false,
        pointsEarned: 0,
        quality: 'bad',
        skipped: true,
      },
    });
    clearMap();
  };

  const goToNextQuestion = () => {
    clearMap();
    if (game.questionIndex === game.questions.length - 1) {
      dispatch({ type: 'phase', phase: 'completed' });
      // Shrani se samo do konca odigrana igra na zemljevidu prijavljenega igralca
      const mode = game.activeMode;
      if (auth.user && mode?.kind === 'map') {
        const requestId = answerRequestId.current;
        void saveGameResult({
          gameModeId: mode.id,
          region,
          points: game.points,
          correctAnswers: game.correctAnswers,
          totalQuestions: game.questions.length,
        })
          .catch(() => {
            // Po novi igri napaka stare igre ni več pomembna
            if (requestId === answerRequestId.current) {
              dispatch({ type: 'error', message: gameText.errors.saveResult() });
            }
          });
      }
      return;
    }
    dispatch({ type: 'nextQuestion' });
  };

  const showCountryGuessResult = async (gameId: string, requestId: number) => {
    const result = await finishCountryGuessGame(gameId);
    if (requestId !== answerRequestId.current) return;
    dispatch({
      type: 'countryGuessFinished',
      hits: result.hits,
      points: result.points,
      elapsedMs: result.elapsedMs,
      questionResults: result.rounds.map((round) => ({
        prompt: gameText.countryGuess.prompt,
        submittedAnswer: round.submittedAnswer ?? gameText.question.skippedAnswer,
        correctAnswer: round.correctAnswer,
        isCorrect: round.isCorrect,
        pointsEarned: round.points,
        quality: round.isCorrect ? 'good' : 'bad',
        // Runda brez pravilnega odgovora se konča samo z Naprej
        skipped: !round.isCorrect,
      })),
    });
  };

  // Brez odgovora je to preskok države
  const answerCountryGuess = async (answer?: string) => {
    const gameId = game.countryGuessGameId;
    if (!isCountryGuessRunning || !gameId || !currentQuestion || isAnswerSubmitted || checkingAnswer.current) return;
    setBusy(true);

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const round = { gameId, questionId: currentQuestion.id };
      const result = answer ? await checkCountryGuess({ ...round, answer }) : await skipCountry(round);
      if (requestId !== answerRequestId.current) return;

      // Napačen poskus ne konča vprašanja; igralec lahko poskuša znova ali gre naprej
      if (answer && !result.isCorrect) {
        return false;
      }

      dispatch({
        type: 'submitAnswer',
        result: {
          prompt: currentQuestion.prompt,
          submittedAnswer: answer ?? gameText.question.skippedAnswer,
          skipped: !result.isCorrect,
          correctAnswer: result.correctAnswer ?? '',
          isCorrect: result.isCorrect,
          pointsEarned: result.pointsEarned,
          quality: result.isCorrect ? 'good' : 'bad',
        },
      });
      if (result.elapsedMs !== undefined) dispatch({ type: 'syncClock', elapsedMs: result.elapsedMs });
      return true;
    } catch {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
        setBusy(false);
      }
    }
  };

  const finishCountryGuess = async () => {
    const gameId = game.countryGuessGameId;
    if (!gameId || checkingAnswer.current) return;
    setBusy(true);

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      await showCountryGuessResult(gameId, requestId);
      setConfirmQuit(false);
    } catch {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.updateGame(),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
        setBusy(false);
      }
    }
  };

  useEffect(() => {
    if (!isCountryGuessRunning || !timed || isAnswerSubmitted) return;
    let lastTick = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      dispatch({ type: 'tick', milliseconds: now - lastTick });
      lastTick = now;
    }, STOPWATCH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isCountryGuessRunning, timed, isAnswerSubmitted, dispatch]);

  useEffect(() => {
    mapRef.current?.highlightCountry(highlightedCountry);
  }, [highlightedCountry]);

  useEffect(() => {
    const controller = new AbortController();
    void getMapGeoData(controller.signal)
      .then((mapData) => {
        if (!controller.signal.aborted) {
          setGeojson(mapData);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMapError(gameText.errors.loadMap());
        }
      });

    return () => controller.abort();
  }, []);

  const advance = async () => {
    if (busy) return;
    if (!isCountryGuess) return goToNextQuestion();
    if (isLast) return finishCountryGuess();
    if (!timed || await togglePause(false)) dispatch({ type: 'nextQuestion' });
  };

  const quit = () => {
    if (isCountryGuess) return void finishCountryGuess();
    clearMap();
    setConfirmQuit(false);
    dispatch({ type: 'phase', phase: 'completed' });
  };

  const playing = gameState === 'started' || isPaused;
  const goHome = async () => {
    if (busy) return;
    if (playing && game.countryGuessGameId) {
      setBusy(true);
      try {
        await finishCountryGuessGame(game.countryGuessGameId);
      } catch {
        dispatch({ type: 'error', message: gameText.errors.updateGame() });
        setBusy(false);
        return;
      }
    }
    setCountryGuessMode(null);
    resetGame('ready');
  };
  const pickingRegion = gameState === 'selectingRegion';
  const picking = pickingRegion || isSelectingMode;
  const nextLabel = isLast ? 'Poglej rezultat' : 'Naslednje vprašanje';
  const played = game.questionResults.length;
  const resultHeading = played === game.questions.length ? gameText.results.heading : gameText.results.earlyHeading;
  const questionLabel = gameText.question.label(game.questionIndex + 1, game.questions.length);
  const title = pickingRegion ? 'Izberi regijo' : countryGuessMode ? 'Vadba ali tekmovanje?' : 'Izberi igro';
  const gameError = game.error && <p className={styles.error} role="alert">{game.error}</p>;
  const feedbackDetail = result ? (
    <div className={styles.feedback} role="status" data-outcome={result.skipped ? 'skipped' : result.quality}>
      <div>
        <AnswerOutcome result={result}>{resultLabel(result)}</AnswerOutcome>
        {result.correctAnswer && <p className={styles.solution}>{gameText.results.correctAnswerLabel(result.correctAnswer)}</p>}
        {isCountriesMode && !result.skipped && !result.isCorrect && <p>Izbira: {result.submittedAnswer}</p>}
        {result.distanceLabel && <p>Oddaljenost: {result.distanceLabel}</p>}
      </div>
      {result.fact && <aside className={styles.fact}><b>{gameText.results.factLabel}</b> {result.fact}</aside>}
    </div>
  ) : null;

  return (
    <main className={styles.shell}>
      <header className={styles.top}>
        <button type="button" className={styles.identity} onClick={goHome} disabled={busy} aria-label="Meridiani – na začetek">
          <Image src="/icon.svg" width={32} height={32} alt="" unoptimized />
          <span>Meridiani</span>
        </button>
        {playing ? <>
          <h1 className={styles.gameName} tabIndex={-1} ref={headingRef}>{gameText.regions[region]} / {game.activeMode?.name}{isCountryGuess && (game.isPractice ? ' / Vadba' : ' / Tekmovanje')}</h1>
          <div className={styles.tools}>
            <span className={styles.score}>{game.isPractice ? 'Zadetki' : 'Točke'} <b>{(game.isPractice ? game.correctAnswers : game.points).toLocaleString('sl-SI')}</b></span>
            {timed && <span role="timer" aria-label="Čas igre">Čas {formatTime(game.elapsedMs)}</span>}
            {!(isLast && isAnswerSubmitted) && <button className={styles.navButton} disabled={busy}
              onClick={() => timed && !isAnswerSubmitted ? void togglePause(true) : setConfirmQuit(true)}>
              {timed && !isAnswerSubmitted ? 'Premor' : 'Končaj igro'}
            </button>}
          </div>
        </> : <nav className={styles.tools} aria-label="Glavni meni">
          <button className={styles.themeButton} type="button" onClick={toggleTheme} title={theme === 'dark' ? 'Svetli način' : 'Temni način'} aria-label={theme === 'dark' ? 'Svetli način' : 'Temni način'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">{theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" /></> : <path d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z" />}</svg>
          </button>
          <button className={styles.navButton} onClick={() => setIsHelpOpen(true)}>Kako igrati</button>
          {gameState !== 'ready' && <button className={styles.navButton} onClick={() => setBoardOpen(true)}>Lestvica</button>}
          <AccountControls user={auth.user} onLogin={() => setIsAuthOpen(true)} onLogout={auth.logout} onProfile={() => setIsProfileOpen(true)} />
        </nav>}
      </header>

      <section className={styles.mapPage} aria-label="Zemljevid" data-paused={isPaused || undefined}>
        {geojson && <WorldMap ref={mapRef} geojson={geojson} region={region} theme={theme} display={display}
          style={{ width: '100%', height: '100%' }} onClick={selectMapLocation} onLoaded={() => { setIsMapLoaded(true); setMapError(null); }} onLoadError={() => setMapError(gameText.errors.loadMap())} />}
      </section>

      {gameState === 'ready' && <div className={styles.homeLayout}>
        <section className={styles.home}>
        <svg className={styles.route} aria-hidden="true" viewBox="0 0 320 92" fill="none">
          <path d="M-10 70C34 17 68 90 104 54s68-34 90-18 65 21 86-6" stroke="currentColor" strokeWidth="4" strokeDasharray="4 9" strokeLinecap="round"/>
          <circle cx="106" cy="52" r="7" fill="#ffb57d"/><path d="M282 7a14 14 0 0 0-14 14c0 9 14 22 14 22s14-13 14-22a14 14 0 0 0-14-14Z" fill="#cefc66"/><circle cx="282" cy="20" r="5" fill="#292453"/>
        </svg>
        <h1 tabIndex={-1} ref={headingRef}>Kje na svetu?</h1>
        <p>Izberi igro in poišči odgovor na zemljevidu.</p>
        <GameButton type="start" label={isMapLoaded || mapError ? 'Igraj zdaj' : 'Nalaganje zemljevida …'} disabled={!isMapLoaded} onClick={openRegionPicker} />
        {mapError && <p className={styles.error} role="alert">{mapError} <button className={styles.secondary} onClick={() => location.reload()}>Poskusi znova</button></p>}
        </section>
        <aside className={styles.homeBoard} aria-label={gameText.leaderboard.title}>
          <Scoreboard {...boardProps} initialMode={leaderboardModeId} />
        </aside>
      </div>}

      {picking && <section className={styles.picker}>
        <div className={styles.pickerNav}>
          <button className={styles.link} disabled={game.loadingModeId !== null} onClick={pickingRegion ? () => resetGame('ready') : backFromMode}>← Nazaj</button>
          {isSelectingMode && <span>{gameText.regions[region]}{countryGuessMode && ' / ' + countryGuessMode.name}</span>}
        </div>
        <h1 className={styles.title} tabIndex={-1} ref={headingRef}>{title}</h1>
        <div className={styles.choices}><ChallengePicker pickingRegion={pickingRegion} region={region}
          guessMode={countryGuessMode} busy={game.loadingModeId !== null} selectRegion={selectRegion} selectMode={selectMode} selectGuessType={setCountryGuessMode} /></div>
        {gameError}
      </section>}

      {playing && currentQuestion && <section className={styles.dock} aria-label="Vprašanje in odgovor">
        <div className={styles.progress} aria-hidden="true"><i style={{width: `${100 * played / game.questions.length}%`}} /></div>
        <div className={styles.dockBody}>
          {isCountryGuess && !isAnswerSubmitted ? <CountryGuessPanel key={currentQuestion.id} prompt={currentQuestion.prompt}
            inputLabel={gameText.countryGuess.inputLabel} questionLabel={questionLabel} placeholder={gameText.countryGuess.placeholder}
            wrongAnswerMessage={gameText.countryGuess.wrongAnswer} submitLabel="Oddaj odgovor" skipLabel="Preskoči"
            onSubmit={answerCountryGuess} onSkip={() => void answerCountryGuess()} busy={busy} /> :
            <QuestionPanel question={currentQuestion} questionLabel={questionLabel} selectedAnswer={busy ? undefined : game.selectedAnswer ?? undefined}
              onSubmit={submitAnswer} feedback={feedback} feedbackDetail={feedbackDetail || <p className={styles.hint}>{game.selectedAnswer ? `Izbira: ${game.selectedAnswer}` : isCountriesMode ? 'Izberi obris na zemljevidu.' : 'Na zemljevidu označi svojo izbiro.'}</p>}
              busy={busy} onNext={advance} onSkip={skipQuestion} skipLabel="Preskoči" submitLabel={busy ? 'Preverjanje …' : 'Oddaj odgovor'} nextLabel={nextLabel} />}
          {!confirmQuit && !isPaused && gameError}
        </div>
      </section>}

      <Modal isOpen={isHelpOpen} label="Kako igrati" onCancel={() => setIsHelpOpen(false)}>
        <h2 className={styles.dialogTitle}>Kako igrati</h2>
        <ol className={styles.steps}><li>Izberi regijo in igro. Za igro ne potrebuješ računa.</li>
          <li>Preberi vprašanje, približaj zemljevid in označi odgovor. S tipkovnico premikaš zemljevid s puščicami, spreminjaš povečavo s + in −, sredino pa izbereš z Enter. Izbiro lahko spremeniš, dokler je ne oddaš.</li>
          <li>Preveri rešitev in preberi zanimivost. Pri igri Ugotovi državo namesto klika vpiši ime označene države.</li></ol>
        <button className={styles.secondary} onClick={() => setIsHelpOpen(false)}>Zapri navodila</button>
      </Modal>
      {boardOpen && <ScoreboardDialog {...boardProps} initialMode={leaderboardModeId} onClose={() => setBoardOpen(false)} />}
      {isProfileOpen && auth.user && <ProfileDialog user={auth.user} onClose={() => setIsProfileOpen(false)}
        onSave={auth.updateProfile} onChangePassword={auth.changePassword}
        onDelete={async password => { await auth.deleteAccount(password); setIsProfileOpen(false); }}
        onLogout={() => { auth.logout(); setIsProfileOpen(false); }} />}
      {isAuthOpen && <AuthDialog onClose={() => setIsAuthOpen(false)} onLogin={auth.login} onRegister={auth.register} />}
      <Modal isOpen={playing && (confirmQuit || isPaused)} label={confirmQuit ? 'Končaš igro?' : 'Premor'}
        onCancel={() => { if (!busy) { if (confirmQuit) setConfirmQuit(false); else void togglePause(false); } }}>
        <h2 className={styles.dialogTitle}>{confirmQuit ? 'Končaš igro?' : 'Premor'}</h2>
        <p>{confirmQuit ? 'V rezultatu bodo le doslej odigrana vprašanja. Igre ne bo mogoče nadaljevati.' : 'Čas je ustavljen in premor ne vpliva na točke.'}</p>
        {gameError}
        <div className={styles.actions}>{confirmQuit ? <>
          <button className={styles.primary} disabled={busy} onClick={() => setConfirmQuit(false)}>{isPaused ? 'Nazaj na premor' : 'Nadaljuj igro'}</button>
          <button className={styles.secondary} disabled={busy} onClick={quit}>Končaj igro</button>
        </> : <>
          <button className={styles.primary} disabled={busy} onClick={() => void togglePause(false)}>Nadaljuj igro</button>
          <button className={styles.secondary} disabled={busy} onClick={() => setConfirmQuit(true)}>Končaj igro</button>
        </>}</div>
      </Modal>
      {isQuizComplete && <section ref={resultRef} tabIndex={-1} aria-label={resultHeading} className={styles.results}
        onKeyDown={event => { if (event.key === 'Escape') resetGame('ready'); }}>
        <ResultSummary points={game.points} correctAnswers={game.correctAnswers} totalQuestions={game.questions.length}
          maxPointsPerQuestion={isCountryGuess ? maxPointsPerCountryGuess : isCountriesMode ? pointsPerCountryHit : maxPointsPerQuestion}
          questionResults={game.questionResults} content={{ ...RESULT_SUMMARY_CONTENT, heading: resultHeading }} showPoints={!game.isPractice}
          stat={timed ? { label: 'Čas igre', value: formatTime(game.elapsedMs) } : undefined} onReplay={openRegionPicker} />
        {played < game.questions.length ? <p>Predčasno končana igra ne šteje za lestvico.</p> :
          game.isPractice ? <p>Vadba ne šteje za lestvico.</p> : !auth.user && <p>Za uvrstitev na lestvico se prijavi pred začetkom igre.</p>}
        {gameError}
        <button className={styles.link} onClick={() => resetGame('ready')}>Na začetek</button>
      </section>}
    </main>
  );
}

export default Game;
