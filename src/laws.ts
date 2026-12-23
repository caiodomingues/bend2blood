import * as Bend from "../vendor/bend2/bend2/bend.ts";
import { type Atom, type Body, type DefId, type Law, type Local, type Rhs, type Shape } from "./ir.ts";

type Term = Bend.HTerm;
type Adt = Extract<Term, { $: "ADT" }>;
type Raw = Body<"raw">;
type Pending = ({ v: Local; e: Rhs } | { vs: Local[]; calls: Extract<Rhs, { $: "call" }>[] })[];

/** What `lower` lends to this step. */
export type Lowering = {
  local: (s?: Shape | null) => Local;
  bind: (out: Pending, e: Rhs, s?: Shape | null) => Atom;
  wrap: (out: Pending, k: Raw) => Raw;
  need: (id: DefId, make: () => { params: Local[]; body: Raw }) => DefId;
  body: (env: ReadonlyMap<number, Atom>, t: Term) => Raw;
  shape: (T: Term) => Shape | null;
  ctor_tag: (k: string) => number;
  packed: (k: string) => boolean;
  /** A number for a variable, above any that Bend uses. */
  fresh: () => number;
  /** A def that writes a value of type T. */
  show: (T: Term) => DefId;
  book: Bend.Book;
};

type Laws = { laws: Law[]; skipped: { name: string; why: string }[] };
type Con = { k: string; fields: Term[]; keys: string[] };
type Data = { T: Term; cons: Con[] };

/** Types with a generator in rt/gen.blood. */
const PRIMITIVE = new Map([["Nat", "gen_nat"], ["U32", "gen_u32"], ["Char", "gen_char"]]);
/** Types that contain themselves with other arguments can go on forever. */
const MAX_TYPES = 200;

/** The laws that book adds to base: those that a test can run, and why not the others. */
export function lower_laws(x: Lowering, base: Bend.Book): Laws {
  const { book } = x;
  const types = new Map<string, Data>();
  const var_of = (a: Local): Atom => ({ $: "var", v: a });
  const word = (n: number): Atom => ({ $: "word", n: BigInt(n) });
  const key_of = (t: Term) => Bend.term_key(Bend.term_lower(t));

  /** Why values of T cannot be made or compared, or null. Notes the types inside. */
  function refuse(T: Term, make: boolean, seen = new Set<string>()): string | null {
    const t = Bend.term_wnf(book, T);
    if (t.$ === "Typ" || t.$ === "Qnt") return "a type";
    if (t.$ === "Eql") return "a condition";
    if (t.$ === "All") return "a function";
    const key = key_of(t);
    // the numbers of opened variables are this long
    if (/\d{13,}/.test(key)) return "of a type that depends on another value";
    if (t.$ !== "ADT" || book.tlds[t.k]?.$ !== "ADT" || t.k === "IO.OP") return "not plain data";
    if (t.k === "F32") return "an F32";
    if (t.k === "Array") return make ? "an array" : refuse(t.x[0], make, seen);
    if (t.k.startsWith("Word.")) return "a Word";
    if (PRIMITIVE.has(t.k) || seen.has(key)) return null;
    seen.add(key);
    if (seen.size > MAX_TYPES) return "of a type that contains too many others";
    const cons: Con[] = [];
    for (const c of (book.tlds[t.k] as Extract<Bend.TLD, { $: "ADT" }>).c) {
      const fields: Term[] = [];
      let tel = Bend.tele_fill(book, c.T, t.x, Bend.ctx_nil());
      for (let d = Bend.tele_open(book, tel); d; d = Bend.tele_open(book, tel)) {
        if (d.q.$ === "None") return "of a type with erased fields";
        const why = refuse(d.A, make, seen);
        if (why) return why.startsWith("of a type") ? why : `of a type with ${why} inside`;
        fields.push(d.A);
        tel = d.B(Bend.Var(d.k, x.fresh()));
      }
      cons.push({ k: c.k, fields, keys: fields.map((f) => key_of(Bend.term_wnf(book, f))) });
    }
    types.set(key, { T: t, cons });
    return null;
  }

  /** How deep the smallest value of a type is, and the constructor that starts it. */
  function smallest(): Map<string, { depth: number; con: number }> {
    const out = new Map<string, { depth: number; con: number }>();
    for (let changed = true; changed;) {
      changed = false;
      for (const [key, { cons }] of types) {
        cons.forEach((c, con) => {
          const depth = 1 + Math.max(0, ...c.keys.map((k) => types.has(k) ? out.get(k)?.depth ?? Infinity : 0));
          if (depth >= (out.get(key)?.depth ?? Infinity)) return;
          out.set(key, { depth, con });
          changed = true;
        });
      }
    }
    return out;
  }

  function contains_itself(key: string): boolean {
    const seen = new Set<string>();
    const todo = [key];
    for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
      for (const next of types.get(k)?.cons.flatMap((c) => c.keys) ?? []) {
        if (next === key) return true;
        if (!seen.has(next)) todo.push(next);
        seen.add(next);
      }
    }
    return false;
  }

  /** The value of type T that a seed and a size stand for. */
  function make(out: Pending, T: Term, seed: Atom, size: Atom): Atom {
    const t = Bend.term_wnf(book, T) as Adt;
    const op = PRIMITIVE.get(t.k);
    return x.bind(out, op ? { $: "op", op, xs: [seed] } : { $: "call", f: maker(t), xs: [seed, size] }, x.shape(t));
  }

  function maker(t: Adt): DefId {
    const key = key_of(t);
    return x.need(`make ${key}`, () => {
      const { cons } = types.get(key)!;
      const [seed, size] = [x.local("word"), x.local("word")];
      const out: Pending = [];
      // at size 0 only the smallest value ends for sure
      const small = contains_itself(key) ? smallest().get(key)!.con : cons.length;
      const pick = x.bind(out, { $: "op", op: "gen_con", xs: [var_of(seed), var_of(size), word(cons.length), word(small)] }, "word") as Extract<Atom, { $: "var" }>;
      const body = cons.reduceRight<Raw | null>((rest, c, i) => {
        const inner: Pending = [];
        const less = c.fields.length > 0 ? x.bind(inner, { $: "op", op: "gen_less", xs: [var_of(size)] }, "word") : word(0);
        const xs = c.fields.map((f, j) => make(inner, f, x.bind(inner, { $: "op", op: "gen_next", xs: [var_of(seed), word(j)] }, "word"), less));
        const tag = x.ctor_tag(c.k);
        const yes = x.wrap(inner, { $: "ret", e: xs.length === 0 ? { $: "atom", a: word(tag) } : { $: "node", tag, xs, packed: x.packed(c.k) } });
        return rest === null ? yes : { $: "if", s: pick.v, t: { $: "ctor", tag: i, binds: [] }, yes, no: rest };
      }, null);
      return { params: [seed, size], body: x.wrap(out, body!) };
    });
  }

  const out: Laws = { laws: [], skipped: [] };
  for (const [name, d] of Object.entries(book.tlds)) {
    if (d.$ !== "Def" || d.m !== "" || base.tlds[name]) continue;
    const vars: { name: string; id: number; T: Term }[] = [];
    let tel: Term = d.T;
    for (let a = Bend.tele_open(book, tel); a; a = Bend.tele_open(book, tel)) {
      const id = x.fresh();
      vars.push({ name: a.k, id, T: a.A });
      tel = a.B(Bend.Var(a.k, id));
    }
    const eq = Bend.term_wnf(book, tel);
    if (eq.$ !== "Eql") continue;
    const bad = vars.map((v) => ({ v, why: refuse(v.T, true) })).find((r) => r.why !== null);
    const compared = bad ? null : refuse(eq.T, false);
    const least = smallest();
    const empty = vars.find((v) => {
      const key = key_of(Bend.term_wnf(book, v.T));
      return types.has(key) && !least.has(key);
    });
    const why = bad ? `${bad.v.name} is ${bad.why}` : compared ? `it compares ${compared.replace(/^of /, "values of ")}` : empty ? `${empty.name} has no values` : null;
    if (why !== null) {
      out.skipped.push({ name, why });
      continue;
    }
    const side = (which: string, t: Term) => x.need(`${name} ${which}`, () => {
      const params = vars.map((v) => x.local(x.shape(v.T)));
      return { params, body: x.body(new Map(vars.map((v, i) => [v.id, var_of(params[i])])), t) };
    });
    const makes = (T: Term, i: number) => x.need(`${name} input ${i}`, () => {
      const [seed, size] = [x.local("word"), x.local("word")];
      const inner: Pending = [];
      const a = make(inner, T, var_of(seed), var_of(size));
      return { params: [seed, size], body: x.wrap(inner, { $: "ret", e: { $: "atom", a } }) };
    });
    out.laws.push({
      name,
      vars: vars.map((v, i) => ({ name: v.name, make: is_nat(v.T) ? null : makes(v.T, i), show: x.show(v.T) })),
      left: side("left", eq.a),
      right: side("right", eq.b),
    });
  }
  return out;

  function is_nat(T: Term): boolean {
    const t = Bend.term_wnf(book, T);
    return t.$ === "ADT" && t.k === "Nat";
  }
}

