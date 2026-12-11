'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type {
  WorldMapClickEvent,
  WorldMapDisplay,
  MapRegion,
  WorldMapRefHandle,
  QuestionFeedback,
} from '@meridiani/components';
import {
  Card,
  CardsModal,
  CountryGuessPanel,
  WorldMap,
  FloatingPanel,
  GameButton,
  GameplayInstructions,
  Leaderboards,
  LoadingSpinner,
  Overlay,
  PlayerScore,
  QuestionPanel,
  ResultSummary,
} from '@meridiani/components';
import type {
  LeaderboardContent,
  LeaderboardEntry as ComponentLeaderboardEntry,
  ResultSummaryContent,
} from '@meridiani/components';
import { getMapGeoData, getPolarAreas } from '@/api/apiGeoService';
import { QuestionType, type LeaderboardScope, type MapGeoData } from '@/api/types';
import {
  checkCountryGuess,
  createCountryGuessGame,
  finishCountryGuessGame,
  pauseCountryGuessGame,
  resumeCountryGuessGame,
  skipCountry,
} from '@/api/apiCountryGuessService';
import { checkQuestionAnswer, getLeaderboard, getQuestionsForType, saveGameResult } from '@/api/apiQuestionsService';
import { formatPlaceName, formatTime, gameText } from './gameText';
import { GAME_MODES, type GameMode, type GamePhase, type QuestionResult, useGame } from './useGame';
import { useAuth } from './useAuth';
import { useTheme } from './useTheme';
import { areaName } from './areaSelection';
import AccountControls from './AccountControls';
import AppLoadingSpinner from './AppLoadingSpinner';
import AuthDialog from './AuthDialog';
import ProfileDialog from './ProfileDialog';
import PointsAward from './PointsAward';
import styles from './page.module.css';

import { LngLat as MapLngLat, Marker, setWorkerUrl } from 'maplibre-gl';
setWorkerUrl('maplibre-gl-worker.mjs');

const LEADERBOARD_CONTENT: LeaderboardContent = {
  ...gameText.leaderboard,
};
const LEADERBOARD_SCOPES = [
  { id: 'class', label: gameText.leaderboard.classScope },
  { id: 'all', label: gameText.leaderboard.allScope },
];

const RESULT_SUMMARY_CONTENT: ResultSummaryContent = {
  ...gameText.results,
  correctAnswerLabel: (answer) => gameText.results.correctAnswerLabel(String(answer)),
};
const COUNTRY_GUESS_SUMMARY_CONTENT: ResultSummaryContent = {
  ...RESULT_SUMMARY_CONTENT,
  ...gameText.countryGuess.results,
};
const LEADERBOARD_TABS = GAME_MODES.map(({ id, name }) => ({
  id: String(id),
  label: name,
}));

// Kartici za izbiro med vadbo in tekmovanjem v Ugotovi državo
const COUNTRY_GUESS_TYPES = [
  { ...gameText.countryGuess.practice, isPractice: true },
  { ...gameText.countryGuess.competition, isPractice: false },
];

const REGIONS = Object.keys(gameText.regions) as MapRegion[];

function availableModes(region: MapRegion) {
  return GAME_MODES.filter((mode) => ('polarOnly' in mode) === (region === 'polar_areas'));
}

const maxPointsPerQuestion = 1000;
const pointsPerCountryHit = 1;
// Najhitrejši pogodek v Ugotovi državo, točke računa strežnik
const maxPointsPerCountryGuess = 100;
const STOPWATCH_INTERVAL_MS = 100;
const DEFAULT_DISPLAY: WorldMapDisplay = { country: true };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : gameText.errors.unknown);

function Game() {
  const [game, dispatch] = useGame();
  const [region, setRegion] = useState<MapRegion>('europe');
  const auth = useAuth();
  const { theme, toggleTheme } = useTheme();
  const currentPlayer = auth.user?.username ?? gameText.playerName;
  const mapRef = useRef<WorldMapRefHandle>(null);
  const selectedMarker = useRef<Marker | null>(null);
  const checkingAnswer = useRef(false);
  const modeRequestId = useRef(0);
  const answerRequestId = useRef(0);
  const [geojson, setGeojson] = useState<MapGeoData | null>(null);
  const [polarAreas, setPolarAreas] = useState<MapGeoData | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  // Način Ugotovi državo, za katerega igralec še izbira med vadbo in tekmovanjem
  const [countryGuessMode, setCountryGuessMode] = useState<GameMode | null>(null);
  const [leaderboardData, setLeaderboardData] = useState<{
    key: string;
    entries: ComponentLeaderboardEntry[];
  } | null>(null);
  const [leaderboardModeId, setLeaderboardModeId] = useState(GAME_MODES[0].id);
  // Igralec z vpisanim razredom privzeto vidi svoj razred
  const [preferredLeaderboardScope, setPreferredLeaderboardScope] = useState<LeaderboardScope>('class');
  const hasSchoolClass = Boolean(auth.user?.school && auth.user.grade && auth.user.classLetter);
  const leaderboardScope: LeaderboardScope = hasSchoolClass ? preferredLeaderboardScope : 'all';
  // Razredna lestvica je odvisna od igralca in njegovega razreda, zato sta v ključu
  const leaderboardClass =
    leaderboardScope === 'class' && auth.user
      ? `${auth.user.id}:${auth.user.school}:${auth.user.grade}:${auth.user.classLetter}`
      : '';
  const leaderboardKey = `${leaderboardModeId}:${leaderboardScope}:${leaderboardClass}`;
  const leaderboardRequestId = useRef(0);
  // Poveča se po shranjenem rezultatu, da se lestvica naloži znova
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [mapError, setMapError] = useState<string | null>(null);
  const [leaderboardError, setLeaderboardError] = useState<{ key: string; message: string } | null>(null);
  const gameState = game.phase;
  const display = game.activeMode?.display ?? DEFAULT_DISPLAY;
  const leaderboards = leaderboardData?.key === leaderboardKey ? leaderboardData.entries : [];
  const activeLeaderboardError = leaderboardError?.key === leaderboardKey ? leaderboardError.message : null;
  const isLoadingLeaderboards = leaderboardData?.key !== leaderboardKey && activeLeaderboardError === null;
  const currentQuestion = game.questions[game.questionIndex];
  const isAnswerSubmitted = game.questionResults[game.questionIndex] !== undefined;
  const feedback = game.answerFeedbacks[game.questionIndex];
  const isQuizComplete = game.phase === 'completed';
  const isPaused = game.phase === 'paused';
  const isSelectingMode = game.phase === 'selectingMode';
  const modes = isSelectingMode ? availableModes(region) : [];
  const isCountryGuess = game.activeMode?.kind === 'countryGuess';
  const isCountriesMode = game.activeMode?.kind === 'map' && game.activeMode.type === QuestionType.COUNTRIES;
  const isPolar = region === 'polar_areas';
  const isPolarMap = game.activeMode?.kind === 'map' && game.activeMode.type === QuestionType.POLAR_TERMS;
  const isAreaQuiz = isCountriesMode || isPolarMap;
  const guessText = isPolar ? gameText.polarGuess : gameText.countryGuess;
  const isCountryGuessRunning = isCountryGuess && game.phase === 'started';
  const highlightedCountry = isCountryGuess && (game.phase === 'started' || isPaused) ? currentQuestion?.mapName ?? null : null;
  const isPolarGame = isPolar && (game.phase === 'started' || isPaused);
  const revealPolarAnswer = isPolarMap && isAnswerSubmitted;
  const polarOverlay = isPolarGame && (isCountryGuess || revealPolarAnswer)
    ? polarAreas?.features.find(({ properties }) => properties?.mapName === currentQuestion?.mapName)
    : undefined;
  const polarView = isPolarGame && isPolarMap
    ? (revealPolarAnswer ? polarOverlay?.properties?.hemisphere : 'africa')
    : polarOverlay?.geometry;
  const lastResult = game.questionResults[game.questionResults.length - 1];
  const notices = [mapError, activeLeaderboardError, game.error].filter(
    (notice): notice is string => notice !== null,
  );

  const clearMap = () => {
    selectedMarker.current = null;
    mapRef.current?.clear();
  };

  const resetGame = (phase: GamePhase) => {
    modeRequestId.current += 1;
    answerRequestId.current += 1;
    checkingAnswer.current = false;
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

  const stop = () => {
    if (isCountryGuess) {
      void finishCountryGuess();
      return;
    }
    resetGame('ready');
  };
  const pause = async () => {
    dispatch({ type: 'phase', phase: 'paused' });
    if (!game.countryGuessGameId) return;
    try {
      await pauseCountryGuessGame(game.countryGuessGameId);
    } catch (error) {
      dispatch({ type: 'error', message: gameText.errors.updateGame(errorMessage(error)) });
    }
  };
  const resume = async () => {
    try {
      if (game.countryGuessGameId) {
        await resumeCountryGuessGame(game.countryGuessGameId);
      }
      dispatch({ type: 'error', message: null });
      dispatch({ type: 'phase', phase: 'started' });
    } catch (error) {
      dispatch({ type: 'error', message: gameText.errors.updateGame(errorMessage(error)) });
    }
  };

  const selectMode = async (mode: GameMode, isPractice = false) => {
    resetGame('selectingMode');
    const requestId = ++modeRequestId.current;
    dispatch({ type: 'loading', modeId: mode.id });
    try {
      if (isPolar && !polarAreas) {
        const areas = await getPolarAreas();
        if (requestId !== modeRequestId.current) return;
        setPolarAreas(areas);
      }
      const countryGuessGame = mode.kind === 'countryGuess' ? await createCountryGuessGame(isPractice, region) : null;
      const questions = mode.kind === 'countryGuess' ? (countryGuessGame?.questions ?? []) : await getQuestionsForType(mode.type, region);
      if (requestId !== modeRequestId.current) return;
      if (questions.length === 0) {
        dispatch({ type: 'error', message: gameText.errors.noQuestions });
        return;
      }
      dispatch({ type: 'modeLoaded', mode, questions, countryGuessGameId: countryGuessGame?.id, isPractice });
    } catch (error) {
      if (requestId === modeRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.loadQuestions(errorMessage(error)),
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
    const answer = formatPlaceName(data.city, data.country, coordinates);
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
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const result = await checkQuestionAnswer({
        questionId: currentQuestion.id,
        answer: game.selectedCoordinates,
        selectedCountry: game.selectedCountry ?? undefined,
      });
      if (requestId !== answerRequestId.current) return;

      const locationName = currentQuestion.locationName ?? currentQuestion.prompt.replace(/^Poišči\s+/i, '').trim();
      const answerFeedback: QuestionFeedback =
        result.correctness === 'yes' ? 'correct' : result.correctness === 'partially' ? 'close' : 'incorrect';

      const [lng, lat] = result.labelPoint.coordinates;
      const correctLocation = new MapLngLat(lng, lat);
      if (isCountriesMode) {
        mapRef.current?.setAnswerCountries(
          [result.name],
          result.correctness === 'no' ? { guess: game.selectedCoordinates, target: correctLocation } : undefined,
        );
      } else if (!isPolarMap) {
        mapRef.current?.showAnswerGeometry(result.correctAnswer, game.selectedCoordinates, correctLocation);
        const distance = result.distanceKm;
        const distanceLabel = distance < 1 ? `${Math.round(distance * 1000)} m` : `${Math.round(distance)} km`;
        mapRef.current?.addAnswerPopup(
          correctLocation, locationName, currentQuestion.fact, distanceLabel,
          answerFeedback === 'correct' ? 'good' : answerFeedback === 'close' ? 'medium' : 'far',
        );
      }

      const questionResult: QuestionResult = {
        prompt: currentQuestion.prompt,
        submittedAnswer: answer,
        correctAnswer: isCountriesMode && geojson ? areaName(result.name, geojson) : locationName,
        isCorrect: result.correctness === 'yes',
        pointsEarned: result.points,
        quality:
          result.correctness === 'yes'
            ? 'good'
            : result.correctness === 'partially'
              ? 'medium'
              : 'bad',
        distanceKm: isAreaQuiz ? undefined : result.distanceKm,
      };
      dispatch({
        type: 'submitAnswer',
        feedback: answerFeedback,
        result: questionResult,
      });
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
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
      feedback: 'incorrect',
      result: {
        prompt: currentQuestion.prompt,
        submittedAnswer: gameText.question.skippedAnswer,
        correctAnswer: '',
        isCorrect: false,
        pointsEarned: 0,
        quality: 'bad',
        skipped: true,
      },
    });
    // Preskok ne doda točk ne pravilnih odgovorov, zato so game.points in game.correctAnswers že pravi
    goToNextQuestion();
  };

  const nextQuestion = () => {
    if (!isAnswerSubmitted || checkingAnswer.current) return;
    goToNextQuestion();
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
          .then(() => {
            setLeaderboardModeId(mode.id);
            setLeaderboardError(null);
            setLeaderboardVersion((version) => version + 1);
          })
          .catch((error: unknown) => {
            // Po novi igri napaka stare igre ni več pomembna
            if (requestId === answerRequestId.current) {
              dispatch({ type: 'error', message: gameText.errors.saveResult(errorMessage(error)) });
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
      questionResults: result.rounds.map((round, index) => ({
        prompt: game.questions[index].prompt,
        submittedAnswer: round.submittedAnswer
          ? gameText.countryGuess.submittedAnswer(round.submittedAnswer)
          : gameText.countryGuess.skippedAnswer,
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
    if (!isCountryGuessRunning || !gameId || !currentQuestion || checkingAnswer.current) return;

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const round = { gameId, questionId: currentQuestion.id };
      const result = answer ? await checkCountryGuess({ ...round, answer }) : await skipCountry(round);
      if (requestId !== answerRequestId.current) return;

      // Napačen poskus ne konča vprašanja; igralec lahko poskuša znova ali gre naprej
      if (answer && !result.isCorrect) {
        dispatch({ type: 'wrongGuess', answer });
        return;
      }

      dispatch({
        type: 'submitAnswer',
        feedback: result.isCorrect ? 'correct' : 'incorrect',
        result: {
          prompt: currentQuestion.prompt,
          submittedAnswer: answer ?? '',
          correctAnswer: result.correctAnswer ?? '',
          isCorrect: result.isCorrect,
          pointsEarned: result.pointsEarned,
          quality: result.isCorrect ? 'good' : 'bad',
        },
      });
      if (result.finished) {
        await showCountryGuessResult(gameId, requestId);
        // Strežnik je rezultat prijavljenega igralca že shranil, zato samo osvežimo lestvico
        if (auth.user && game.activeMode && !game.isPractice) {
          const modeId = game.activeMode.id;
          setLeaderboardModeId(modeId);
          setLeaderboardError(null);
          setLeaderboardVersion((version) => version + 1);
        }
      } else {
        dispatch({ type: 'nextQuestion' });
      }
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
      }
    }
  };

  const finishCountryGuess = async () => {
    const gameId = game.countryGuessGameId;
    if (!gameId || checkingAnswer.current) return;

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      await showCountryGuessResult(gameId, requestId);
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.updateGame(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
      }
    }
  };

  useEffect(() => {
    if (!isCountryGuessRunning) return;
    let lastTick = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      dispatch({ type: 'tick', milliseconds: now - lastTick });
      lastTick = now;
    }, STOPWATCH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isCountryGuessRunning, dispatch]);

  useEffect(() => {
    mapRef.current?.highlightCountry(isPolar ? null : highlightedCountry);
  }, [isPolar, highlightedCountry]);

  useEffect(() => {
    const controller = new AbortController();
    void getMapGeoData(controller.signal)
      .then((mapData) => {
        if (!controller.signal.aborted) {
          setGeojson(mapData);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMapError(gameText.errors.loadMap(errorMessage(error)));
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const requestId = ++leaderboardRequestId.current;

    void getLeaderboard(leaderboardModeId, leaderboardScope)
      .then((entries) => {
        if (requestId === leaderboardRequestId.current) {
          setLeaderboardData({ key: leaderboardKey, entries });
        }
      })
      .catch((error: unknown) => {
        if (requestId === leaderboardRequestId.current) {
          setLeaderboardError({
            key: leaderboardKey,
            message: gameText.errors.leaderboardUnavailable(errorMessage(error)),
          });
        }
      });

    return () => {
      if (requestId === leaderboardRequestId.current) {
        leaderboardRequestId.current += 1;
      }
    };
  }, [leaderboardKey, leaderboardModeId, leaderboardScope, leaderboardVersion]);

  const selectLeaderboardMode = (tabId: string) => {
    const modeId = Number(tabId);
    if (modeId === leaderboardModeId) return;
    setLeaderboardModeId(modeId);
    setLeaderboardError(null);
  };

  const selectLeaderboardScope = (scope: string) => {
    if (scope !== 'all' && scope !== 'class') return;
    setPreferredLeaderboardScope(scope);
    setLeaderboardError(null);
  };

  return (
    <main className={styles.shell}>
      <div className={styles.map}>
        {geojson && (
          <WorldMap
            ref={mapRef}
            geojson={geojson}
            region={region}
            polarOverlay={polarOverlay}
            polarView={polarView}
            theme={theme}
            display={display}
            style={{ width: '100vw', height: '100vh' }}
            onClick={selectMapLocation}
            onLoaded={() => setIsMapLoaded(true)}
          />
        )}
      </div>
      {gameState !== 'started' && (
        <Overlay blur className={styles.mapBlurOverlay}>
          {gameState === 'ready' && !isHelpOpen && (
            <div className={styles.startButton}>
              <GameButton
                type="start"
                disabled={!isMapLoaded}
                onClick={() => {
                  setIsHelpOpen(false);
                  openRegionPicker();
                }}
              />
              {!isMapLoaded && !mapError && (
                <LoadingSpinner
                  className={styles.startSpinner}
                  role="status"
                  aria-label={gameText.map.loadingState}
                />
              )}
            </div>
          )}
          {isQuizComplete && (
            <ResultSummary
              points={game.points}
              correctAnswers={game.correctAnswers}
              totalQuestions={game.questions.length}
              maxPointsPerQuestion={
                isCountryGuess ? maxPointsPerCountryGuess : isAreaQuiz ? pointsPerCountryHit : maxPointsPerQuestion
              }
              questionResults={game.questionResults}
              onReplay={openRegionPicker}
              content={isCountryGuess && !isPolar ? COUNTRY_GUESS_SUMMARY_CONTENT : RESULT_SUMMARY_CONTENT}
              showPoints={!game.isPractice}
              stat={
                isCountryGuess && !game.isPractice
                  ? { label: gameText.countryGuess.timeLabel, value: formatTime(game.elapsedMs) }
                  : undefined
              }
            />
          )}
        </Overlay>
      )}
      <GameplayInstructions
        isOpen={gameState === 'ready' && isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        backLabel={gameText.instructions.backLabel}
        eyebrow={gameText.instructions.eyebrow}
        title={gameText.instructions.title}
        description={gameText.instructions.description}
        steps={[...gameText.instructions.steps]}
      />
      {notices.length > 0 && (
        <div className={styles.notices}>
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      )}
      {gameState === 'ready' && !isHelpOpen && (
        <FloatingPanel position="top-left" priority="high" className={styles.readyControls}>
          <GameButton
            type="help"
            label={gameText.instructions.eyebrow}
            hover
            onClick={() => setIsHelpOpen(true)}
          />
          <GameButton
            type={theme === 'dark' ? 'light' : 'dark'}
            label={theme === 'dark' ? gameText.controls.lightTheme : gameText.controls.darkTheme}
            hover
            onClick={toggleTheme}
          />
          <AccountControls
            user={auth.user}
            onLogin={() => setIsAuthOpen(true)}
            onLogout={auth.logout}
            onProfile={() => setIsProfileOpen(true)}
          />
        </FloatingPanel>
      )}
      {gameState === 'started' && (
        <>
          <FloatingPanel position="top-left" priority="high">
            <span className={styles.activeMode}>{game.activeMode?.name}</span>
          </FloatingPanel>
          <FloatingPanel position="top-center" priority="high" className={styles.gameControls}>
            <GameButton type="pause" label={gameText.controls.pause} hover onClick={() => void pause()} />
            {isCountryGuess && !game.isPractice && (
              <span className={styles.stopwatch} role="timer" aria-label={gameText.countryGuess.timeLabel}>
                {formatTime(game.elapsedMs)}
              </span>
            )}
            <GameButton type="stop" label={gameText.controls.stop} hover onClick={stop} />
          </FloatingPanel>
        </>
      )}
      {game.activeMode && (
        <>
          {!isQuizComplete && (
            <PlayerScore
              name={currentPlayer}
              points={game.isPractice ? game.correctAnswers : game.points}
              pointsLabel={game.isPractice ? gameText.countryGuess.correctAnswersLabel : gameText.playerPointsLabel}
            />
          )}
          {isAnswerSubmitted && !isCountryGuess && (
            <PointsAward points={game.questionResults[game.questionIndex].pointsEarned} />
          )}
          {/* Ugotovi državo takoj preide na naslednjo državo, zato kaže točke zadnje odigrane */}
          {isCountryGuessRunning && !game.isPractice && lastResult && (
            <PointsAward key={game.questionResults.length} points={lastResult.pointsEarned} />
          )}
          {isCountryGuessRunning && currentQuestion && (
            <FloatingPanel position="left-center" mobilePosition="bottom-center" className={isPolar ? styles.polarPanel : undefined}>
              <CountryGuessPanel
                key={currentQuestion.id}
                prompt={currentQuestion.prompt}
                questionLabel={guessText.label(game.questionIndex + 1, game.questions.length)}
                inputLabel={guessText.inputLabel}
                placeholder={guessText.placeholder}
                skipLabel={gameText.countryGuess.skipLabel}
                wrongAnswer={game.selectedAnswer}
                wrongAnswerMessage={guessText.wrongAnswer}
                previousResult={
                  lastResult && {
                    isCorrect: lastResult.isCorrect,
                    message: lastResult.isCorrect
                      ? gameText.countryGuess.previousCorrect(String(lastResult.correctAnswer))
                      : gameText.countryGuess.previousSkipped(String(lastResult.correctAnswer)),
                  }
                }
                onSubmit={(answer) => void answerCountryGuess(answer)}
                onSkip={() => void answerCountryGuess()}
              />
            </FloatingPanel>
          )}
          {gameState === 'started' && !isCountryGuess && (
            <FloatingPanel position="left-center" mobilePosition="bottom-center" className={isPolar ? styles.polarPanel : undefined}>
              <QuestionPanel
                question={currentQuestion}
                selectedAnswer={game.selectedAnswer ?? undefined}
                onSubmit={submitAnswer}
                feedback={feedback}
                feedbackDetail={isAreaQuiz && feedback && lastResult ? (
                  <span role="status" className={isPolarMap ? styles.polarFeedback : undefined}>
                    {!lastResult.isCorrect && (
                      <span className={styles.guessKey}>{gameText.question.selectedAnswerLabel} <strong>{lastResult.submittedAnswer}</strong></span>
                    )}
                    <span className={styles.answerKey}>{gameText.question.correctAreaLabel} <strong>{lastResult.correctAnswer}</strong></span>
                    {currentQuestion.fact}
                  </span>
                ) : undefined}
                onNext={nextQuestion}
                onSkip={skipQuestion}
                skipLabel={gameText.question.skipLabel}
                questionLabel={gameText.question.label(game.questionIndex + 1, game.questions.length)}
              />
            </FloatingPanel>
          )}
        </>
      )}
      {(!game.activeMode || (isQuizComplete && !isCountryGuess)) && (
        <Leaderboards
          className={isPolar ? styles.polarLeaderboard : undefined}
          entries={leaderboards}
          currentPlayerName={currentPlayer}
          content={
            leaderboardScope === 'class' && auth.user?.school && auth.user.grade && auth.user.classLetter
              ? {
                  ...LEADERBOARD_CONTENT,
                  title: gameText.leaderboard.classTitle(auth.user.grade, auth.user.classLetter),
                  subtitle: auth.user.school,
                }
              : LEADERBOARD_CONTENT
          }
          tabs={LEADERBOARD_TABS}
          activeTabId={String(leaderboardModeId)}
          onTabChange={selectLeaderboardMode}
          isLoading={isLoadingLeaderboards}
          loadingLabel={<AppLoadingSpinner label={gameText.leaderboard.loadingState} />}
          scopes={
            hasSchoolClass
              ? {
                  label: gameText.leaderboard.scopesLabel,
                  options: LEADERBOARD_SCOPES,
                  activeId: leaderboardScope,
                  onChange: selectLeaderboardScope,
                }
              : undefined
          }
          notice={
            auth.user
              ? undefined
              : {
                  text: gameText.leaderboard.guestNotice,
                  actionLabel: gameText.leaderboard.guestAction,
                  onAction: () => setIsAuthOpen(true),
                }
          }
        />
      )}
      {gameState === 'selectingRegion' && (
        <CardsModal
          isOpen
          title={gameText.controls.chooseRegionTitle}
          description={gameText.controls.chooseRegionDescription}
          backButton={{ onClick: () => resetGame('ready'), label: gameText.controls.back }}
        >
          {REGIONS.map((id) => (
            <Card key={id} onClick={() => selectRegion(id)}>
              <Image className={styles.regionArt} src={`/regions/${id}.svg`} width={220} height={150} alt="" />
              <span className={styles.cardTitle}>{gameText.regions[id]}</span>
            </Card>
          ))}
        </CardsModal>
      )}
      <CardsModal
        isOpen={isSelectingMode || isPaused}
        backButton={isSelectingMode ? { onClick: backFromMode, label: gameText.controls.back } : undefined}
        eyebrow={isPaused ? gameText.controls.pausedEyebrow : (countryGuessMode?.name ?? gameText.regions[region])}
        title={
          isPaused
            ? gameText.controls.pausedTitle
            : countryGuessMode
              ? gameText.countryGuess.chooseTypeTitle
              : gameText.controls.chooseModeTitle
        }
        description={
          isPaused
            ? gameText.controls.pausedDescription
            : countryGuessMode
              ? gameText.countryGuess.chooseTypeDescription
              : modes.length ? gameText.controls.chooseModeDescription : gameText.controls.noModes
        }
        footer={
          game.activeMode && (
            <div className={styles.pauseActions}>
              <GameButton type="resume" label={gameText.controls.resume} onClick={() => void resume()} />
              <GameButton type="new-game" label={gameText.controls.newGame} onClick={openRegionPicker} />
            </div>
          )
        }
      >
        {isSelectingMode &&
          countryGuessMode &&
          COUNTRY_GUESS_TYPES.map((type) => (
            <Card key={type.name} onClick={() => void selectMode(countryGuessMode, type.isPractice)}>
              <span className={styles.cardIcon}>{type.icon}</span>
              <span className={styles.cardTitle}>{type.name}</span>
              <span className={styles.cardDescription}>{type.description}</span>
              <span className={styles.cardAction}>
                {game.loadingModeId === countryGuessMode.id ? gameText.modes.loadingAction : gameText.modes.startAction}
                {game.loadingModeId !== countryGuessMode.id && <span> {gameText.modes.actionArrow}</span>}
              </span>
            </Card>
          ))}
        {isSelectingMode &&
          !countryGuessMode &&
          modes.map((mode) => (
            // Ugotovi državo najprej vpraša za vadbo ali tekmovanje
            <Card
              key={mode.name}
              disabled={game.loadingModeId !== null}
              onClick={() => (mode.kind === 'countryGuess' ? setCountryGuessMode(mode) : void selectMode(mode))}
            >
              <span className={styles.cardIcon}>{mode.icon}</span>
              <span className={styles.cardTitle}>{mode.name}</span>
              <span className={styles.cardDescription}>{mode.description}</span>
              <span className={styles.cardAction}>
                {game.loadingModeId === mode.id ? gameText.modes.loadingAction : gameText.modes.startAction}
                {game.loadingModeId !== mode.id && <span> {gameText.modes.actionArrow}</span>}
              </span>
            </Card>
          ))}
      </CardsModal>
      {isAuthOpen && (
        <AuthDialog onClose={() => setIsAuthOpen(false)} onLogin={auth.login} onRegister={auth.register} />
      )}
      {isProfileOpen && auth.user && (
        <ProfileDialog
          user={auth.user}
          onClose={() => setIsProfileOpen(false)}
          onSave={auth.updateProfile}
          onChangePassword={auth.changePassword}
          onDelete={async (password) => {
            await auth.deleteAccount(password);
            setIsProfileOpen(false);
          }}
          onLogout={() => {
            setIsProfileOpen(false);
            auth.logout();
          }}
        />
      )}
      <footer className={styles.projectFooter}>
        <strong>{gameText.footer.name}</strong>
        <span>{gameText.footer.description}</span>
      </footer>
    </main>
  );
}

export default Game;
