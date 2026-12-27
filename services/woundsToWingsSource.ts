import { BUNDLED_WOUNDS_TO_WINGS_2026 } from "./woundsToWingsBundledData";
import type { WoundsToWingsRecord } from "./woundsToWingsPractice";

/**
 * Wounds to Wings ships inside the PWA bundle. It does not call the question-bank
 * API, fetch a remote manifest, or require a first online download.
 */
export const fetchWoundsToWingsRecords = async (): Promise<WoundsToWingsRecord[]> =>
  BUNDLED_WOUNDS_TO_WINGS_2026;
