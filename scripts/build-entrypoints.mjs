import { writeFile } from 'node:fs/promises';

// Share the CommonJS implementation so mixed import/require consumers use the same classes.
await writeFile(new URL('../dist/index.mjs', import.meta.url), `import api from './index.js';
export const { RiotAPI, DataDragon, RiotAPIError, RIOT_ENDPOINTS, MemoryCacheAdapter, RedisCacheAdapter, RedisRateLimiter, ResponseValidationError, validateResponse, importMatches, syncMatches, isRiotAPIError, getRiotErrorKind, isAuthenticationError, isNotFoundError, isRateLimitError, isUpstreamError, isRetryableError, resolveDataDragonVersion } = api;
export default api;
`);
await writeFile(new URL('../dist/index.d.mts', import.meta.url), "import * as api from './index.js';\nexport * from './index.js';\nexport default api;\n");

await writeFile(new URL('../dist/testing.mjs', import.meta.url), `import testing from './testing.js';
export const { MockRiotAPI, createMockRiotAPI, createAccountFixture, createSummonerFixture, createMatchFixture } = testing;
export default testing;
`);
await writeFile(new URL('../dist/testing.d.mts', import.meta.url), "import * as testing from './testing.js';\nexport * from './testing.js';\nexport default testing;\n");
