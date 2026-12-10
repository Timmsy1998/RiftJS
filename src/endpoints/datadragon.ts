import axios from 'axios';
import type { DataDragonEndpointMethods } from '../types';
import type { DataDragonContentOptions, DataDragonAssetKind } from '../datadragon-types';

type BaseURLResolver = string | (() => string | Promise<string>);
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

export default function dataDragonEndpoints(baseURLOrResolver: BaseURLResolver): DataDragonEndpointMethods {
    const resolveBaseURL = async (): Promise<string> => typeof baseURLOrResolver === 'function' ? baseURLOrResolver() : baseURLOrResolver;
    const get = async <T>(url: string): Promise<T> => {
        try {
            return (await axios.get<T>(url, { timeout: 10000, maxRedirects: 0 })).data;
        } catch {
            throw new Error('DataDragon request failed');
        }
    };
    const data = async <T>(file: string, options?: DataDragonContentOptions): Promise<T> => {
        const mode = modePath(options);
        return get<T>(`${await resolveBaseURL()}${mode}/${file}.json`);
    };
    return {
        getChampions: options => data('champion', options),
        getChampion: async (id, options) => data(`champion/${segment(id, 'champion ID')}`, options),
        getItems: () => data('item'),
        getSummonerSpells: () => data('summoner'),
        getRunes: () => data('runesReforged'),
        getProfileIcons: () => data('profileicon'),
        getMaps: () => data('map'),
        getVersions: () => get(`${root}/api/versions.json`),
        getLanguages: () => get(`${root}/cdn/languages.json`),
        getRealm: async realm => get(`${root}/realms/${segment(realm, 'realm').toLowerCase()}.json`),
        async getAssetUrl(kind: DataDragonAssetKind, filename: string, options?: DataDragonContentOptions) {
            if (!['champion', 'item', 'spell', 'passive', 'profileicon', 'map', 'sprite'].includes(kind)) throw new Error('Invalid Data Dragon asset kind');
            const file = imagePath(filename);
            if (file.includes('/')) throw new Error('Invalid Data Dragon asset filename');
            const mode = modePath(options);
            const base = (await resolveBaseURL()).replace(/\/data\/[^/]+$/, '');
            return `${base}/img${mode}/${kind}/${file}`;
        },
        getRuneIconUrl: path => `${root}/cdn/img/${imagePath(path)}`,
    };
}
