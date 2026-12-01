export interface IstClock {
  readonly date: string;
  /** `HH:MM` in IST. */
  readonly time: string;
  readonly minutes: number;
}

/** IST has no daylight saving, so a fixed offset is deterministic across every run. */
