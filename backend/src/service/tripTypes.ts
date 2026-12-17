/** Trip data shapes, shared with the web app (no Node imports here). */
import type { Spot } from './planTrip';

export interface CheckSummary {
  checkedAtS: number;
  bestStartS: number;
  plannedHighKm: number;
  plannedFogKm: number;
  bestFogKm: number;
  confidence: string;
  answerEn: string;
  answerHi: string;
}

export interface Trip {
  id: string;
  from: Spot;
  to: Spot;
  plannedStartS: number;
  email: string;
  createdAtS: number;
  /** Times (UTC epoch s) when automatic re-checks will run. */
  rechecksAtS: number[];
  checks: CheckSummary[];
  /** DynamoDB time-to-live: the trip is deleted two days after its start. */
  expiresAtS: number;
}
