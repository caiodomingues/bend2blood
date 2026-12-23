import { type Atom, type Body, type Call, type Def, type DefId, type Local, type Program, type Rec, type Rhs, type Shape, rhs_atoms } from "./ir.ts";
import { READS, binders, optimize, walk } from "./opt.ts";

/** Each round opens one more level of records in records. */
const ROUNDS = 4;
/** A def stops getting new parameters at this many. */
const MAX_PARAMS = 24;
const MAX_MANY = 8;

type Raw = Body<"raw">;
type Nodes = ReadonlyMap<Local, Atom[]>;
/** What changes in one round: parameters to pass as fields, and defs that answer fields. */
type Plan = { params: ReadonlyMap<DefId, ReadonlyMap<number, Rec>>; many: ReadonlyMap<DefId, Rec> };

/**
 * Optimizes p, and passes records between defs as separate fields where that
 * saves building them. A loop that carries a pair then allocates nothing.
 */
export function flatten(p: Program<"raw">): Program<"raw"> {
  let q = optimize(p);
  for (let i = 0; i < ROUNDS; i++) {
    const plan = make_plan(q);
    if (plan.params.size === 0 && plan.many.size === 0) break;
    q = optimize(apply_plan(q, plan));
  }
  return q;
}

/** Visits b with the constructors that are in scope at each place. */
function scan(b: Raw, nodes: Nodes, f: (b: Raw, nodes: Nodes) => void): void {
  f(b, nodes);
  if (b.$ === "let") scan(b.k, b.e.$ === "node" ? new Map(nodes).set(b.v, b.e.xs) : nodes, f);
  else if ("k" in b) scan(b.k, nodes, f);
  else if (b.$ === "if") {
    scan(b.yes, nodes, f);
    if (b.no) scan(b.no, nodes, f);
  }
}

function repeats(b: Raw): boolean {
  let found = false;
  walk(b, (x) => found ||= x.$ === "again");
  return found;
}

function make_plan(p: Program<"raw">): Plan {
  // a closure stores its captures one by one and gets one argument, so the
  // code it points to keeps its signature
  const fixed = new Set<DefId>(p.entry.$ === "io" ? [p.entry.main, p.entry.emit] : [p.entry.main, p.entry.show]);
  for (const d of p.defs) {
    walk(d.body, (b) => (b.$ === "let" || b.$ === "ret") && b.e.$ === "clo" && fixed.add(b.e.code));
  }
  return { params: plan_params(p, fixed), many: plan_many(p, new Set([...fixed, ...p.codes])) };
}

/**
 * A parameter is worth opening if the def matches on it, or loops with a new
 * one each time. It must not need the record again, except after its last turn.
 */
function plan_params(p: Program<"raw">, fixed: ReadonlySet<DefId>): Plan["params"] {
  type Param = { d: Def<"raw">; rec: Rec; useful: boolean; passed: [DefId, number][] };
  const all = new Map<string, Param>();
  const key = (f: DefId, i: number) => `${i} ${f}`;
  for (const d of p.defs) {
    if (fixed.has(d.id)) continue;
    let count = d.params.length;
    d.params.forEach((v, i) => {
      const rec = p.records.get(v);
      if (!rec) return;
      const x = param_use(d, v, i);
      count += rec.fields.length - 1;
      if (x && count <= MAX_PARAMS) all.set(key(d.id, i), { d, rec, ...x });
    });
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const [k, x] of all) {
      if (x.passed.every(([f, i]) => all.has(key(f, i)))) continue;
      all.delete(k);
      changed = true;
    }
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const x of all.values()) {
      if (x.useful || !x.passed.some(([f, i]) => all.get(key(f, i))!.useful)) continue;
      x.useful = changed = true;
    }
  }
  const out = new Map<DefId, Map<number, Rec>>();
  for (const [k, x] of all) {
    if (!x.useful) continue;
    const at = out.get(x.d.id) ?? new Map<number, Rec>();
    out.set(x.d.id, at.set(Number(k.slice(0, k.indexOf(" "))), x.rec));
  }
  return out;
}

/** Null if d needs the record itself. `passed`: the parameters that get it whole. */
function param_use(d: Def<"raw">, v: Local, at: number): { useful: boolean; passed: [DefId, number][] } | null {
  const is_v = (a: Atom) => a.$ === "var" && a.v === v;
  let useful = false;
  let loops = false;
  scan(d.body, new Map(), (b, nodes) => {
    if (b.$ === "if" && b.s === v) useful = true;
    if (b.$ !== "again") return;
    const a = b.xs[at];
    if (a.$ === "var" && nodes.has(a.v)) loops = true;
  });
  let whole = false;
  const passed: [DefId, number][] = [];
  const call = (e: Call) => e.xs.forEach((a, i) => is_v(a) && passed.push([e.f, i]));
  scan(d.body, new Map(), (b) => {
    if (b.$ === "again") whole ||= b.xs.some((a, i) => i !== at && is_v(a));
    else if (b.$ === "fork") b.calls.forEach(call);
    else if (b.$ === "lets") call(b.e);
    else if (b.$ === "let" || b.$ === "ret") {
      if (b.e.$ === "call") call(b.e);
      else if (rhs_atoms(b.e).some(is_v)) whole ||= !loops || repeats(b);
    }
  });
  return whole ? null : { useful: useful || loops, passed };
}

/** A def answers fields if some path of it builds the record at the end. */
function plan_many(p: Program<"raw">, fixed: ReadonlySet<DefId>): Plan["many"] {
  const out = new Map<DefId, Rec>();
  const tails = new Map<DefId, Set<DefId>>();
  for (const d of p.defs) {
    if (!d.record || d.many !== null || fixed.has(d.id) || d.record.fields.length > MAX_MANY) continue;
    const to = new Set<DefId>();
    tails.set(d.id, to);
    const rec = d.record;
    scan(d.body, new Map(), (b, nodes) => {
      if (b.$ !== "ret") return;
      if (b.e.$ === "call") to.add(b.e.f);
      else if (built(b.e, nodes)) out.set(d.id, rec);
    });
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const d of p.defs) {
      const to = tails.get(d.id);
      if (!to || out.has(d.id) || ![...to].some((f) => out.has(f))) continue;
      out.set(d.id, d.record!);
      changed = true;
    }
  }
  return out;
}

const built = (e: Rhs, nodes: Nodes) =>
  e.$ === "node" || (e.$ === "op" && READS.has(e.op)) || (e.$ === "atom" && e.a.$ === "var" && nodes.has(e.a.v));

function apply_plan(p: Program<"raw">, plan: Plan): Program<"raw"> {
  const words = new Set(p.words);
  const records = new Map(p.records);
  let next = 0;
  const seen = (v: Local) => { next = Math.max(next, v + 1); };
  words.forEach(seen);
  records.forEach((_, v) => seen(v));
  p.defs.forEach((d) => [...d.params, ...binders(d.body)].forEach(seen));

  const local = (s: Shape | null): Local => {
    if (s === "word") words.add(next);
    else if (s) records.set(next, s);
    return next++;
  };
  const vars = (vs: Local[]): Atom[] => vs.map((v) => ({ $: "var", v }));

  /** Takes a record apart for k. The optimizer removes the match if it can see the record being built. */
  const open = (a: Atom, rec: Rec, k: (xs: Atom[]) => Raw): Raw => {
    if (a.$ === "word") return { $: "absurd" };
    const binds = rec.fields.map(local);
    return { $: "if", s: a.v, t: { $: "ctor", tag: rec.tag, binds }, yes: k(vars(binds)), no: null };
  };
  const open_args = (f: DefId, xs: Atom[], k: (xs: Atom[]) => Raw): Raw => {
    const at = plan.params.get(f);
    if (!at) return k(xs);
    const go = (i: number, done: Atom[]): Raw => {
      if (i === xs.length) return k(done);
      const rec = at.get(i);
      return rec ? open(xs[i], rec, (ys) => go(i + 1, [...done, ...ys])) : go(i + 1, [...done, xs[i]]);
    };
    return go(0, []);
  };
  const open_calls = (cs: Call[], k: (cs: Call[]) => Raw): Raw => {
    const go = (i: number, done: Call[]): Raw =>
      i === cs.length ? k(done) : open_args(cs[i].f, cs[i].xs, (xs) => go(i + 1, [...done, { ...cs[i], xs }]));
    return go(0, []);
  };

  function rewrite(d: Def<"raw">): Def<"raw"> {
    const many = plan.many.get(d.id);

    const ret = (e: Rhs): Raw => {
      if (e.$ === "call") {
        const rec = plan.many.get(e.f);
        return open_args(e.f, e.xs, (xs) => {
          const c: Call = { ...e, xs };
          if (!rec === !many) return { $: "ret", e: c };
          if (many) return opened(c, many);
          const vs = rec!.fields.map(local);
          return { $: "lets", vs, e: c, k: { $: "ret", e: { $: "node", tag: rec!.tag, xs: vars(vs) } } };
        });
      }
      if (!many) return { $: "ret", e };
      return e.$ === "node" ? { $: "ret", e: { $: "many", xs: e.xs } } : opened(e, many);
    };
    const opened = (e: Rhs, rec: Rec): Raw => {
      const v = local(rec);
      return { $: "let", v, e, k: open({ $: "var", v }, rec, (xs) => ({ $: "ret", e: { $: "many", xs } })) };
    };

    const go = (b: Raw): Raw => {
      switch (b.$) {
        case "absurd": return b;
        case "again": return open_args(d.id, b.xs, (xs) => ({ $: "again", xs }));
        case "ret": return ret(b.e);
        case "if": return { ...b, yes: go(b.yes), no: b.no && go(b.no) };
        case "fork": return open_calls(b.calls, (calls) => ({ ...b, calls, k: go(b.k) }));
        case "lets": return open_calls([b.e], ([e]) => ({ ...b, e, k: go(b.k) }));
        case "let": {
          const { v, e } = b;
          if (e.$ !== "call") return { ...b, k: go(b.k) };
          const rec = plan.many.get(e.f);
          return open_args(e.f, e.xs, (xs) => {
            if (!rec) return { $: "let", v, e: { ...e, xs }, k: go(b.k) };
            const vs = rec.fields.map(local);
            return { $: "lets", vs, e: { ...e, xs }, k: { $: "let", v, e: { $: "node", tag: rec.tag, xs: vars(vs) }, k: go(b.k) } };
          });
        }
      }
    };

    let body = go(d.body);
    const params = d.params.flatMap((v, i) => {
      const rec = plan.params.get(d.id)?.get(i);
      if (!rec) return [v];
      const vs = rec.fields.map(local);
      body = { $: "let", v, e: { $: "node", tag: rec.tag, xs: vars(vs) }, k: body };
      return vs;
    });
    return { ...d, params, body, many: many ? many.fields.length : d.many };
  }

  const defs = p.defs.map(rewrite);
  return { ...p, defs, words, records };
}
