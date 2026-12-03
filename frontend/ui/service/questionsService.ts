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

console.log('mock', process.env.NEXT_PUBLIC_USE_MOCK_QUESTIONS);

const service = process.env.NEXT_PUBLIC_USE_MOCK_QUESTIONS === "true"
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
): Promise<Question[]> => service.getQuestionsForType(type);

export const saveGameResult = (result: SaveGameResult): Promise<void> => service.saveGameResult(result);
