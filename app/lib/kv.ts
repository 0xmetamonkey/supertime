import Redis from 'ioredis';
import { kv as vercelKv } from '@vercel/kv';

type SetOptions = {
  ex?: number;
  px?: number;
  nx?: boolean;
  xx?: boolean;
};

type ZRangeOptions = {
  byScore?: boolean;
  rev?: boolean;
  withScores?: boolean;
};

type ZMemberInput = { score: number; member: unknown };

function isUpstashHost(url: string | undefined): boolean {
  if (!url) return false;
  return url.toLowerCase().includes('upstash.io');
}

/**
 * Resolve the TCP Redis / Valkey connection URL when configured.
 * VALKEY_URL always takes precedence; otherwise any non-Upstash REDIS_URL/KV_URL
 * (or REDIS_URL/KV_URL when Upstash REST env vars are absent) activates ioredis.
 */
export function getTcpRedisUrl(): string | null {
  const valkey = process.env.VALKEY_URL?.trim();
  if (valkey) return valkey;

  const hasUpstashRest = Boolean(
    process.env.KV_REST_API_URL?.trim() && process.env.KV_REST_API_TOKEN?.trim()
  );

  const redisUrl = process.env.REDIS_URL?.trim();
  if (redisUrl && (!isUpstashHost(redisUrl) || !hasUpstashRest)) {
    return redisUrl;
  }

  const kvUrl = process.env.KV_URL?.trim();
  if (kvUrl && (!isUpstashHost(kvUrl) || !hasUpstashRest)) {
    return kvUrl;
  }

  return null;
}

const activeTcpUrl = getTcpRedisUrl();
if (activeTcpUrl && !process.env.KV_URL) {
  process.env.KV_URL = activeTcpUrl;
}

export const isUsingTcpRedis = Boolean(activeTcpUrl);
export const hasKV = Boolean(
  activeTcpUrl ||
    process.env.KV_URL?.trim() ||
    (process.env.KV_REST_API_URL?.trim() && process.env.KV_REST_API_TOKEN?.trim())
);

const globalForRedis = globalThis as typeof globalThis & {
  __supertimeRedis?: Redis;
  __supertimeRedisUrl?: string;
};

function getRedisClient(): Redis {
  const url = getTcpRedisUrl();
  if (!url) {
    throw new Error('[KV] TCP Redis/Valkey URL is not configured.');
  }

  if (globalForRedis.__supertimeRedis && globalForRedis.__supertimeRedisUrl === url) {
    return globalForRedis.__supertimeRedis;
  }

  if (globalForRedis.__supertimeRedis) {
    globalForRedis.__supertimeRedis.disconnect();
  }

  const caPem = process.env.VALKEY_CA_PEM?.trim();
  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: false,
    lazyConnect: true,
    connectTimeout: 8000,
    ...(caPem ? { tls: { ca: caPem } } : {}),
  });

  client.on('error', (err) => {
    console.warn('[Valkey/Redis] Client warning:', err?.message || err);
  });

  globalForRedis.__supertimeRedis = client;
  globalForRedis.__supertimeRedisUrl = url;
  return client;
}

function serializeValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val === undefined) return '';
  return JSON.stringify(val);
}

function parseValue<T = unknown>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as unknown as T;
  }
}

function normalizeHash(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    out[k] = parseValue(v);
  }
  return out;
}

function buildSetArgs(key: string, value: unknown, opts?: SetOptions): (string | number)[] {
  const args: (string | number)[] = [key, serializeValue(value)];
  if (opts?.ex !== undefined) args.push('EX', Math.max(1, Math.floor(opts.ex)));
  if (opts?.px !== undefined) args.push('PX', Math.max(1, Math.floor(opts.px)));
  if (opts?.nx) args.push('NX');
  if (opts?.xx) args.push('XX');
  return args;
}

function buildZRangeArgs(
  key: string,
  min: number | string,
  max: number | string,
  opts?: ZRangeOptions
): (string | number)[] {
  const args: (string | number)[] = [key, min, max];
  if (opts?.byScore) args.push('BYSCORE');
  if (opts?.rev) args.push('REV');
  if (opts?.withScores) args.push('WITHSCORES');
  return args;
}

type PostProcessKind = 'raw' | 'parsed' | 'parsedArray' | 'hash';

function createTcpPipeline(client: Redis) {
  const pipe = client.pipeline();
  const postProcessors: PostProcessKind[] = [];

  const wrapper = {
    get(key: string) {
      pipe.get(key);
      postProcessors.push('parsed');
      return wrapper;
    },
    set(key: string, value: unknown, opts?: SetOptions) {
      const args = buildSetArgs(key, value, opts);
      (pipe as unknown as { set: (...a: (string | number)[]) => unknown }).set(...args);
      postProcessors.push('raw');
      return wrapper;
    },
    del(...keys: string[]) {
      const flat = keys.flat().filter(Boolean);
      if (flat.length > 0) {
        pipe.del(...flat);
        postProcessors.push('raw');
      }
      return wrapper;
    },
    expire(key: string, seconds: number) {
      pipe.expire(key, Math.max(1, Math.floor(seconds)));
      postProcessors.push('raw');
      return wrapper;
    },
    lpush(key: string, ...values: unknown[]) {
      pipe.lpush(key, ...values.map(serializeValue));
      postProcessors.push('raw');
      return wrapper;
    },
    lrange(key: string, start: number, stop: number) {
      pipe.lrange(key, start, stop);
      postProcessors.push('parsedArray');
      return wrapper;
    },
    ltrim(key: string, start: number, stop: number) {
      pipe.ltrim(key, start, stop);
      postProcessors.push('raw');
      return wrapper;
    },
    hincrby(key: string, field: string, increment: number) {
      pipe.hincrby(key, field, increment);
      postProcessors.push('raw');
      return wrapper;
    },
    hgetall(key: string) {
      pipe.hgetall(key);
      postProcessors.push('hash');
      return wrapper;
    },
    scard(key: string) {
      pipe.scard(key);
      postProcessors.push('raw');
      return wrapper;
    },
    sadd(key: string, ...members: unknown[]) {
      pipe.sadd(key, ...members.map(serializeValue));
      postProcessors.push('raw');
      return wrapper;
    },
    zadd(key: string, item: ZMemberInput | number, member?: unknown) {
      if (typeof item === 'object' && item !== null && 'score' in item) {
        pipe.zadd(key, item.score, serializeValue(item.member));
      } else {
        pipe.zadd(key, Number(item), serializeValue(member));
      }
      postProcessors.push('raw');
      return wrapper;
    },
    zrem(key: string, ...members: unknown[]) {
      pipe.zrem(key, ...members.map(serializeValue));
      postProcessors.push('raw');
      return wrapper;
    },
    zincrby(key: string, increment: number, member: unknown) {
      pipe.zincrby(key, increment, serializeValue(member));
      postProcessors.push('raw');
      return wrapper;
    },
    zremrangebyscore(key: string, min: number | string, max: number | string) {
      pipe.zremrangebyscore(key, min, max);
      postProcessors.push('raw');
      return wrapper;
    },
    zrange(key: string, min: number | string, max: number | string, opts?: ZRangeOptions) {
      const args = buildZRangeArgs(key, min, max, opts);
      (pipe as unknown as { zrange: (...a: (string | number)[]) => unknown }).zrange(...args);
      postProcessors.push('parsedArray');
      return wrapper;
    },
    async exec(): Promise<unknown[]> {
      const res = await pipe.exec();
      if (!res) return [];
      return res.map(([err, value], i) => {
        if (err) throw err;
        const kind = postProcessors[i] || 'raw';
        if (kind === 'parsed') return parseValue(value);
        if (kind === 'parsedArray') {
          return Array.isArray(value) ? value.map((item) => parseValue(item)) : [];
        }
        if (kind === 'hash') return normalizeHash(value);
        return value;
      });
    },
  };

  return wrapper;
}

const tcpKv = {
  async get<T = unknown>(key: string): Promise<T | null> {
    const raw = await getRedisClient().get(key);
    return parseValue<T>(raw);
  },

  async mget<T = unknown[]>(...keysOrNested: (string | string[])[]): Promise<T> {
    const keys = keysOrNested.flat().filter(Boolean);
    if (keys.length === 0) return [] as unknown as T;
    const raw = await getRedisClient().mget(...keys);
    return raw.map((item) => parseValue(item)) as unknown as T;
  },

  async set(key: string, value: unknown, opts?: SetOptions): Promise<'OK' | null> {
    const client = getRedisClient() as unknown as {
      set: (...a: (string | number)[]) => Promise<'OK' | null>;
    };
    return client.set(...buildSetArgs(key, value, opts));
  },

  async del(...keysOrNested: (string | string[])[]): Promise<number> {
    const keys = keysOrNested.flat().filter(Boolean);
    if (keys.length === 0) return 0;
    return getRedisClient().del(...keys);
  },

  async keys(pattern: string): Promise<string[]> {
    return getRedisClient().keys(pattern);
  },

  async incr(key: string): Promise<number> {
    return getRedisClient().incr(key);
  },

  async incrby(key: string, amount: number): Promise<number> {
    return getRedisClient().incrby(key, amount);
  },

  async incrbyfloat(key: string, amount: number): Promise<number> {
    const res = await getRedisClient().incrbyfloat(key, amount);
    return Number(res);
  },

  async expire(key: string, seconds: number): Promise<number> {
    return getRedisClient().expire(key, Math.max(1, Math.floor(seconds)));
  },

  async sadd(key: string, ...members: unknown[]): Promise<number> {
    if (members.length === 0) return 0;
    return getRedisClient().sadd(key, ...members.map(serializeValue));
  },

  async srem(key: string, ...members: unknown[]): Promise<number> {
    if (members.length === 0) return 0;
    return getRedisClient().srem(key, ...members.map(serializeValue));
  },

  async scard(key: string): Promise<number> {
    return getRedisClient().scard(key);
  },

  async smembers<T = string[]>(key: string): Promise<T> {
    const raw = await getRedisClient().smembers(key);
    return raw.map((item) => parseValue(item)) as unknown as T;
  },

  async sismember(key: string, member: unknown): Promise<number> {
    return getRedisClient().sismember(key, serializeValue(member));
  },

  async lpush(key: string, ...values: unknown[]): Promise<number> {
    if (values.length === 0) return 0;
    return getRedisClient().lpush(key, ...values.map(serializeValue));
  },

  async lrange<T = unknown>(key: string, start: number, stop: number): Promise<T[]> {
    const raw = await getRedisClient().lrange(key, start, stop);
    return raw.map((item) => parseValue<T>(item) as T);
  },

  async ltrim(key: string, start: number, stop: number): Promise<'OK'> {
    return getRedisClient().ltrim(key, start, stop);
  },

  async hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
    key: string
  ): Promise<T | null> {
    const raw = await getRedisClient().hgetall(key);
    return normalizeHash(raw) as T | null;
  },

  async hincrby(key: string, field: string, amount: number): Promise<number> {
    return getRedisClient().hincrby(key, field, amount);
  },

  async zadd(key: string, item: ZMemberInput | number, member?: unknown): Promise<number> {
    if (typeof item === 'object' && item !== null && 'score' in item) {
      return getRedisClient().zadd(key, item.score, serializeValue(item.member));
    }
    return getRedisClient().zadd(key, Number(item), serializeValue(member));
  },

  async zrem(key: string, ...members: unknown[]): Promise<number> {
    if (members.length === 0) return 0;
    return getRedisClient().zrem(key, ...members.map(serializeValue));
  },

  async zincrby(key: string, increment: number, member: unknown): Promise<number> {
    const res = await getRedisClient().zincrby(key, increment, serializeValue(member));
    return Number(res);
  },

  async zremrangebyscore(
    key: string,
    min: number | string,
    max: number | string
  ): Promise<number> {
    return getRedisClient().zremrangebyscore(key, min, max);
  },

  async zrange<T = unknown[]>(
    key: string,
    min: number | string,
    max: number | string,
    opts?: ZRangeOptions
  ): Promise<T> {
    const client = getRedisClient() as unknown as {
      zrange: (...a: (string | number)[]) => Promise<string[]>;
    };
    const raw = await client.zrange(...buildZRangeArgs(key, min, max, opts));
    return raw.map((item) => parseValue(item)) as unknown as T;
  },

  pipeline() {
    return createTcpPipeline(getRedisClient());
  },
};

export type SupertimeKV = typeof vercelKv;
export const kv: SupertimeKV = (isUsingTcpRedis ? tcpKv : vercelKv) as unknown as SupertimeKV;
