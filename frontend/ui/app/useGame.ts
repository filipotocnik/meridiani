import { useReducer } from "react";
import type { QuestionFeedback } from "@meridiani/components";
import { QuestionType, type CountryGuessQuestion, type LngLat, type Question } from "@/api/types";
import type { WorldMapDisplay } from "@meridiani/components";
import { gameText } from "./gameText";

export const GAME_MODES = [
  {
    id: 1,
    kind: "map",
    ...gameText.modes.capitalCities,
    type: QuestionType.CAPITALS,
    display: { country: true },
  },
  {
    id: 2,
    kind: "map",
    ...gameText.modes.countriesAndRegions,
    type: QuestionType.COUNTRIES,
    display: { city: true },
  },
  {
    id: 3,
    kind: "countryGuess",
    ...gameText.modes.guessCountry,
    display: {},
  },
  {
    id: 4,
    kind: "map",
    ...gameText.modes.landforms,
    type: QuestionType.LANDFORMS,
    display: {},
  },
  {
    id: 5,
    kind: "map",
    ...gameText.modes.seas,
    type: QuestionType.SEAS,
    display: {},
  },
  {
    id: 6,
    kind: "map",
    ...gameText.modes.lakes,
    type: QuestionType.LAKES,
    display: {},
  },
  {
    id: 7,
    kind: "map",
    ...gameText.modes.rivers,
    type: QuestionType.RIVERS,
    display: {},
  },
  {
    id: 8,
    kind: "map",
    polarOnly: true,
    ...gameText.modes.findPolarTerm,
    type: QuestionType.POLAR_TERMS,
    display: {},
  },
  {
    id: 9,
    kind: "countryGuess",
    polarOnly: true,
    ...gameText.modes.guessPolarTerm,
    display: {},
  },
] satisfies ({
  id: number;
  name: string;
  description: string;
  icon: string;
  polarOnly?: true;
  display: WorldMapDisplay;
} & ({ kind: "map"; type: QuestionType } | { kind: "countryGuess" }))[];

export type GameMode = (typeof GAME_MODES)[number];
export type GamePhase = "ready" | "selectingRegion" | "selectingMode" | "started" | "paused" | "completed";

export type QuestionResult = {
  prompt: string;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  pointsEarned: number;
  quality: 'good' | 'medium' | 'bad';
  distanceKm?: number;
  skipped?: boolean;
};

export type GameData = {
  phase: GamePhase;
  activeMode: GameMode | null;
  questions: (Question | CountryGuessQuestion)[];
  points: number;
  correctAnswers: number;
  questionResults: QuestionResult[];
  answerFeedbacks: QuestionFeedback[];
  selectedAnswer: string | null;
  selectedCoordinates: LngLat | null;
  selectedCountry: string | null;
  questionIndex: number;
  loadingModeId: number | null;
  error: string | null;
  elapsedMs: number;
  countryGuessGameId: string | null;
  // Vadba v Ugotovi državo, brez časa in točk
  isPractice: boolean;
};

export type GameAction =
  | { type: "reset"; phase: GamePhase }
  | { type: "phase"; phase: GamePhase }
  | { type: "error"; message: string | null }
  | { type: "loading"; modeId: number | null }
  | {
      type: "modeLoaded";
      mode: GameMode;
      questions: GameData["questions"];
      countryGuessGameId?: string;
      isPractice?: boolean;
    }
  | { type: "selectAnswer"; coordinates: LngLat | null; answer: string | null; country?: string }
  | {
      type: "submitAnswer";
      result: QuestionResult;
      feedback: QuestionFeedback;
    }
  | { type: "wrongGuess"; answer: string }
  | { type: "tick"; milliseconds: number }
  | {
      type: "countryGuessFinished";
      hits: number;
      points: number;
      elapsedMs: number;
      questionResults: QuestionResult[];
    }
  | { type: "nextQuestion" };

export const initialGameData = (phase: GamePhase = "ready"): GameData => ({
  phase,
  activeMode: null,
  questions: [],
  points: 0,
  correctAnswers: 0,
  questionResults: [],
  answerFeedbacks: [],
  selectedAnswer: null,
  selectedCoordinates: null,
  selectedCountry: null,
  questionIndex: 0,
  loadingModeId: null,
  error: null,
  elapsedMs: 0,
  countryGuessGameId: null,
  isPractice: false,
});

export const gameReducer = (state: GameData, action: GameAction): GameData => {
  switch (action.type) {
    case "reset":
      return initialGameData(action.phase);
    case "phase":
      return { ...state, phase: action.phase };
    case "error":
      return { ...state, error: action.message };
    case "loading":
      return { ...state, loadingModeId: action.modeId };
    case "modeLoaded":
      return {
        ...state,
        phase: "started",
        activeMode: action.mode,
        questions: action.questions,
        countryGuessGameId: action.countryGuessGameId ?? null,
        isPractice: action.isPractice ?? false,
      };
    case "selectAnswer":
      return {
        ...state,
        selectedCoordinates: action.coordinates,
        selectedCountry: action.country ?? null,
        selectedAnswer: action.answer,
      };
    case "submitAnswer":
      return {
        ...state,
        questionResults: [...state.questionResults, action.result],
        answerFeedbacks: [...state.answerFeedbacks, action.feedback],
        points: state.points + action.result.pointsEarned,
        correctAnswers:
          state.correctAnswers + Number(action.result.isCorrect),
      };
    case "wrongGuess":
      return { ...state, selectedAnswer: action.answer };
    case "tick":
      return { ...state, elapsedMs: state.elapsedMs + action.milliseconds };
    case "countryGuessFinished":
      return {
        ...state,
        phase: "completed",
        points: action.points,
        correctAnswers: action.hits,
        elapsedMs: action.elapsedMs,
        questionResults: action.questionResults,
      };
    case "nextQuestion":
      return {
        ...state,
        questionIndex: state.questionIndex + 1,
        selectedAnswer: null,
        selectedCoordinates: null,
        selectedCountry: null,
      };
  }
};

export function useGame() {
  return useReducer(gameReducer, initialGameData());
}
