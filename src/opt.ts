import { type Atom, type Body, type Call, type Def, type DefId, type Local, type Program, type Rhs, type Shape, free, rhs_atoms, test_binds } from "./ir.ts";

/** Largest def copied into every caller, in IR nodes. One with a single call is always copied. */
const SMALL = 16;
/** A def stops taking in others at this size. */
const LARGE = 400;

/** Tag of Base's Tuple, which array reads answer with. */
const TUPLE = 0;
/** Operations that answer (array, value), and versions that borrow the array and answer only the value. */
export const READS: ReadonlyMap<string, string> = new Map([
  ["array_get", "array_read"], ["array_get_unchecked", "array_read"],
  ["array_swap", "array_exchange"], ["array_size", "array_length"],
  ["array_get_word", "array_read_word"], ["array_get_unchecked_word", "array_read_word"],
  ["array_swap_word", "array_exchange_word"],
]);

/** What is known of a local: how it was built, or its value. */
type Known = Extract<Rhs, { $: "node" | "clo" }> | { $: "word"; n: bigint };

/**
 * Copies small defs into their callers, then drops what that makes needless:
 * matches on a constructor built nearby, that constructor, and closures that
 * are applied where they are made.
 */
export function optimize(p: Program<"raw">): Program<"raw"> {
  const words = new Set(p.words);
  const records = new Map(p.records);
  const source = new Map(p.defs.map((d) => [d.id, d]));
  const done = new Map<DefId, Def<"raw">>();
  const loops = cyclic(p);
  const calls = new Map<DefId, number>();
  for (const d of p.defs) each_call(d.body, (f) => calls.set(f, (calls.get(f) ?? 0) + 1));
  // words may name locals that no def has
  let next = 0;
  const seen = (v: Local) => { next = Math.max(next, v + 1); };
  words.forEach(seen);
  records.forEach((_, v) => seen(v));
  p.defs.forEach((d) => [...d.params, ...binders(d.body)].forEach(seen));

  const fresh = (v: Local): Local => {
    if (words.has(v)) words.add(next);
    const r = records.get(v);
    if (r) records.set(next, r);
    return next++;
  };
  const learn = (v: Local, s: Shape | null | undefined) => {
    if (s === "word") words.add(v);
    else if (s) records.set(v, s);
  };

  function optimized(id: DefId): Def<"raw"> {
    const hit = done.get(id);
    if (hit) return hit;
    const d = source.get(id)!;
    let room = LARGE;

    /** The callee if it can be copied here. Only a tail call can take one that branches. */
    const copied = (f: DefId, tail: boolean): Def<"raw"> | null => {
      if (loops.has(f)) return null;
      const c = optimized(f);
      const n = size(c.body);
      if (n > room || (n > SMALL && calls.get(f)! > 1) || !(tail || straight(c.body))) return null;
      room -= n;
      return c;
    };

    type Env = ReadonlyMap<Local, Atom>;
    type Facts = ReadonlyMap<Local, Known>;
    const at = (env: Env, a: Atom): Atom => a.$ === "var" ? env.get(a.v) ?? a : a;

    const rename = (env: Env, facts: Facts, e: Rhs): Rhs => {
      if (e.$ === "text") return e;
      if (e.$ === "atom") return { $: "atom", a: at(env, e.a) };
      if (e.$ === "apply") {
        const [f, x] = e.xs.map((a) => at(env, a));
        const clo = f.$ === "var" ? facts.get(f.v) : undefined;
        if (clo?.$ === "clo") return { $: "call", f: clo.code, xs: [...clo.xs, x] };
        return { $: "apply", xs: [f, x] };
      }
      return { ...e, xs: e.xs.map((a) => at(env, a)) } as Rhs;
    };

    /** Copies b with new names. ret says what follows where b would return. */
    const go = (b: Body<"raw">, env: Env, facts: Facts, ret: null | ((e: Rhs, facts: Facts) => Body<"raw">)): Body<"raw"> => {
      switch (b.$) {
        case "absurd": return b;
        case "again": return { $: "again", xs: b.xs.map((a) => at(env, a)) };
        case "ret": {
          const e = rename(env, facts, b.e);
          if (ret) return ret(e, facts);
          const c = e.$ === "call" ? copied(e.f, true) : null;
          return c ? go(c.body, params(c, (e as Call).xs), facts, null) : { $: "ret", e };
        }
        case "let": return bind(b.v, rename(env, facts, b.e), env, facts, (env, facts) => go(b.k, env, facts, ret));
        case "fork": {
          const vs = b.vs.map(fresh);
          const inner = new Map(env);
          b.vs.forEach((v, i) => inner.set(v, { $: "var", v: vs[i] }));
          return { $: "fork", vs, calls: b.calls.map((c) => ({ ...c, xs: c.xs.map((a) => at(env, a)) })), k: go(b.k, inner, facts, ret) };
        }
        case "lets": {
          const e = rename(env, facts, b.e) as Call;
          return binds(b.vs, e, env, facts, (env, facts) => go(b.k, env, facts, ret));
        }
        case "if": {
          const s = at(env, { $: "var", v: b.s });
          const known = s.$ === "word" ? s : facts.get(s.v);
          const fields = known && taken(b.t, known);
          if (fields) {
            const inner = new Map(env);
            test_binds(b.t).forEach((v, i) => inner.set(v, fields[i]));
            return go(b.yes, inner, facts, ret);
          }
          if (fields === null) return b.no ? go(b.no, env, facts, ret) : { $: "absurd" };
          if (s.$ === "word") throw new Error("a match on a word that is not one");
          const inner = new Map(env);
          const t = { ...b.t };
          const named = (v: Local) => {
            const w = fresh(v);
            inner.set(v, { $: "var", v: w });
            return w;
          };
          if (t.$ === "ctor") {
            const fields = b.no ? null : records.get(s.v)?.fields;
            t.binds = t.binds.map(named);
            t.binds.forEach((v, i) => learn(v, fields?.[i]));
          }
          else if (t.$ === "succ") t.pred = named(t.pred);
          else if (t.$ === "bits") [t.low, t.rest] = [named(t.low), named(t.rest)];
          else if (t.$ === "leaf") t.value = named(t.value);
          else if (t.$ === "halves") [t.low, t.high] = [named(t.low), named(t.high)];
          return { $: "if", s: s.v, t, yes: go(b.yes, inner, facts, ret), no: b.no && go(b.no, env, facts, ret) };
        }
      }
    };

    const bind = (v: Local, e: Rhs, env: Env, facts: Facts, k: (env: Env, facts: Facts) => Body<"raw">): Body<"raw"> => {
      if (e.$ === "atom") return k(new Map(env).set(v, e.a), facts);
      if (e.$ === "call") {
        const c = copied(e.f, false);
        if (c) return go(c.body, params(c, e.xs), facts, (r, facts) => bind(v, r, env, facts, k));
      }
      const read_op = e.$ === "op" ? READS.get(e.op) : undefined;
      if (e.$ === "op" && read_op) {
        const w = next++;
        learn(w, records.get(v)?.fields[1]);
        const read: Rhs = { $: "borrow", op: read_op, xs: e.xs };
        return { $: "let", v: w, e: read, k: bind(v, { $: "node", tag: TUPLE, xs: [e.xs[0], { $: "var", v: w }] }, env, facts, k) };
      }
      const w = fresh(v);
      const rest = k(new Map(env).set(v, { $: "var", v: w }), e.$ === "node" || e.$ === "clo" ? new Map(facts).set(w, e) : facts);
      return { $: "let", v: w, e, k: rest };
    };

    const binds = (vs: Local[], e: Rhs, env: Env, facts: Facts, k: (env: Env, facts: Facts) => Body<"raw">): Body<"raw"> => {
      if (e.$ === "many") return k(new Map([...env, ...vs.map((v, i) => [v, e.xs[i]] as const)]), facts);
      if (e.$ !== "call") throw new Error(`${e.$} answers one value where many are bound`);
      const c = copied(e.f, false);
      if (c) return go(c.body, params(c, e.xs), facts, (r, facts) => binds(vs, r, env, facts, k));
      const ws = vs.map(fresh);
      return { $: "lets", vs: ws, e, k: k(new Map([...env, ...vs.map((v, i) => [v, { $: "var", v: ws[i] }] as const)]), facts) };
    };

    const params = (c: Def<"raw">, xs: Atom[]): Env => new Map(c.params.map((v, i) => [v, xs[i]]));

    const out = { ...d, body: prune(go(d.body, new Map(), new Map(), null)) };
    done.set(id, out);
    return out;
  }

  p.defs.forEach((d) => optimized(d.id));
  return reachable({ ...p, words, records, defs: p.defs.map((d) => done.get(d.id)!) });
}

/** The fields if the test holds, null if it fails, undefined if only running can tell. */
function taken(t: Extract<Body<"raw">, { $: "if" }>["t"], k: Known): Atom[] | null | undefined {
  const word = (n: bigint): Atom => ({ $: "word", n });
  if (k.$ === "node") {
    if (t.$ !== "ctor") return undefined;
    return t.binds.length > 0 && t.tag === k.tag ? k.xs : null;
  }
  if (k.$ === "clo") return undefined;
  switch (t.$) {
    case "ctor": return t.binds.length === 0 && BigInt(t.tag) === k.n ? [] : null;
    case "zero": return k.n === 0n ? [] : null;
    case "succ": return k.n === 0n ? null : [word(k.n - 1n)];
    case "bits": return [word(k.n & 1n), word(k.n >> 1n)];
    default: return undefined;
  }
}

/** Builds v = e as late as possible, so a path that does not use v never does. */
function place(v: Local, e: Rhs, k: Body<"raw">): Body<"raw"> {
  const uses = (xs: Atom[]) => xs.some((a) => a.$ === "var" && a.v === v);
  if (k.$ === "let" && !uses(rhs_atoms(k.e))) return { ...k, k: place(v, e, k.k) };
  if (k.$ === "lets" && !uses(k.e.xs)) return { ...k, k: place(v, e, k.k) };
  if (k.$ === "fork" && !k.calls.some((c) => uses(c.xs))) return { ...k, k: place(v, e, k.k) };
  if (k.$ === "if" && k.s !== v) {
    const branch = (b: Body<"raw">) => free(b).has(v) ? place(v, e, b) : b;
    return { ...k, yes: branch(k.yes), no: k.no && branch(k.no) };
  }
  return { $: "let", v, e, k };
}

/** Drops constructors and closures that nothing uses. */
function prune(b: Body<"raw">): Body<"raw"> {
  const used = new Set<Local>();
  const use = (xs: Atom[]) => xs.forEach((a) => a.$ === "var" && used.add(a.v));
  const go = (b: Body<"raw">): Body<"raw"> => {
    switch (b.$) {
      case "let": {
        const k = go(b.k);
        const builds = b.e.$ === "node" || b.e.$ === "clo";
        if (builds && !used.has(b.v)) return k;
        use(rhs_atoms(b.e));
        return builds ? place(b.v, b.e, k) : { ...b, k };
      }
      case "lets": {
        const k = go(b.k);
        use(b.e.xs);
        return { ...b, k };
      }
      case "fork": {
        const k = go(b.k);
        b.calls.forEach((c) => use(c.xs));
        return { ...b, k };
      }
      case "if": {
        const yes = go(b.yes);
        const no = b.no && go(b.no);
        used.add(b.s);
        return { ...b, yes, no };
      }
      case "ret":
        use(rhs_atoms(b.e));
        return b;
      case "again":
        use(b.xs);
        return b;
      case "absurd": return b;
    }
  };
  return go(b);
}

export function walk(b: Body<"raw">, f: (b: Body<"raw">) => void): void {
  f(b);
  if ("k" in b) walk(b.k, f);
  if (b.$ === "if") {
    walk(b.yes, f);
    if (b.no) walk(b.no, f);
  }
}

function size(b: Body<"raw">): number {
  let n = 0;
  walk(b, () => n++);
  return n;
}

const straight = (b: Body<"raw">): boolean =>
  b.$ === "ret" || ("k" in b && straight(b.k)) || (b.$ === "if" && !b.no && straight(b.yes));

export function binders(b: Body<"raw">): Local[] {
  const out: Local[] = [];
  walk(b, (x) => {
    if (x.$ === "let") out.push(x.v);
    if (x.$ === "fork" || x.$ === "lets") out.push(...x.vs);
    if (x.$ === "if") out.push(...test_binds(x.t));
  });
  return out;
}

/** Every def that b calls, or makes a closure of. */
function each_call(b: Body<"raw">, f: (id: DefId) => void): void {
  const rhs = (e: Rhs) => {
    if (e.$ === "call") f(e.f);
    if (e.$ === "clo") f(e.code);
  };
  walk(b, (x) => {
    if (x.$ === "let" || x.$ === "lets" || x.$ === "ret") rhs(x.e);
    if (x.$ === "fork") x.calls.forEach(rhs);
  });
}

/**
 * Defs on a cycle of calls, or that repeat. A closure counts as a call, since
 * applying it where it is made becomes one.
 */
function cyclic(p: Program<"raw">): ReadonlySet<DefId> {
  const group = cyclic_groups(p);
  const size = new Map<number, number>();
  group.forEach((g) => size.set(g, (size.get(g) ?? 0) + 1));
  const out = new Set<DefId>();
  for (const d of p.defs) {
    if (size.get(group.get(d.id)!)! > 1) out.add(d.id);
    each_call(d.body, (f) => f === d.id && out.add(f));
    walk(d.body, (b) => b.$ === "again" && out.add(d.id));
  }
  return out;
}

/** Defs that can reach each other get the same number. */
export function cyclic_groups(p: Program<"raw">): ReadonlyMap<DefId, number> {
  const out = new Map<DefId, number>();
  const to = new Map(p.defs.map((d) => {
    const ids = new Set<DefId>();
    each_call(d.body, (f) => ids.add(f));
    return [d.id, [...ids]] as const;
  }));
  // Tarjan's algorithm, with its own stack since programs can nest deeply
  const index = new Map<DefId, number>();
  const low = new Map<DefId, number>();
  const open = new Set<DefId>();
  const order: DefId[] = [];
  for (const { id: root } of p.defs) {
    if (index.has(root)) continue;
    const work: { id: DefId; i: number }[] = [];
    const enter = (id: DefId) => {
      index.set(id, index.size);
      low.set(id, index.get(id)!);
      open.add(id);
      order.push(id);
      work.push({ id, i: 0 });
    };
    enter(root);
    while (work.length > 0) {
      const top = work.at(-1)!;
      const f = to.get(top.id)![top.i++];
      if (f !== undefined) {
        if (!index.has(f)) enter(f);
        else if (open.has(f)) low.set(top.id, Math.min(low.get(top.id)!, index.get(f)!));
        continue;
      }
      work.pop();
      const up = work.at(-1);
      if (up) low.set(up.id, Math.min(low.get(up.id)!, low.get(top.id)!));
      if (low.get(top.id) !== index.get(top.id)) continue;
      const number = index.get(top.id)!;
      for (const id of order.splice(order.indexOf(top.id))) {
        open.delete(id);
        out.set(id, number);
      }
    }
  }
  return out;
}

function reachable(p: Program<"raw">): Program<"raw"> {
  const defs = new Map(p.defs.map((d) => [d.id, d]));
  const seen = new Set<DefId>();
  const work = p.entry.$ === "io" ? [p.entry.main, p.entry.emit] : [p.entry.main, p.entry.show];
  while (work.length > 0) {
    const id = work.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    each_call(defs.get(id)!.body, (f) => work.push(f));
  }
  return { ...p, defs: p.defs.filter((d) => seen.has(d.id)), codes: p.codes.filter((id) => seen.has(id)) };
}
