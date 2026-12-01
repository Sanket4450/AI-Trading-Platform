/** Instrument excluded by preflight, with the coverage evidence that caused it. */
export interface PreflightSkip {
  instrumentId: string;
  reason: string;
  coverage: {
    expectedBars: number | null;
    storedBars: number | null;
    indexExpectedBars: number | null;
    indexStoredBars: number | null;
  };
}
