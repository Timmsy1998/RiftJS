import { RiotTransport } from '../transport';
import type { DataDragonEndpointMethods, DataDragonRequestOptions } from '../types';
import type { DataDragonContentOptions, DataDragonAssetKind } from '../datadragon-types';

type BaseURLResolver = string | ((options?: DataDragonRequestOptions) => string | Promise<string>);
const root = 'https://ddragon.leagueoflegends.com';
const segment = (value: string, name: string): string => {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error(`Invalid Data Dragon ${name}`);
    return value;
};
const modePath = (options?: DataDragonContentOptions): string => options?.mode === undefined ? '' : `/mode/${segment(options.mode, 'mode')}`;
const imagePath = (path: string): string => {
    if (typeof path !== 'string' || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.(png|jpg)$/.test(path)) throw new Error('Invalid Data Dragon image path');
    return path;
};

export default function dataDragonEndpoints(baseURLOrResolver: BaseURLResolver, client = new RiotTransport('', { rateLimits: [] }, 'datadragon')): DataDragonEndpointMethods {
    const resolveBaseURL = async (options?: DataDragonRequestOptions): Promise<string> => typeof baseURLOrResolver === 'function' ? baseURLOrResolver(options) : baseURLOrResolver;
    const get = async <T>(url: string, endpoint: string, options?: DataDragonRequestOptions): Promise<T> =>
        (await client.request<T>({ ...options, url, method: 'GET' }, false, `datadragon.${endpoint}`)).data;
    const data = async <T>(file: string, endpoint: string, options?: DataDragonContentOptions): Promise<T> => {
        const mode = modePath(options);
        return get<T>(`${await resolveBaseURL(options)}${mode}/${file}.json`, endpoint, options);
    };
    return {
        getChampions: options => data('champion', 'getChampions', options),
        getChampion: async (id, options) => data(`champion/${segment(id, 'champion ID')}`, 'getChampion', options),
        getItems: options => data('item', 'getItems', options),
        getSummonerSpells: options => data('summoner', 'getSummonerSpells', options),
        getRunes: options => data('runesReforged', 'getRunes', options),
        getProfileIcons: options => data('profileicon', 'getProfileIcons', options),
        getMaps: options => data('map', 'getMaps', options),
        getVersions: options => get(`${root}/api/versions.json`, 'getVersions', options),
        getLanguages: options => get(`${root}/cdn/languages.json`, 'getLanguages', options),
        getRealm: async (realm, options) => get(`${root}/realms/${segment(realm, 'realm').toLowerCase()}.json`, 'getRealm', options),
        async getAssetUrl(kind: DataDragonAssetKind, filename: string, options?: DataDragonContentOptions) {
            if (!['champion', 'item', 'spell', 'passive', 'profileicon', 'map', 'sprite'].includes(kind)) throw new Error('Invalid Data Dragon asset kind');
            const file = imagePath(filename);
            if (file.includes('/')) throw new Error('Invalid Data Dragon asset filename');
            const mode = modePath(options);
            const base = (await resolveBaseURL(options)).replace(/\/data\/[^/]+$/, '');
            return `${base}/img${mode}/${kind}/${file}`;
        },
        getRuneIconUrl: path => `${root}/cdn/img/${imagePath(path)}`,
    };
}
