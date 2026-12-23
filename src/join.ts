import { type Atom, type Body, type Def, type Local, type Program, type Rhs, rhs_atoms, test_binds } from "./ir.ts";

type Raw = Body<"raw">;
type Let = Extract<Raw, { $: "let" }>;

/** Most values that a merged pair of branches may pick between. */
const MAX_PICKS = 3;

/**
 * Joins the two branches of a test. Work on words that both do moves in front
 * of it. If the rest then differs only in which words it uses, the test picks
 * the words and one copy of the rest remains.
 */
export function join(p: Program<"raw">): Program<"raw"> {
  const word = () => p.locals.fresh("word");
  const picks = new Map<number, Def<"raw">>();

  const pick = (tag: number): string => {
    if (!picks.has(tag)) {
      const [c, x, y] = [word(), word(), word()];
      const ret = (v: Local): Raw => ({ $: "ret", e: { $: "atom", a: { $: "var", v } } });
      picks.set(tag, {
        id: `pick ${tag}`, params: [c, x, y], record: null, lent: new Set(), many: null,
        body: { $: "if", s: c, t: { $: "ctor", tag, binds: [] }, yes: ret(x), no: ret(y) },
      });
    }
    return `pick ${tag}`;
  };

  const is_word = (a: Atom) => a.$ === "word" || p.locals.is_word(a.v);
  /** The same call can answer different types, and one local cannot hold both. */
  const alike = (a: Local, b: Local) => held(a) === held(b);
  const held = (v: Local) => p.locals.rec(v) ? null : p.locals.get(v);
  const movable = (b: Let) =>
    (b.e.$ === "op" || b.e.$ === "call") && p.locals.is_word(b.v) && rhs_atoms(b.e).every(is_word);

  /** Moves out of both branches what they share, in the order of the first. */
  function hoist(yes: Raw, no: Raw, inner: Set<Local>): { out: Let[]; yes: Raw; no: Raw } {
    const out: Let[] = [];
    const go = (b: Raw): Raw => {
      if (b.$ !== "let") return b;
      const free = rhs_atoms(b.e).every((a) => a.$ === "word" || !inner.has(a.v));
      const twin = movable(b) && free ? find(no, (o) => key(o.e) === key(b.e) && alike(o.v, b.v)) : null;
      if (twin === null) {
        inner.add(b.v);
        return { ...b, k: go(b.k) };
      }
      out.push(b);
      no = subst(drop(no, twin), new Map([[twin, { $: "var", v: b.v }]]));
      return go(b.k);
    };
    const rest = go(yes);
    return { out, yes: rest, no };
  }

  /** One body for both branches, or null. */
  function merge(yes: Raw, no: Raw, tag: number, s: Local, shared: number): Raw | null {
    const mine = new Set<Local>();
    const same = new Map<Local, Local>();
    const chosen = new Map<string, { v: Local; x: Atom; y: Atom }>();
    let ok = true;
    const atom = (x: Atom, y: Atom): Atom => {
      if (y.$ === "var" && same.has(y.v)) {
        ok &&= x.$ === "var" && x.v === same.get(y.v);
        return x;
      }
      if (show(x) === show(y)) return x;
      if (!is_word(x) || !is_word(y) || (x.$ === "var" && mine.has(x.v))) ok = false;
      const k = `${show(x)} ${show(y)}`;
      if (!chosen.has(k)) chosen.set(k, { v: word(), x, y });
      return { $: "var", v: chosen.get(k)!.v };
    };
    const atoms = (xs: Atom[], ys: Atom[]) => {
      ok &&= xs.length === ys.length;
      return ok ? xs.map((x, i) => atom(x, ys[i])) : xs;
    };
    const rhs = (e: Rhs, f: Rhs): Rhs => {
      ok &&= head(e) === head(f) && e.$ !== "text";
      if (!ok || e.$ === "text" || f.$ === "text") return e;
      if (e.$ === "atom") return f.$ === "atom" ? { $: "atom", a: atom(e.a, f.a) } : e;
      return { ...e, xs: atoms(e.xs, (f as typeof e).xs) } as Rhs;
    };
    const go = (a: Raw, b: Raw): Raw => {
      if (ok && a.$ === "let" && b.$ === "let") {
        ok &&= alike(a.v, b.v);
        const e = rhs(a.e, b.e);
        mine.add(a.v);
        same.set(b.v, a.v);
        shared++;
        return { $: "let", v: a.v, e, k: go(a.k, b.k) };
      }
      if (ok && a.$ === "again" && b.$ === "again") return { $: "again", xs: atoms(a.xs, b.xs) };
      if (ok && a.$ === "ret" && b.$ === "ret") return { $: "ret", e: rhs(a.e, b.e) };
      ok = false;
      return a;
    };
    let out = go(yes, no);
    if (!ok || chosen.size > MAX_PICKS || shared < chosen.size) return null;
    for (const { v, x, y } of chosen.values()) {
      out = { $: "let", v, e: { $: "call", f: pick(tag), xs: [{ $: "var", v: s }, x, y] }, k: out };
    }
    return out;
  }

  const go = (b: Raw): Raw => {
    if ("k" in b) return { ...b, k: go(b.k) } as Raw;
    if (b.$ !== "if") return b;
    if (!b.no) return test_binds(b.t).length === 0 ? go(b.yes) : { ...b, yes: go(b.yes) };
    const h = hoist(go(b.yes), go(b.no), new Set(test_binds(b.t)));
    const one = b.t.$ === "ctor" && b.t.binds.length === 0 && p.locals.is_word(b.s) ? merge(h.yes, h.no, b.t.tag, b.s, h.out.length) : null;
    const rest: Raw = one ?? { ...b, yes: h.yes, no: h.no };
    return h.out.reduceRight<Raw>((k, l) => ({ ...l, k }), rest);
  };

  const defs = p.defs.map((d) => ({ ...d, body: go(d.body) }));
  return { ...p, defs: [...defs, ...picks.values()] };
}

const show = (a: Atom) => a.$ === "word" ? `${a.n}` : `v${a.v}`;
const head = (e: Rhs) => {
  switch (e.$) {
    case "op":
    case "borrow": return `${e.$} ${e.op}`;
    case "call": return `call ${e.f}`;
    case "clo": return `clo ${e.code}`;
    case "node": return `node ${e.tag} ${e.packed === true}`;
    default: return e.$;
  }
};
const key = (e: Rhs) => `${head(e)} ${rhs_atoms(e).map(show).join(" ")}`;

/** The first local before b branches whose let passes the test. */
function find(b: Raw, f: (b: Let) => boolean): Local | null {
  for (; b.$ === "let"; b = b.k) if (f(b)) return b.v;
  return null;
}

const drop = (b: Raw, v: Local): Raw =>
  b.$ !== "let" ? b : b.v === v ? b.k : { ...b, k: drop(b.k, v) };

function subst(b: Raw, to: ReadonlyMap<Local, Atom>): Raw {
  const at = (a: Atom): Atom => a.$ === "var" ? to.get(a.v) ?? a : a;
  const rhs = <E extends Rhs>(e: E): E =>
    (e.$ === "text" ? e : e.$ === "atom" ? { $: "atom", a: at(e.a) } : { ...e, xs: e.xs.map(at) }) as E;
  const go = (b: Raw): Raw => {
    switch (b.$) {
      case "let": return { ...b, e: rhs(b.e), k: go(b.k) };
      case "lets": return { ...b, e: rhs(b.e), k: go(b.k) };
      case "fork": return { ...b, calls: b.calls.map(rhs), k: go(b.k) };
      case "ret": return { $: "ret", e: rhs(b.e) };
      case "again": return { $: "again", xs: b.xs.map(at) };
      case "absurd": return b;
      case "if": {
        const s = at({ $: "var", v: b.s });
        if (s.$ === "word") throw new Error("a match on a word that is not one");
        return { ...b, s: s.v, yes: go(b.yes), no: b.no && go(b.no) };
      }
    }
  };
  return go(b);
}
