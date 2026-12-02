export type MACandidate = {uri: string; name: string; version?: string; available?: boolean; artists?: {name: string}[]; provider_mappings?: {available?: boolean}[]};
// Like the original search hints, normalize whitespace/title and use an
// explicit artist hint rather than substring guesses. Keep MA relevance order.
export function normalizeMA(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}
function artists(item: MACandidate): Set<string> {
  return new Set((item.artists || []).map(x => normalizeMA(x.name)).filter(Boolean));
}
function intersects(a: Set<string>, b: Set<string>) { return [...a].some(x => b.has(x)); }
export function selectMACandidate(items: MACandidate[], title: string, artist?: string): MACandidate {
  const target = normalizeMA(title), hint = normalizeMA(artist || '');
  const seen = new Set<string>();
  const matches = items.filter(item => {
    if (!item.uri || !/^[a-zA-Z0-9_+.-]+:\/\//.test(item.uri) || seen.has(item.uri)) return false;
    seen.add(item.uri);
    if (item.available === false || item.provider_mappings?.length && item.provider_mappings.every(p => p.available === false)) return false;
    // Never turn an unrequested live/remix/cover version into an exact match.
    const version = normalizeMA(item.version || '');
    const name = normalizeMA(item.name || '');
    if (version ? target !== normalizeMA(`${item.name} ${item.version}`) && !(target === name && name.endsWith(version)) : target !== name) return false;
    if (hint && !artists(item).has(hint)) return false;
    return true;
  });
  if (!matches.length) throw Error('ma_not_found');
  if (!hint && matches.length > 1 && matches.every(item => artists(item).size === 0)) throw Error('ambiguous_ma_results');
  // Artist sets can differ across providers for a duet. Only merge connected
  // sets with actual shared artist evidence; unrelated singers stay ambiguous.
  const groups: {names: Set<string>; items: MACandidate[]}[] = [];
  for (const item of matches) {
    const names = artists(item);
    const linked = groups.filter(g => names.size && intersects(g.names, names));
    const group = {names, items: [item]};
    for (const g of linked) { for (const n of g.names) group.names.add(n); group.items.push(...g.items); groups.splice(groups.indexOf(g), 1); }
    groups.push(group);
  }
  // Without an explicit artist, retain MA's relevance ranking among exact
  // title/version matches. Multiple artists are not themselves an error.
  // Explicit artist requests have already been strictly filtered above.
  // Same title/artist/version: first MA-ranked playable URI, not a permanent
  // source lock and never an automatic retry on another provider after a write.
  return matches[0];
}
