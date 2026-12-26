/**
 * Where each old plugin name leads: a current plugin, or null if the plugin was removed.
 * Follows chains, so `a → b → c` sends `a` to `c`.
 */
export function resolveRenames(renames: Record<string, string | null>, plugins: string[]) {
  const resolved = new Map<string, string | null>();
  for (const old of Object.keys(renames)) {
    if (plugins.includes(old)) continue;
    const seen = new Set<string>();
    let name: string | null = old;
    while (name !== null && !plugins.includes(name)) {
      if (seen.has(name) || !Object.hasOwn(renames, name)) {
        throw new Error(`.claude-plugin/marketplace.json: renames: "${old}" leads to "${name}", which is not a plugin`);
      }
      seen.add(name);
      name = renames[name] ?? null;
    }
    resolved.set(old, name);
  }
  return resolved;
}
