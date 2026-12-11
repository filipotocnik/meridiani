import type { MapRegion } from '@meridiani/components';
import { requestJson } from './api';
import { isGeometry } from './apiGeoService';
import type {
  CheckQuestionAnswer,
  LeaderboardEntry,
  LeaderboardScope,
  MyGameResult,
  MyResult,
  Question,
  QuestionAnswerFeedback,
  QuestionType,
  SaveGameResult,
} from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCorrectness = (value: unknown): value is QuestionAnswerFeedback['correctness'] =>
  value === 'yes' || value === 'no' || value === 'partially';

const isQuestion = (value: unknown): value is Question =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  Number.isFinite(value.id) &&
  typeof value.prompt === 'string' &&
  typeof value.fact === 'string' &&
  (value.mapName === undefined || typeof value.mapName === 'string') &&
  (typeof value.locationName === 'undefined' ||
  typeof value.locationName === 'string');

const isLeaderboardEntry = (value: unknown): value is LeaderboardEntry =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.score === 'number' &&
  Number.isFinite(value.score) &&
  typeof value.rank === 'number' &&
  Number.isFinite(value.rank);

export const checkQuestionAnswer = async (
  checkQuestionAnswer: CheckQuestionAnswer,
): Promise<QuestionAnswerFeedback> => {
  const data = await requestJson('/questions/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(checkQuestionAnswer),
  });

  if (
    !isRecord(data) ||
    !isGeometry(data.correctAnswer) ||
    !isGeometry(data.labelPoint) || data.labelPoint.type !== 'Point' ||
    typeof data.name !== 'string' ||
    !isCorrectness(data.correctness) ||
    typeof data.points !== 'number' ||
    !Number.isFinite(data.points) ||
    typeof data.distanceKm !== 'number' ||
    !Number.isFinite(data.distanceKm)
  ) {
    throw new TypeError('Invalid question answer feedback returned by the API');
  }

  return {
    correctAnswer: data.correctAnswer,
    labelPoint: data.labelPoint,
    name: data.name,
    correctness: data.correctness,
    points: data.points,
    distanceKm: data.distanceKm,
  };
};

export const skipMapQuestion = async (questionId: number) => {
  const data = await requestJson('/questions/skip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId }),
  });
  if (!isRecord(data) || typeof data.name !== 'string' || !isGeometry(data.correctAnswer)) {
    throw new TypeError('Invalid question solution returned by the API');
  }
  return { name: data.name, correctAnswer: data.correctAnswer };
};

export const getQuestionsForType = async (type: QuestionType, region: MapRegion): Promise<Question[]> => {
  const query = new URLSearchParams({ type, region });
  const data = await requestJson(`/questions?${query}`);

  if (!Array.isArray(data) || !data.every(isQuestion)) {
    throw new TypeError('Invalid questions returned by the API');
  }

  return data;
};

export const getLeaderboard = async (
  gameModeId: number,
  scope: LeaderboardScope = 'all',
): Promise<LeaderboardEntry[]> => {
  const query = new URLSearchParams({ gameModeId: String(gameModeId), scope });
  const data = await requestJson(`/leaderboard?${query}`);

  if (!Array.isArray(data) || !data.every(isLeaderboardEntry)) {
    throw new TypeError('Invalid leaderboard returned by the API');
  }

  return data;
};

export const saveGameResult = async (result: SaveGameResult): Promise<void> => {
  await requestJson('/results', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(result),
  });
};

const isMyResult = (value: unknown): value is MyResult =>
  isRecord(value) &&
  typeof value.gameModeId === 'number' &&
  typeof value.region === 'string' &&
  typeof value.bestPoints === 'number' &&
  typeof value.games === 'number';

export const getMyResults = async (): Promise<MyResult[]> => {
  const data = await requestJson('/results/me');
  if (!Array.isArray(data) || !data.every(isMyResult)) {
    throw new Error('Invalid results response from API');
  }
  return data;
};

const isMyGameResult = (value: unknown): value is MyGameResult =>
  isRecord(value) &&
  typeof value.region === 'string' &&
  typeof value.points === 'number' &&
  typeof value.correctAnswers === 'number' &&
  typeof value.totalQuestions === 'number' &&
  typeof value.createdAt === 'string';

const toMyGameResults = (data: unknown): MyGameResult[] => {
  if (!Array.isArray(data) || !data.every(isMyGameResult)) {
    throw new Error('Invalid results response from API');
  }
  return data;
};

export const getMyGameResults = async (gameModeId: number) =>
  toMyGameResults(await requestJson(`/results/me/${gameModeId}`));

export const getMyLatestResults = async () => toMyGameResults(await requestJson('/results/me/latest'));
