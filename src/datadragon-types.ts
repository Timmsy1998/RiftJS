import type { DataDragonRequestOptions } from './types';
/** Typed Data Dragon content, discovery responses and asset options. */
export interface DataDragonImage { full: string; sprite: string; group: string; x: number; y: number; w: number; h: number }
export interface ChampionStats {
    hp: number; hpperlevel: number; mp: number; mpperlevel: number; movespeed: number;
    armor: number; armorperlevel: number; spellblock: number; spellblockperlevel: number;
    attackrange: number; hpregen: number; hpregenperlevel: number; mpregen: number; mpregenperlevel: number;
    crit: number; critperlevel: number; attackdamage: number; attackdamageperlevel: number;
    attackspeedperlevel: number; attackspeed: number;
}
export interface ChampionSummary {
    version: string; id: string; key: string; name: string; title: string; blurb: string;
    info: { attack: number; defense: number; magic: number; difficulty: number };
    image: DataDragonImage; tags: string[]; partype: string; stats: ChampionStats;
}
export interface ChampionsResponse { type: string; format: string; version: string; data: Record<string, ChampionSummary> }
export interface ItemSummary {
    name: string; description: string; colloq: string; plaintext: string;
    image: DataDragonImage; gold: { base: number; purchasable: boolean; total: number; sell: number };
    tags: string[]; maps: Record<string, boolean>; stats: Record<string, number>;
    from?: string[]; into?: string[]; depth?: number; consumed?: boolean; consumeOnFull?: boolean;
    stacks?: number; inStore?: boolean; hideFromAll?: boolean; requiredChampion?: string;
    requiredAlly?: string; specialRecipe?: number; effect?: Record<string, string>;
}
export interface ItemsResponse {
    type: string; version: string; basic: Partial<ItemSummary>; data: Record<string, ItemSummary>;
    groups: Array<{ id: string; MaxGroupOwnable: string }>;
    tree: Array<{ header: string; tags: string[] }>;
}

export interface DataDragonSpell {
    id: string; name: string; description: string; tooltip: string; maxrank: number;
    cooldown: number[]; cooldownBurn: string; cost: number[]; costBurn: string;
    datavalues: Record<string, number>; effect: Array<number[] | null>; effectBurn: Array<string | null>;
    vars: Array<{ key: string; link: string; coeff: number | number[] }>;
    costType: string; maxammo: string; range: number[] | string; rangeBurn: string;
    image: DataDragonImage; resource: string; leveltip?: { label: string[]; effect: string[] };
}
export interface ChampionDetails extends Omit<ChampionSummary, 'version'> {
    skins: Array<{ id: string; num: number; name: string; chromas: boolean; parentSkin?: number }>;
    lore: string; allytips: string[]; enemytips: string[]; spells: DataDragonSpell[];
    passive: { name: string; description: string; image: DataDragonImage }; recommended: unknown[];
}
export interface ChampionDetailsResponse extends Omit<ChampionsResponse, 'data'> { data: Record<string, ChampionDetails> }
export interface SummonerSpell extends DataDragonSpell { key: string; summonerLevel: number; modes: string[] }
export interface DataDragonCollection<T> { type: string; version: string; data: Record<string, T> }
export type SummonerSpellsResponse = DataDragonCollection<SummonerSpell>;
export type ProfileIconsResponse = DataDragonCollection<{ id: number | string; image: DataDragonImage }>;
export type MapsResponse = DataDragonCollection<{ MapName: string; MapId: string; image: DataDragonImage }>;
export interface Rune { id: number; key: string; icon: string; name: string; shortDesc: string; longDesc: string }
export interface RunePath { id: number; key: string; icon: string; name: string; slots: Array<{ runes: Rune[] }> }
export interface DataDragonRealm {
    n: Record<string, string>; v: string; l: string; cdn: string; dd: string; lg: string;
    css: string; profileiconmax: number; store: string | null;
}
/** Mode identifiers are case-sensitive (for example, classic). */
export interface DataDragonContentOptions extends DataDragonRequestOptions { mode?: string }
export type DataDragonAssetKind = 'champion' | 'item' | 'spell' | 'passive' | 'profileicon' | 'map' | 'sprite';
