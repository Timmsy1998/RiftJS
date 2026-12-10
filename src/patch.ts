/** Choose the highest published build for a game's major/minor patch. Never falls back to another patch. */
export function resolveDataDragonVersion(gameVersion: string, versions: readonly string[]): string {
    if (!/^\d+\.\d+(?:\.\d+)*$/.test(gameVersion)) throw new Error('Invalid game version');
    const patch = gameVersion.split('.').slice(0, 2).map(Number);
    const candidates = versions.filter(version => /^\d+\.\d+\.\d+$/.test(version) && version.split('.').slice(0, 2).every((part, index) => Number(part) === patch[index]));
    candidates.sort((a, b) => Number(b.split('.')[2]) - Number(a.split('.')[2]));
    if (!candidates.length) throw new Error('No Data Dragon build is available for this patch');
    return candidates[0];
}
