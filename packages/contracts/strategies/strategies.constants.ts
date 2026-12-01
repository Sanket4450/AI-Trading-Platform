/** Parameter schema offered when an operator creates a strategy draft version. */
export const DEFAULT_PARAMETER_SCHEMA = JSON.stringify(
  {
    type: 'object',
    additionalProperties: false,
    required: ['openingRangeStart', 'openingRangeEnd', 'signalTimeframe'],
    properties: {
      openingRangeStart: { type: 'string', pattern: '^\\d{2}:\\d{2}$' },
      openingRangeEnd: { type: 'string', pattern: '^\\d{2}:\\d{2}$' },
      signalTimeframe: { type: 'string', enum: ['5m'] },
    },
  },
  null,
  2,
);
