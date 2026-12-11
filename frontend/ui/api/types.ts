import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
  Point,
  Position,
} from 'geojson';
import type { MapRegion } from '@meridiani/components';

export interface LngLat {
  lng: number;
  lat: number;
}

export interface SchoolClass {
  school: string;
  grade: number;
  classLetter: string;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  // Prazno pri starejših računih
  firstName: string | null;
  lastName: string | null;
  school: string | null;
  grade: number | null;
  classLetter: string | null;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface LoginData {
  email: string;
  password: string;
}

// Podatki, ki jih igralec lahko spremeni v profilu
export interface ProfileData extends Partial<SchoolClass> {
  firstName: string;
  lastName: string;
}

export interface RegistrationData extends LoginData, ProfileData {
  username: string;
}

export interface MyResult {
  gameModeId: number;
  region: MapRegion;
  bestPoints: number;
  games: number;
}

export interface MyGameResult {
  // Samo pri zadnjih igrah iz vseh načinov
  gameModeId?: number;
  region: MapRegion;
  points: number;
  correctAnswers: number;
  totalQuestions: number;
  createdAt: string;
}

export type LeaderboardScope = 'all' | 'class';

export interface LeaderboardEntry {
  name: string;
  score: number;
  rank: number;
}

export interface Question {
  id: number;
  prompt: string;
  fact: string;
  locationName?: string;
  mapName?: string;
}

export interface CheckQuestionAnswer {
  questionId: number;
  answer: LngLat;
  selectedCountry?: string;
}

export interface SaveGameResult {
  gameModeId: number;
  region: MapRegion;
  points: number;
  correctAnswers: number;
  totalQuestions: number;
}

export interface QuestionAnswerFeedback {
  correctAnswer: Geometry;
  labelPoint: Point;
  name: string;
  correctness: 'yes' | 'no' | 'partially';
  points: number;
  distanceKm: number;
}

export interface CountryGuessQuestion extends Question {
  mapName: string;
}

export interface CountryGuessGame {
  id: string;
  questions: CountryGuessQuestion[];
}

export interface CountryGuessRound {
  gameId: string;
  questionId: number;
}

export interface CheckCountryGuess extends CountryGuessRound {
  answer: string;
}

export interface CountryGuessFeedback {
  isCorrect: boolean;
  // Strežnik ime razkrije šele, ko je država uganjena ali preskočena
  correctAnswer: string | null;
  finished: boolean;
  pointsEarned: number;
  elapsedMs?: number;
}

export interface CountryGuessResult {
  hits: number;
  points: number;
  totalQuestions: number;
  elapsedMs: number;
  rounds: {
    questionId: number;
    correctAnswer: string;
    submittedAnswer: string | null;
    isCorrect: boolean;
    points: number;
  }[];
}

export enum QuestionType {
  COUNTRIES = 'countries',
  CAPITALS = 'capitals',
  LANDFORMS = 'landforms',
  SEAS = 'seas',
  LAKES = 'lakes',
  RIVERS = 'rivers',
  POLAR_TERMS = 'polar_terms',
}

export type GeoJsonPosition = Position;
export type GeoJsonGeometry = Geometry;
export type GeoJsonFeature = Feature<Geometry, GeoJsonProperties>;
export type MapGeoData = FeatureCollection<Geometry, GeoJsonProperties>;
