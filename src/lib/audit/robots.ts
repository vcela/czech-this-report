/**
 * robots.txt the way RFC 9309 and Google define it: groups naming the same agent
 * are merged, a bot follows only its own group (else `*`), the longest matching
 * rule wins and Allow wins a tie. `*` and `$` work in paths.
 */
type Rule = { allow: boolean; path: string };

function rulesFor(robots: string, agent: string): Rule[] {
  const groups = new Map<string, Rule[]>();
  let current: string[] = [];
  let lastWasAgent = false;
  for (const raw of robots.replace(/^\uFEFF/, "").split(/\r?\n|\r/)) {
    const m = raw.replace(/#.*$/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      if (!lastWasAgent) current = [];
      const name = m[2].toLowerCase();
      current.push(name);
      if (!groups.has(name)) groups.set(name, []);
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      lastWasAgent = false;
      // An empty Disallow means "nothing is disallowed", so there is no rule to add.
      if (m[2]) for (const a of current) groups.get(a)!.push({ allow: key === "allow", path: m[2] });
    }
  }
  return groups.get(agent.toLowerCase()) ?? groups.get("*") ?? [];
}

function matches(pattern: string, path: string): boolean {
  const end = pattern.endsWith("$");
  const parts = (end ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  // Plain scanning instead of a RegExp: the pattern comes from a stranger's server.
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    const last = i === parts.length - 1;
    if (end && last) return path.length - parts[i].length >= at && path.endsWith(parts[i]);
    const found = path.indexOf(parts[i], at);
    if (found < 0) return false;
    at = found + parts[i].length;
  }
  return !end || at === path.length;
}

export function robotsAllows(robots: string | null, agent: string, path = "/"): boolean {
  if (!robots) return true;
  let best: Rule | null = null;
  for (const r of rulesFor(robots, agent)) {
    if (!matches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}
