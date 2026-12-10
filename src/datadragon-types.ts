/** Data Dragon's versioned champion summary and item JSON responses. */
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
