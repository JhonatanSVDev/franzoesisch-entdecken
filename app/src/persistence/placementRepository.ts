/** Results of «Wo stehst du?» (PRD v7 3.3): kept on the phone only, like all progress. */
import type { PlacementAnswer, PlacementRecommendation } from '../placement/placementRecommendation';
import { getDatabase } from './database';

export interface StoredPlacementResult {
  takenAt: string;
  answers: PlacementAnswer[];
  recommendedEpisodeId: string;
  recommendedDifficulty: PlacementRecommendation['difficultyMode'];
  estimatedLevel: PlacementRecommendation['estimatedLevel'];
}

interface PlacementResultRow {
  taken_at: string;
  answers_json: string;
  recommended_episode_id: string;
  recommended_difficulty: PlacementRecommendation['difficultyMode'];
  estimated_level: PlacementRecommendation['estimatedLevel'];
}

export async function savePlacementResult(answers: readonly PlacementAnswer[], recommendation: PlacementRecommendation): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO placement_result (taken_at, answers_json, recommended_episode_id, recommended_difficulty, estimated_level)
     VALUES (?, ?, ?, ?, ?)`,
    [new Date().toISOString(), JSON.stringify(answers), recommendation.recommendedEpisodeId ?? '', recommendation.difficultyMode, recommendation.estimatedLevel],
  );
}

/** The most recent result, or null before the first test. */
export async function readLatestPlacementResult(): Promise<StoredPlacementResult | null> {
  const database = await getDatabase();
  const resultRow = await database.getFirstAsync<PlacementResultRow>(
    'SELECT taken_at, answers_json, recommended_episode_id, recommended_difficulty, estimated_level FROM placement_result ORDER BY result_id DESC LIMIT 1',
  );
  if (!resultRow) return null;
  return {
    takenAt: resultRow.taken_at,
    answers: JSON.parse(resultRow.answers_json) as PlacementAnswer[],
    recommendedEpisodeId: resultRow.recommended_episode_id,
    recommendedDifficulty: resultRow.recommended_difficulty,
    estimatedLevel: resultRow.estimated_level,
  };
}
