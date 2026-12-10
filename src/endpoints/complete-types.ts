import type { RiotEndpointResponses, RiotEndpointQueries } from '../responses';
import type { EndpointOptions, TournamentCodeParameters, TournamentCodeUpdate, TournamentProvider, TournamentRegistration } from '../types';

export interface CompleteEndpointMethods {
    getAccountByPuuid(puuid: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getByPuuid']>): Promise<RiotEndpointResponses['account-v1.getByPuuid']>;
    getEsportsAccountByPuuid(puuid: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getByPuuidEsports']>): Promise<RiotEndpointResponses['account-v1.getByPuuidEsports']>;
    getAccountByRiotIdParts(gameName: string, tagLine: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getByRiotId']>): Promise<RiotEndpointResponses['account-v1.getByRiotId']>;
    getEsportsAccountByRiotId(gameName: string, tagLine: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getByRiotIdEsports']>): Promise<RiotEndpointResponses['account-v1.getByRiotIdEsports']>;
    getAccountMe(options?: EndpointOptions<RiotEndpointQueries['account-v1.getByAccessToken']>): Promise<RiotEndpointResponses['account-v1.getByAccessToken']>;
    getEsportsAccountMe(options?: EndpointOptions<RiotEndpointQueries['account-v1.getByAccessTokenEsports']>): Promise<RiotEndpointResponses['account-v1.getByAccessTokenEsports']>;
    getAccountActiveShard(game: string, puuid: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getActiveShard']>): Promise<RiotEndpointResponses['account-v1.getActiveShard']>;
    getAccountActiveRegion(game: string, puuid: string, options?: EndpointOptions<RiotEndpointQueries['account-v1.getActiveRegion']>): Promise<RiotEndpointResponses['account-v1.getActiveRegion']>;
    getChampionMasteriesByPuuid(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['champion-mastery-v4.getAllChampionMasteriesByPUUID']>): Promise<RiotEndpointResponses['champion-mastery-v4.getAllChampionMasteriesByPUUID']>;
    getChampionMasteryByPuuid(encryptedPUUID: string, championId: number, options?: EndpointOptions<RiotEndpointQueries['champion-mastery-v4.getChampionMasteryByPUUID']>): Promise<RiotEndpointResponses['champion-mastery-v4.getChampionMasteryByPUUID']>;
    getTopChampionMasteriesByPuuid(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['champion-mastery-v4.getTopChampionMasteriesByPUUID']>): Promise<RiotEndpointResponses['champion-mastery-v4.getTopChampionMasteriesByPUUID']>;
    getChampionMasteryScoreByPuuid(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['champion-mastery-v4.getChampionMasteryScoreByPUUID']>): Promise<RiotEndpointResponses['champion-mastery-v4.getChampionMasteryScoreByPUUID']>;
    getChampionRotation(options?: EndpointOptions<RiotEndpointQueries['champion-v3.getChampionInfo']>): Promise<RiotEndpointResponses['champion-v3.getChampionInfo']>;
    getClashPlayersByPuuid(puuid: string, options?: EndpointOptions<RiotEndpointQueries['clash-v1.getPlayersByPUUID']>): Promise<RiotEndpointResponses['clash-v1.getPlayersByPUUID']>;
    getClashTeam(teamId: string, options?: EndpointOptions<RiotEndpointQueries['clash-v1.getTeamById']>): Promise<RiotEndpointResponses['clash-v1.getTeamById']>;
    getClashTournaments(options?: EndpointOptions<RiotEndpointQueries['clash-v1.getTournaments']>): Promise<RiotEndpointResponses['clash-v1.getTournaments']>;
    getClashTournamentByTeam(teamId: string, options?: EndpointOptions<RiotEndpointQueries['clash-v1.getTournamentByTeam']>): Promise<RiotEndpointResponses['clash-v1.getTournamentByTeam']>;
    getClashTournament(tournamentId: number, options?: EndpointOptions<RiotEndpointQueries['clash-v1.getTournamentById']>): Promise<RiotEndpointResponses['clash-v1.getTournamentById']>;
    getLeagueEntriesExpanded(queue: string, tier: string, division: string, options?: EndpointOptions<RiotEndpointQueries['league-exp-v4.getLeagueEntries']>): Promise<RiotEndpointResponses['league-exp-v4.getLeagueEntries']>;
    getChallengerLeague(queue: string, options?: EndpointOptions<RiotEndpointQueries['league-v4.getChallengerLeague']>): Promise<RiotEndpointResponses['league-v4.getChallengerLeague']>;
    getLeagueEntriesByPuuid(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['league-v4.getLeagueEntriesByPUUID']>): Promise<RiotEndpointResponses['league-v4.getLeagueEntriesByPUUID']>;
    getLeagueEntries(queue: string, tier: string, division: string, options?: EndpointOptions<RiotEndpointQueries['league-v4.getLeagueEntries']>): Promise<RiotEndpointResponses['league-v4.getLeagueEntries']>;
    getGrandmasterLeague(queue: string, options?: EndpointOptions<RiotEndpointQueries['league-v4.getGrandmasterLeague']>): Promise<RiotEndpointResponses['league-v4.getGrandmasterLeague']>;
    getMasterLeague(queue: string, options?: EndpointOptions<RiotEndpointQueries['league-v4.getMasterLeague']>): Promise<RiotEndpointResponses['league-v4.getMasterLeague']>;
    getChallengeConfigs(options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getAllChallengeConfigs']>): Promise<RiotEndpointResponses['lol-challenges-v1.getAllChallengeConfigs']>;
    getChallengePercentiles(options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getAllChallengePercentiles']>): Promise<RiotEndpointResponses['lol-challenges-v1.getAllChallengePercentiles']>;
    getChallengeConfig(challengeId: number, options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getChallengeConfigs']>): Promise<RiotEndpointResponses['lol-challenges-v1.getChallengeConfigs']>;
    getChallengeLeaderboard(challengeId: number, level: string, options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getChallengeLeaderboards']>): Promise<RiotEndpointResponses['lol-challenges-v1.getChallengeLeaderboards']>;
    getChallengePercentilesById(challengeId: number, options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getChallengePercentiles']>): Promise<RiotEndpointResponses['lol-challenges-v1.getChallengePercentiles']>;
    getChallengePlayerData(puuid: string, options?: EndpointOptions<RiotEndpointQueries['lol-challenges-v1.getPlayerData']>): Promise<RiotEndpointResponses['lol-challenges-v1.getPlayerData']>;
    getRsoMatchIds(options?: EndpointOptions<RiotEndpointQueries['lol-rso-match-v1.getMatchIds']>): Promise<RiotEndpointResponses['lol-rso-match-v1.getMatchIds']>;
    getRsoMatch(matchId: string, options?: EndpointOptions<RiotEndpointQueries['lol-rso-match-v1.getMatch']>): Promise<RiotEndpointResponses['lol-rso-match-v1.getMatch']>;
    getRsoMatchTimeline(matchId: string, options?: EndpointOptions<RiotEndpointQueries['lol-rso-match-v1.getTimeline']>): Promise<RiotEndpointResponses['lol-rso-match-v1.getTimeline']>;
    getPlatformStatus(options?: EndpointOptions<RiotEndpointQueries['lol-status-v4.getPlatformData']>): Promise<RiotEndpointResponses['lol-status-v4.getPlatformData']>;
    getMatchIdsByPuuid(puuid: string, options?: EndpointOptions<RiotEndpointQueries['match-v5.getMatchIdsByPUUID']>): Promise<RiotEndpointResponses['match-v5.getMatchIdsByPUUID']>;
    getMatchReplays(options?: EndpointOptions<RiotEndpointQueries['match-v5.getReplayByAccessToken']>): Promise<RiotEndpointResponses['match-v5.getReplayByAccessToken']>;
    getMatch(matchId: string, options?: EndpointOptions<RiotEndpointQueries['match-v5.getMatch']>): Promise<RiotEndpointResponses['match-v5.getMatch']>;
    getMatchTimeline(matchId: string, options?: EndpointOptions<RiotEndpointQueries['match-v5.getTimeline']>): Promise<RiotEndpointResponses['match-v5.getTimeline']>;
    getCurrentGameByPuuid(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['spectator-v5.getCurrentGameInfoByPuuid']>): Promise<RiotEndpointResponses['spectator-v5.getCurrentGameInfoByPuuid']>;
    getSummoner(encryptedPUUID: string, options?: EndpointOptions<RiotEndpointQueries['summoner-v4.getByPUUID']>): Promise<RiotEndpointResponses['summoner-v4.getByPUUID']>;
    getSummonerMe(options?: EndpointOptions<RiotEndpointQueries['summoner-v4.getByAccessToken']>): Promise<RiotEndpointResponses['summoner-v4.getByAccessToken']>;
    createTournamentStubCodes(body: TournamentCodeParameters, tournamentId: number, count?: number, options?: EndpointOptions<RiotEndpointQueries['tournament-stub-v5.createTournamentCode']>): Promise<RiotEndpointResponses['tournament-stub-v5.createTournamentCode']>;
    getTournamentStubCode(tournamentCode: string, options?: EndpointOptions<RiotEndpointQueries['tournament-stub-v5.getTournamentCode']>): Promise<RiotEndpointResponses['tournament-stub-v5.getTournamentCode']>;
    getTournamentStubLobbyEvents(tournamentCode: string, options?: EndpointOptions<RiotEndpointQueries['tournament-stub-v5.getLobbyEventsByCode']>): Promise<RiotEndpointResponses['tournament-stub-v5.getLobbyEventsByCode']>;
    registerTournamentStubProvider(body: TournamentProvider, options?: EndpointOptions<RiotEndpointQueries['tournament-stub-v5.registerProviderData']>): Promise<RiotEndpointResponses['tournament-stub-v5.registerProviderData']>;
    registerTournamentStub(body: TournamentRegistration, options?: EndpointOptions<RiotEndpointQueries['tournament-stub-v5.registerTournament']>): Promise<RiotEndpointResponses['tournament-stub-v5.registerTournament']>;
    createTournamentCodes(body: TournamentCodeParameters, tournamentId: number, count?: number, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.createTournamentCode']>): Promise<RiotEndpointResponses['tournament-v5.createTournamentCode']>;
    getTournamentCode(tournamentCode: string, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.getTournamentCode']>): Promise<RiotEndpointResponses['tournament-v5.getTournamentCode']>;
    updateTournamentCode(tournamentCode: string, body: TournamentCodeUpdate, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.updateCode']>): Promise<RiotEndpointResponses['tournament-v5.updateCode']>;
    getTournamentGames(tournamentCode: string, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.getGames']>): Promise<RiotEndpointResponses['tournament-v5.getGames']>;
    getTournamentLobbyEvents(tournamentCode: string, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.getLobbyEventsByCode']>): Promise<RiotEndpointResponses['tournament-v5.getLobbyEventsByCode']>;
    registerTournamentProvider(body: TournamentProvider, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.registerProviderData']>): Promise<RiotEndpointResponses['tournament-v5.registerProviderData']>;
    registerTournament(body: TournamentRegistration, options?: EndpointOptions<RiotEndpointQueries['tournament-v5.registerTournament']>): Promise<RiotEndpointResponses['tournament-v5.registerTournament']>;
}

export type RiotEndpointId =
    | 'account-v1.getByPuuid'
    | 'account-v1.getByPuuidEsports'
    | 'account-v1.getByRiotId'
    | 'account-v1.getByRiotIdEsports'
    | 'account-v1.getByAccessToken'
    | 'account-v1.getByAccessTokenEsports'
    | 'account-v1.getActiveShard'
    | 'account-v1.getActiveRegion'
    | 'champion-mastery-v4.getAllChampionMasteriesByPUUID'
    | 'champion-mastery-v4.getChampionMasteryByPUUID'
    | 'champion-mastery-v4.getTopChampionMasteriesByPUUID'
    | 'champion-mastery-v4.getChampionMasteryScoreByPUUID'
    | 'champion-v3.getChampionInfo'
    | 'clash-v1.getPlayersByPUUID'
    | 'clash-v1.getTeamById'
    | 'clash-v1.getTournaments'
    | 'clash-v1.getTournamentByTeam'
    | 'clash-v1.getTournamentById'
    | 'league-exp-v4.getLeagueEntries'
    | 'league-v4.getChallengerLeague'
    | 'league-v4.getLeagueEntriesByPUUID'
    | 'league-v4.getLeagueEntries'
    | 'league-v4.getGrandmasterLeague'
    | 'league-v4.getMasterLeague'
    | 'lol-challenges-v1.getAllChallengeConfigs'
    | 'lol-challenges-v1.getAllChallengePercentiles'
    | 'lol-challenges-v1.getChallengeConfigs'
    | 'lol-challenges-v1.getChallengeLeaderboards'
    | 'lol-challenges-v1.getChallengePercentiles'
    | 'lol-challenges-v1.getPlayerData'
    | 'lol-rso-match-v1.getMatchIds'
    | 'lol-rso-match-v1.getMatch'
    | 'lol-rso-match-v1.getTimeline'
    | 'lol-status-v4.getPlatformData'
    | 'match-v5.getMatchIdsByPUUID'
    | 'match-v5.getReplayByAccessToken'
    | 'match-v5.getMatch'
    | 'match-v5.getTimeline'
    | 'spectator-v5.getCurrentGameInfoByPuuid'
    | 'summoner-v4.getByPUUID'
    | 'summoner-v4.getByAccessToken'
    | 'tournament-stub-v5.createTournamentCode'
    | 'tournament-stub-v5.getTournamentCode'
    | 'tournament-stub-v5.getLobbyEventsByCode'
    | 'tournament-stub-v5.registerProviderData'
    | 'tournament-stub-v5.registerTournament'
    | 'tournament-v5.createTournamentCode'
    | 'tournament-v5.getTournamentCode'
    | 'tournament-v5.updateCode'
    | 'tournament-v5.getGames'
    | 'tournament-v5.getLobbyEventsByCode'
    | 'tournament-v5.registerProviderData'
    | 'tournament-v5.registerTournament';

/** Infer the response and query options from the catalog ID. Explicit type arguments are caller assertions. */
export interface EndpointDispatcher {
    <Id extends RiotEndpointId>(id: Id, params?: Record<string, string | number>, options?: EndpointOptions<RiotEndpointQueries[NoInfer<Id>]> & { body?: unknown }): Promise<RiotEndpointResponses[Id]>;
    <T = never>(id: [T] extends [never] ? never : RiotEndpointId, params?: Record<string, string | number>, options?: EndpointOptions & { body?: unknown }): Promise<T>;
}
