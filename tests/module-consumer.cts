import { RiotAPI } from '@timmsy/riftjs';
import type { RiotAPIOptions, LolStatusV4PlatformDataDto } from '@timmsy/riftjs';
const options: RiotAPIOptions = { apiKey: 'test', loadEnv: false };
const status: Promise<LolStatusV4PlatformDataDto> = new RiotAPI(options).getPlatformStatus();
void status;
import { createMockRiotAPI, createAccountFixture } from '@timmsy/riftjs/testing';
const mock = createMockRiotAPI({ 'account-v1.getByPuuid': createAccountFixture() });
mock.getAccountByPuuid('id').then(account => { const name: string | undefined = account.gameName; return name; });
