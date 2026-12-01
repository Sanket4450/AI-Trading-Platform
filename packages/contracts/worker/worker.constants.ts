/** Redis keys that hold the shared provider rate-limit windows. */
export const RATE_LIMIT_KEYS = {
  second: 'upstox:budget:second',
  minute: 'upstox:budget:minute',
  thirtyMinutes: 'upstox:budget:30m',
  pause: 'upstox:budget:pause',
} as const;

/**
 * Atomic acquisition across the second, minute and 30-minute windows. Redis runs it as one
 * script so concurrent workers cannot each claim the same slot.
 */
export const RATE_LIMIT_ACQUIRE_SCRIPT = `
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local paused = redis.call('GET', KEYS[4])
if paused then
  return math.max(1, tonumber(paused) - nowMs)
end
local windows = {1000, 60000, 1800000}
local limits = {tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])}
local wait = 0
for i = 1, 3 do
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', nowMs - windows[i])
  local count = redis.call('ZCARD', KEYS[i])
  if count >= limits[i] then
    local oldest = redis.call('ZRANGE', KEYS[i], 0, 0, 'WITHSCORES')
    local oldestScore = tonumber(oldest[2])
    local candidate = oldestScore + windows[i] - nowMs
    if candidate > wait then wait = candidate end
  end
end
if wait > 0 then return wait end
for i = 1, 3 do
  redis.call('ZADD', KEYS[i], nowMs, ARGV[4])
  redis.call('PEXPIRE', KEYS[i], windows[i] + 1000)
end
return 0
`;

/** Queue states whose run will still be picked up, so the ledger row is not stale. */
export const LIVE_QUEUE_STATES = new Set([
  'waiting',
  'delayed',
  'prioritized',
  'waiting-children',
  'active',
]);

/** Buffered external-API recorder cadence and limits. */
export const EXTERNAL_API_RECORDER_FLUSH_MS = 250;
export const EXTERNAL_API_RECORDER_MAX_BATCH = 100;
/** Hard ceiling so a stalled database cannot grow the buffer without bound. */
export const EXTERNAL_API_RECORDER_MAX_BUFFER = 1_000;

/**
 * Number of trading sessions `historical-finalize` looks back over. It repairs
 * sessions missed while the scheduler was down, not just the newest session.
 */
export const FINALIZE_LOOKBACK_SESSIONS = 10;

/** Sessions of five-minute volume used to derive the EMA baseline. */
export const EMA_LOOKBACK_SESSIONS = 6;

/** The API call ledger is a debugging surface, not an archive. */
export const API_CALL_RETENTION_DAYS = 90;
