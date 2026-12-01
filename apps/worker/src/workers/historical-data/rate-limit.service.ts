import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type {
  RateLimitConfig,
  RateLimitState,
  RateLimiter,
} from '@ai-trading/adapters';
import { RATE_LIMIT_ACQUIRE_SCRIPT, RATE_LIMIT_KEYS } from '@ai-trading/contracts';

/**
 * One Redis-backed budget shared by every worker process. The limiter is
 * global to the provider account, not per process, so four workers cannot
 * each claim the full rate.
 */
@Injectable()
export class RedisRateLimiter implements RateLimiter, OnModuleDestroy {
  private readonly logger = new Logger(RedisRateLimiter.name);
  private readonly redis: Redis;
  private readonly config: RateLimitConfig;

  constructor(config: ConfigService) {
    this.redis = new Redis(
      config.get<string>('REDIS_URL', 'redis://localhost:6379'),
      {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        enableOfflineQueue: false,
      },
    );
    this.config = {
      perSecond: config.get<number>('UPSTOX_RATE_LIMIT_PER_SECOND', 40),
      perMinute: config.get<number>('UPSTOX_RATE_LIMIT_PER_MINUTE', 400),
      per30Minutes: config.get<number>(
        'UPSTOX_RATE_LIMIT_PER_30_MINUTES',
        1600,
      ),
    };
  }

  async acquire(): Promise<void> {
    if (this.redis.status === 'wait') await this.redis.connect();
    for (;;) {
      const member = `${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const result = await this.redis.eval(
        RATE_LIMIT_ACQUIRE_SCRIPT,
        4,
        RATE_LIMIT_KEYS.second,
        RATE_LIMIT_KEYS.minute,
        RATE_LIMIT_KEYS.thirtyMinutes,
        RATE_LIMIT_KEYS.pause,
        String(this.config.perSecond),
        String(this.config.perMinute),
        String(this.config.per30Minutes),
        member,
      );
      const wait = Number(result);
      if (wait <= 0) return;
      this.logger.debug(`Provider budget wait ${Math.round(wait)}ms`);
      await new Promise((resolve) => setTimeout(resolve, Math.max(10, wait)));
    }
  }

  async pause(milliseconds: number): Promise<void> {
    if (this.redis.status === 'wait') await this.redis.connect();
    await this.redis.set(
      RATE_LIMIT_KEYS.pause,
      String(Date.now() + milliseconds),
      'PX',
      milliseconds,
    );
  }

  async state(): Promise<RateLimitState> {
    if (this.redis.status === 'wait') await this.redis.connect();
    const [second, minute, thirty, pause] = await Promise.all([
      this.redis.zcard(RATE_LIMIT_KEYS.second),
      this.redis.zcard(RATE_LIMIT_KEYS.minute),
      this.redis.zcard(RATE_LIMIT_KEYS.thirtyMinutes),
      this.redis.pttl(RATE_LIMIT_KEYS.pause),
    ]);
    return {
      pausedUntil: pause > 0 ? Date.now() + pause : null,
      availableSecond: Math.max(0, this.config.perSecond - second),
      availableMinute: Math.max(0, this.config.perMinute - minute),
      available30Minutes: Math.max(0, this.config.per30Minutes - thirty),
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
