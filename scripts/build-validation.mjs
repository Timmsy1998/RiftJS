import ts from 'typescript';
import { writeFile } from 'node:fs/promises';

// Generate validators from the published types, including optional properties and map values.
const program = ts.createProgram(['src/responses.ts', 'src/datadragon-types.ts'], { strict: true, target: ts.ScriptTarget.ES2020 });
const checker = program.getTypeChecker();
const definitions = {};
const ids = new Map();
function shape(type) {
    const flags = type.flags;
    if (flags & ts.TypeFlags.StringLiteral) return { const: type.value };
    if (flags & ts.TypeFlags.NumberLiteral) return { const: type.value };
    if (flags & ts.TypeFlags.BooleanLiteral) return { const: type.intrinsicName === 'true' };
    if (flags & ts.TypeFlags.String) return { type: 'string' };
    if (flags & ts.TypeFlags.Number) return { type: 'number' };
    if (flags & ts.TypeFlags.Boolean) return { type: 'boolean' };
    if (flags & ts.TypeFlags.Null) return { type: 'null' };
    if (flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)) return { type: 'undefined' };
    if (flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return {};
    if (ids.has(type)) return { ref: ids.get(type) };
    const id = String(ids.size);
    ids.set(type, id);
    let result;
    if (type.isUnion()) result = { anyOf: type.types.map(shape) };
    else if (checker.isArrayType(type)) result = { type: 'array', items: shape(checker.getTypeArguments(type)[0]) };
    else {
        const properties = Object.fromEntries(checker.getPropertiesOfType(type).map(symbol => {
            const value = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? symbol.declarations[0]);
            return [symbol.name, { optional: !!(symbol.flags & ts.SymbolFlags.Optional), schema: shape(value) }];
        }));
        const index = checker.getIndexTypeOfType(type, ts.IndexKind.String) ?? checker.getIndexTypeOfType(type, ts.IndexKind.Number);
        result = { type: 'object', properties, ...(index ? { values: shape(index) } : {}) };
    }
    definitions[id] = result;
    return { ref: id };
}
function exported(file, name) {
    const source = program.getSourceFile(file);
    const symbol = checker.getExportsOfModule(checker.getSymbolAtLocation(source)).find(s => s.name === name);
    if (!symbol) throw new Error('Missing response type: ' + name);
    return checker.getDeclaredTypeOfSymbol(symbol);
}
const responses = exported('src/responses.ts', 'RiotEndpointResponses');
const endpoints = Object.fromEntries(checker.getPropertiesOfType(responses).map(symbol => [symbol.name, shape(checker.getTypeOfSymbolAtLocation(symbol, symbol.declarations[0]))]));
for (const [method, name] of Object.entries({ getChampions: 'ChampionsResponse', getChampion: 'ChampionDetailsResponse', getItems: 'ItemsResponse', getSummonerSpells: 'SummonerSpellsResponse', getRunes: 'RunePath', getProfileIcons: 'ProfileIconsResponse', getMaps: 'MapsResponse', getRealm: 'DataDragonRealm' })) {
    const schema = shape(exported('src/datadragon-types.ts', name));
    endpoints['datadragon.' + method] = method === 'getRunes' ? { type: 'array', items: schema } : schema;
}
for (const method of ['getVersions', 'getLanguages']) endpoints['datadragon.' + method] = { type: 'array', items: { type: 'string' } };
await writeFile('src/response-schemas.json', JSON.stringify({ endpoints, definitions }) + '\n');
