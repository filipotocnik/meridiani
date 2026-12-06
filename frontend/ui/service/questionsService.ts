import type { MapRegion } from '@meridiani/components';
import {
  checkQuestionAnswer as checkApiQuestionAnswer,
  getLeaderboard as getApiLeaderboard,
  getQuestionsForType as getApiQuestionsForType,
  saveGameResult as saveApiGameResult,
} from "../api/apiQuestionsService";
import {
  checkMockQuestionAnswer,
  getMockLeaderboard,
  getMockQuestionsForType,
  saveMockGameResult,
} from "../api/mockQuestions";
import type {
  CheckQuestionAnswer,
  LeaderboardEntry,
  Question,
  QuestionAnswerFeedback,
  QuestionType,
  SaveGameResult,
} from "../api/types";

export const usingMockQuestions = process.env.NEXT_PUBLIC_USE_MOCK_QUESTIONS === "true";

const service = usingMockQuestions
  ? {
      checkQuestionAnswer: checkMockQuestionAnswer,
      getLeaderboard: getMockLeaderboard,
      getQuestionsForType: getMockQuestionsForType,
      saveGameResult: saveMockGameResult,
    }
  : {
      checkQuestionAnswer: checkApiQuestionAnswer,
      getLeaderboard: getApiLeaderboard,
      getQuestionsForType: getApiQuestionsForType,
      saveGameResult: saveApiGameResult,
    };

export const checkQuestionAnswer = (
  answer: CheckQuestionAnswer,
): Promise<QuestionAnswerFeedback> => service.checkQuestionAnswer(answer);

export const getLeaderboard = (gameModeId: number): Promise<LeaderboardEntry[]> =>
  service.getLeaderboard(gameModeId);

export const getQuestionsForType = (
  type: QuestionType,
  region: MapRegion,
): Promise<Question[]> => service.getQuestionsForType(type, region);

export const saveGameResult = (result: SaveGameResult): Promise<void> => service.saveGameResult(result);
