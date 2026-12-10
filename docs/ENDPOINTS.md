# Complete endpoint reference

53 operations verified on 2026-12-10 against [Riot’s official reference](https://developer.riotgames.com/apis). The catalog and declarations are maintained together; `npm run check:coverage` checks for upstream path, method, and authentication changes, additions, and removals.

All methods belong to `RiotAPI`. `options?: EndpointOptions<Query>` accepts `region`, `query`, `signal`, and `cache`. See [README](../README.md) for credentials, rate limits, routing, tournament examples, and permissions. Each method uses its entry in `RiotEndpointQueries` for query options and returns the DTO shown below. All DTOs are exported; optional fields account for mode and patch differences. Types do not validate payloads at runtime. Query generics are abbreviated in the table; the bundled API docs show complete signatures.

Routes: platform = selected game platform; regional = its regional host; account = Americas/Europe/Asia (SEA maps to Asia); tournament = fixed Americas host. `rso` operations require a bearer access token; all others require an API key.

## account-v1

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getAccountByPuuid(puuid: string, options?: EndpointOptions)` | `GET /riot/account/v1/accounts/by-puuid/{puuid}` | account / API key | `AccountV1AccountDto` |
| `getEsportsAccountByPuuid(puuid: string, options?: EndpointOptions)` | `GET /riot/account/v1/accounts/by-puuid/{puuid}` | account / API key | `AccountV1AccountDto` |
| `getAccountByRiotIdParts(gameName: string, tagLine: string, options?: EndpointOptions)` | `GET /riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}` | account / API key | `AccountV1AccountDto` |
| `getEsportsAccountByRiotId(gameName: string, tagLine: string, options?: EndpointOptions)` | `GET /riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}` | account / API key | `AccountV1AccountDto` |
| `getAccountMe(options?: EndpointOptions)` | `GET /riot/account/v1/accounts/me` | account / rso | `AccountV1AccountDto` |
| `getEsportsAccountMe(options?: EndpointOptions)` | `GET /riot/account/v1/accounts/me` | account / rso | `AccountV1AccountDto` |
| `getAccountActiveShard(game: string, puuid: string, options?: EndpointOptions)` | `GET /riot/account/v1/active-shards/by-game/{game}/by-puuid/{puuid}` | account / API key | `AccountV1ActiveShardDto` |
| `getAccountActiveRegion(game: string, puuid: string, options?: EndpointOptions)` | `GET /riot/account/v1/region/by-game/{game}/by-puuid/{puuid}` | account / API key | `AccountV1AccountRegionDTO` |

## champion-mastery-v4

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getChampionMasteriesByPuuid(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/champion-mastery/v4/champion-masteries/by-puuid/{encryptedPUUID}` | platform / API key | `Array<ChampionMasteryV4ChampionMasteryDto>` |
| `getChampionMasteryByPuuid(encryptedPUUID: string, championId: number, options?: EndpointOptions)` | `GET /lol/champion-mastery/v4/champion-masteries/by-puuid/{encryptedPUUID}/by-champion/{championId}` | platform / API key | `ChampionMasteryV4ChampionMasteryDto` |
| `getTopChampionMasteriesByPuuid(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/champion-mastery/v4/champion-masteries/by-puuid/{encryptedPUUID}/top` | platform / API key | `Array<ChampionMasteryV4ChampionMasteryDto>` |
| `getChampionMasteryScoreByPuuid(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/champion-mastery/v4/scores/by-puuid/{encryptedPUUID}` | platform / API key | `number` |

## champion-v3

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getChampionRotation(options?: EndpointOptions)` | `GET /lol/platform/v3/champion-rotations` | platform / API key | `ChampionV3ChampionInfo` |

## clash-v1

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getClashPlayersByPuuid(puuid: string, options?: EndpointOptions)` | `GET /lol/clash/v1/players/by-puuid/{puuid}` | platform / API key | `Array<ClashV1PlayerDto>` |
| `getClashTeam(teamId: string, options?: EndpointOptions)` | `GET /lol/clash/v1/teams/{teamId}` | platform / API key | `ClashV1TeamDto` |
| `getClashTournaments(options?: EndpointOptions)` | `GET /lol/clash/v1/tournaments` | platform / API key | `Array<ClashV1TournamentDto>` |
| `getClashTournamentByTeam(teamId: string, options?: EndpointOptions)` | `GET /lol/clash/v1/tournaments/by-team/{teamId}` | platform / API key | `ClashV1TournamentDto` |
| `getClashTournament(tournamentId: number, options?: EndpointOptions)` | `GET /lol/clash/v1/tournaments/{tournamentId}` | platform / API key | `ClashV1TournamentDto` |

## league-exp-v4

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getLeagueEntriesExpanded(queue: string, tier: string, division: string, options?: EndpointOptions)` | `GET /lol/league-exp/v4/entries/{queue}/{tier}/{division}` | platform / API key | `Array<LeagueExpV4LeagueEntryDTO>` |

## league-v4

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getChallengerLeague(queue: string, options?: EndpointOptions)` | `GET /lol/league/v4/challengerleagues/by-queue/{queue}` | platform / API key | `LeagueV4LeagueListDTO` |
| `getLeagueEntriesByPuuid(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/league/v4/entries/by-puuid/{encryptedPUUID}` | platform / API key | `Array<LeagueV4LeagueEntryDTO>` |
| `getLeagueEntries(queue: string, tier: string, division: string, options?: EndpointOptions)` | `GET /lol/league/v4/entries/{queue}/{tier}/{division}` | platform / API key | `Array<LeagueV4LeagueEntryDTO>` |
| `getGrandmasterLeague(queue: string, options?: EndpointOptions)` | `GET /lol/league/v4/grandmasterleagues/by-queue/{queue}` | platform / API key | `LeagueV4LeagueListDTO` |
| `getMasterLeague(queue: string, options?: EndpointOptions)` | `GET /lol/league/v4/masterleagues/by-queue/{queue}` | platform / API key | `LeagueV4LeagueListDTO` |

## lol-challenges-v1

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getChallengeConfigs(options?: EndpointOptions)` | `GET /lol/challenges/v1/challenges/config` | platform / API key | `Array<LolChallengesV1ChallengeConfigInfoDto>` |
| `getChallengePercentiles(options?: EndpointOptions)` | `GET /lol/challenges/v1/challenges/percentiles` | platform / API key | `Record<number, Record<number, Record<string, number>>>` |
| `getChallengeConfig(challengeId: number, options?: EndpointOptions)` | `GET /lol/challenges/v1/challenges/{challengeId}/config` | platform / API key | `LolChallengesV1ChallengeConfigInfoDto` |
| `getChallengeLeaderboard(challengeId: number, level: string, options?: EndpointOptions)` | `GET /lol/challenges/v1/challenges/{challengeId}/leaderboards/by-level/{level}` | platform / API key | `Array<LolChallengesV1ApexPlayerInfoDto>` |
| `getChallengePercentilesById(challengeId: number, options?: EndpointOptions)` | `GET /lol/challenges/v1/challenges/{challengeId}/percentiles` | platform / API key | `Record<string, number>` |
| `getChallengePlayerData(puuid: string, options?: EndpointOptions)` | `GET /lol/challenges/v1/player-data/{puuid}` | platform / API key | `LolChallengesV1PlayerInfoDto` |

## lol-rso-match-v1

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getRsoMatchIds(options?: EndpointOptions)` | `GET /lol/rso-match/v1/matches/ids` | regional / rso | `Array<string>` |
| `getRsoMatch(matchId: string, options?: EndpointOptions)` | `GET /lol/rso-match/v1/matches/{matchId}` | regional / rso | `MatchV5MatchDto` |
| `getRsoMatchTimeline(matchId: string, options?: EndpointOptions)` | `GET /lol/rso-match/v1/matches/{matchId}/timeline` | regional / rso | `MatchV5TimelineDto` |

## lol-status-v4

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getPlatformStatus(options?: EndpointOptions)` | `GET /lol/status/v4/platform-data` | platform / API key | `LolStatusV4PlatformDataDto` |

## match-v5

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getMatchIdsByPuuid(puuid: string, options?: EndpointOptions)` | `GET /lol/match/v5/matches/by-puuid/{puuid}/ids` | regional / API key | `Array<string>` |
| `getMatchReplays(options?: EndpointOptions)` | `GET /lol/match/v5/matches/replays` | regional / rso | `MatchV5ReplayDTO` |
| `getMatch(matchId: string, options?: EndpointOptions)` | `GET /lol/match/v5/matches/{matchId}` | regional / API key | `MatchV5MatchDto` |
| `getMatchTimeline(matchId: string, options?: EndpointOptions)` | `GET /lol/match/v5/matches/{matchId}/timeline` | regional / API key | `MatchV5TimelineDto` |

Replay access uses the RSO player identified by `accessToken`, with no PUUID argument or query parameters. Use `new RiotAPI({ accessToken }).getMatchReplays({ region: 'EUROPE' })`. This replaces the removed `getMatchReplaysByPuuid(puuid)` / `match-v5.getReplay` operation; the current dispatcher ID is `match-v5.getReplayByAccessToken`. The response contains `total` and `matchFileURLs`.

## spectator-v5

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getCurrentGameByPuuid(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/spectator/v5/active-games/by-summoner/{encryptedPUUID}` | platform / API key | `SpectatorV5CurrentGameInfo` |

## summoner-v4

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `getSummoner(encryptedPUUID: string, options?: EndpointOptions)` | `GET /lol/summoner/v4/summoners/by-puuid/{encryptedPUUID}` | platform / API key | `SummonerV4SummonerDTO` |
| `getSummonerMe(options?: EndpointOptions)` | `GET /lol/summoner/v4/summoners/me` | platform / rso | `SummonerV4SummonerDTO` |

## tournament-stub-v5

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `createTournamentStubCodes(body: TournamentCodeParameters, tournamentId: number, count?: number, options?: EndpointOptions)` | `POST /lol/tournament-stub/v5/codes` | tournament / API key | `Array<string>` |
| `getTournamentStubCode(tournamentCode: string, options?: EndpointOptions)` | `GET /lol/tournament-stub/v5/codes/{tournamentCode}` | tournament / API key | `TournamentStubV5TournamentCodeV5DTO` |
| `getTournamentStubLobbyEvents(tournamentCode: string, options?: EndpointOptions)` | `GET /lol/tournament-stub/v5/lobby-events/by-code/{tournamentCode}` | tournament / API key | `TournamentStubV5LobbyEventV5DTOWrapper` |
| `registerTournamentStubProvider(body: TournamentProvider, options?: EndpointOptions)` | `POST /lol/tournament-stub/v5/providers` | tournament / API key | `number` |
| `registerTournamentStub(body: TournamentRegistration, options?: EndpointOptions)` | `POST /lol/tournament-stub/v5/tournaments` | tournament / API key | `number` |

## tournament-v5

| Method signature | HTTP path | Route / auth | Return |
| --- | --- | --- | --- |
| `createTournamentCodes(body: TournamentCodeParameters, tournamentId: number, count?: number, options?: EndpointOptions)` | `POST /lol/tournament/v5/codes` | tournament / API key | `Array<string>` |
| `getTournamentCode(tournamentCode: string, options?: EndpointOptions)` | `GET /lol/tournament/v5/codes/{tournamentCode}` | tournament / API key | `TournamentV5TournamentCodeV5DTO` |
| `updateTournamentCode(tournamentCode: string, body: TournamentCodeUpdate, options?: EndpointOptions)` | `PUT /lol/tournament/v5/codes/{tournamentCode}` | tournament / API key | `void` |
| `getTournamentGames(tournamentCode: string, options?: EndpointOptions)` | `GET /lol/tournament/v5/games/by-code/{tournamentCode}` | tournament / API key | `Array<TournamentV5TournamentGamesV5>` |
| `getTournamentLobbyEvents(tournamentCode: string, options?: EndpointOptions)` | `GET /lol/tournament/v5/lobby-events/by-code/{tournamentCode}` | tournament / API key | `TournamentV5LobbyEventV5DTOWrapper` |
| `registerTournamentProvider(body: TournamentProvider, options?: EndpointOptions)` | `POST /lol/tournament/v5/providers` | tournament / API key | `number` |
| `registerTournament(body: TournamentRegistration, options?: EndpointOptions)` | `POST /lol/tournament/v5/tournaments` | tournament / API key | `number` |

## Generic calls

`callEndpoint<T>(id, params?, options?)` takes a typed catalog ID (e.g. `tournament-v5.updateCode`), a record of named path parameters, and endpoint options plus an optional `body`. It cannot call arbitrary URLs. `RIOT_ENDPOINTS` exposes all IDs alongside named wrapper metadata. Generic response types do not perform runtime validation.
