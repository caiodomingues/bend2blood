import { type Body, type Def, type DefId, type Local, type Program, type Rhs, entry_defs, test_binds } from "./ir.ts";

type Owned = Body<"owned">;
type If = Extract<Owned, { $: "if" }>;

export function visit(b: Owned, f: (b: Owned) => void): void {
  f(b);
  if ("k" in b) visit(b.k, f);
  if (b.$ === "if") {
    visit(b.yes, f);
    if (b.no) visit(b.no, f);
  }
}

export function repeats(b: Owned): boolean {
  let found = false;
  visit(b, (x) => found ||= x.$ === "again");
  return found;
}

/** Stands for the function that applies closures. */
const APPLY = "";

export type Calls = {
  /** Defs that can call themselves again through others. A closure call may reach any code. */
  cyclic: ReadonlySet<DefId>;
  /** Some of those, at least one on every cycle. All have parameters. */
  checks: ReadonlySet<DefId>;
  /** Defs that must know how deep they run: they fork, or lead to a cycle. */
  depths: ReadonlySet<DefId>;
  /** Defs that lead to a fork without a closure call. */
  forking: ReadonlySet<DefId>;
  /** Defs that a fork calls. */
  branches: ReadonlySet<DefId>;
  /** Defs to copy into their callers. */
  inlined: ReadonlySet<DefId>;
  /** How many levels of the stack limit a call from each def costs. */
  weights: ReadonlyMap<DefId, number>;
};

export function call_graph(p: Program<"owned">): Calls {
  const to = new Map<DefId, Set<DefId>>([[APPLY, new Set(p.codes)]]);
  const forks = new Set<DefId>();
  const branches = new Set<DefId>();
  for (const d of p.defs) {
    const out = new Set<DefId>();
    to.set(d.id, out);
    visit(d.body, (b) => {
      if (b.$ === "fork") {
        forks.add(d.id);
        b.calls.forEach((c) => branches.add(c.f));
      }
      for (const e of rhs_of(b)) if (e.$ === "call") out.add(e.f); else if (e.$ === "apply") out.add(APPLY);
    });
  }
  const reach = (from: DefId, through_apply: boolean) => {
    const seen = new Set<DefId>();
    const todo = [...to.get(from)!];
    for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
      if (seen.has(k) || (k === APPLY && !through_apply)) continue;
      seen.add(k);
      todo.push(...to.get(k)!);
    }
    return seen;
  };
  const some = (of: ReadonlySet<DefId>, f: (k: DefId) => boolean) => [...of].some(f);
  const pick = (f: (d: DefId) => boolean) => new Set(p.defs.map((d) => d.id).filter(f));
  const all = new Map(p.defs.map((d) => [d.id, reach(d.id, true)]));
  const cyclic = pick((d) => all.get(d)!.has(d));
  const deep = (k: DefId) => k === APPLY || cyclic.has(k) || forks.has(k);
  const copied = inlined(p, cyclic);
  return {
    cyclic,
    branches,
    inlined: copied,
    weights: weights(p, copied),
    checks: heads(p, to),
    depths: pick((d) => deep(d) || some(all.get(d)!, deep)),
    forking: pick((d) => forks.has(d) || some(reach(d, false), (k) => forks.has(k))),
  };
}

/**
 * Every cycle has an edge back to a def that a depth-first walk is still
 * inside of, so one end of each such edge is enough. An end without
 * parameters cannot be handed over; then its callers do.
 */
function heads(p: Program<"owned">, to: ReadonlyMap<DefId, ReadonlySet<DefId>>): Set<DefId> {
  const out = new Set<DefId>();
  const unfit = new Set<DefId>([APPLY, ...p.defs.filter((d) => d.params.length === 0).map((d) => d.id)]);
  const add = (from: DefId, f: DefId) => {
    const fit = [f, from].find((k) => !unfit.has(k));
    if (fit !== undefined) return void out.add(fit);
    const seen = new Set<DefId>();
    const fits: DefId[] = [];
    const todo = [from];
    for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
      if (seen.has(k)) continue;
      seen.add(k);
      for (const [caller, ks] of to) if (ks.has(k)) (unfit.has(caller) ? todo : fits).push(caller);
    }
    fits.forEach((k) => out.add(k));
  };
  const open = new Map<DefId, boolean>();
  for (const { id: root } of p.defs) {
    if (open.has(root)) continue;
    open.set(root, true);
    const path = [{ id: root, next: [...to.get(root)!] }];
    for (let top = path.at(-1); top; top = path.at(-1)) {
      const f = top.next.pop();
      if (f === undefined) {
        open.set(top.id, false);
        path.pop();
      } else if (!open.has(f)) {
        open.set(f, true);
        path.push({ id: f, next: [...to.get(f)!] });
      } else if (open.get(f)) {
        add(top.id, f);
      }
    }
  }
  return out;
}

/** Largest def copied into every caller, in IR nodes, with the defs copied into it. */
const SMALL = 200;

/**
 * Blood compiles functions apart, and LLVM takes heap access for expensive, so
 * on its own it copies too few defs into their callers.
 */
function inlined(p: Program<"owned">, cyclic: ReadonlySet<DefId>): Set<DefId> {
  const defs = new Map(p.defs.map((d) => [d.id, d]));
  const out = new Set<DefId>();
  const sizes = new Map<DefId, number>();
  const kept = new Set([...cyclic, ...p.codes, ...entry_defs(p)]);
  const size = (id: DefId): number => {
    const hit = sizes.get(id);
    if (hit !== undefined) return hit;
    const d = defs.get(id)!;
    let n = 0;
    visit(d.body, (b) => {
      n += 1;
      for (const e of rhs_of(b)) {
        if (e.$ === "node") n += e.xs.length;
        if (e.$ === "call" && !cyclic.has(e.f)) n += size(e.f) * Number(out.has(e.f));
      }
    });
    sizes.set(id, n);
    if (!kept.has(id) && n <= SMALL) out.add(id);
    return n;
  };
  p.defs.forEach((d) => cyclic.has(d.id) || size(d.id));
  return out;
}

/**
 * Locals that fit in one level, with those of the defs copied into a def. An
 * estimate: a level is about 1 KiB of stack and a local at most 8 bytes, but
 * LLVM also saves values of its own.
 */
const LEVEL = 64;

function weights(p: Program<"owned">, copied: ReadonlySet<DefId>): Map<DefId, number> {
  const defs = new Map(p.defs.map((d) => [d.id, d]));
  const sizes = new Map<DefId, number>();
  const size = (id: DefId): number => {
    const hit = sizes.get(id);
    if (hit !== undefined) return hit;
    const d = defs.get(id)!;
    let n = d.params.length;
    visit(d.body, (b) => {
      if (b.$ === "let") n += 1;
      if (b.$ === "lets" || b.$ === "fork") n += b.vs.length;
      if (b.$ === "if") n += test_binds(b.t).length;
      for (const e of rhs_of(b)) if (e.$ === "call" && copied.has(e.f)) n += size(e.f);
    });
    sizes.set(id, n);
    return n;
  };
  return new Map(p.defs.map((d) => [d.id, 1 + Math.floor(size(d.id) / LEVEL)]));
}

const rhs_of = (b: Owned): Rhs[] =>
  b.$ === "let" || b.$ === "lets" || b.$ === "ret" ? [b.e] : b.$ === "fork" ? b.calls : [];

/** Most IR nodes of a path that is copied into every caller. */
const LIGHT = 24;

/** A test that ends the def when it answers `yes`, and what then runs. */
export type Exit = { s: Local; t: If["t"]; yes: boolean; how: If["how"]; spare: Local | null; body: Owned };

/**
 * The first tests of a def that lead to a short path without recursion, and
 * what is left when all of them fail. Null if there are none, or if the rest
 * is as short.
 */
export function exits(d: Def<"owned">, cyclic: ReadonlySet<DefId>): { tests: Exit[]; rest: Owned } | null {
  const light = (x: Owned): boolean => {
    let n = 0;
    let ok = true;
    visit(x, (y) => {
      n += 1;
      ok &&= y.$ !== "fork" && y.$ !== "again" && !rhs_of(y).some((e) => e.$ === "apply" || (e.$ === "call" && cyclic.has(e.f)));
    });
    return ok && n <= LIGHT;
  };
  const tests: Exit[] = [];
  const go = (x: Owned): Owned => {
    if (x.$ !== "if" || !x.no) return x;
    const { s, t, how, spare } = x;
    if (light(x.yes)) {
      tests.push({ s, t, yes: true, how, spare, body: x.yes });
      return go(x.no);
    }
    if (light(x.no)) {
      tests.push({ s, t, yes: false, how, spare, body: x.no });
      return { ...x, no: null };
    }
    return x;
  };
  const rest = go(d.body);
  if (tests.length === 0 || light(rest)) return null;
  // a loop comes back to the tests
  return { tests, rest: repeats(d.body) ? d.body : rest };
}
