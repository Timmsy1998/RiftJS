import { RiotAPI } from '@timmsy/riftjs';
import type { RiotAPIOptions, LolStatusV4PlatformDataDto } from '@timmsy/riftjs';
const options: RiotAPIOptions = { apiKey: 'test', loadEnv: false };
const status: Promise<LolStatusV4PlatformDataDto> = new RiotAPI(options).getPlatformStatus();
void status;
