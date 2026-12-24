import * as crypto from "node:crypto";
import * as path from "node:path";
import * as Bend from "../vendor/bend2/bend2/bend.ts";
import { CFiles, c_file } from "./effects.ts";
import { type Atom, type Body, type Call, type Def, type DefId, type Effect, type Export, type Local, Locals, type Port, type Program, type Rec, type Rhs, type Shape, free } from "./ir.ts";
import { lower_laws } from "./laws.ts";
import type { Runtime } from "./rt.ts";

// The only module that sees Bend's own types.
type Term = Bend.HTerm;
type Of<K> = Extract<Term, { $: K }>;
type Env = ReadonlyMap<number, Atom>;
type Raw = Body<"raw">;
/** Lets waiting for the body that follows them, in evaluation order. */
type Pending = ({ v: Local; e: Rhs } | { vs: Local[]; calls: Call[] })[];

export class Rejected extends Error {}
export class Unsupported extends Error {}

const EFFECT_TAG = 1000;
/** Numbers for the variables that the printer opens, above any that Bend uses. */
const SHOW_VARS = 2 ** 40;
const ZERO: Atom = { $: "word", n: 0n };
/** Datatypes whose one field is itself a word, so the constructor is free. */
const NEWTYPES = new Set(["U32", "F32", "Chr"]);
/** Array functions with a version for cells that never hold a node. */
const WORD_CELLS = new Set(["array_get", "array_get_unchecked", "array_set", "array_swap"]);
const WORD_TYPES = new Set(["Nat", "Word.Nil", "Word.Con"]);

export async function load(file: string): Promise<Bend.Book> {
  const book = Bend.book_nil();
  try {
    await Bend.book_load(book, file, "", new Map());
    Bend.book_valid(book);
  } catch (e) {
    throw new Rejected(error_text(e));
  }
  if (book.hols > 0) throw new Rejected(`${book.hols} TODO found: the program is incomplete`);
  return book;
}

function error_text(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return (e as Bend.Err).$ === "Err" ? Bend.err_show(e as Bend.Err) : String(e);
}

/** Identifies the Bend meaning of a def that the runtime replaces. */
export function def_hash(book: Bend.Book, name: string): string {
  const def = book.tlds[name];
  if (def?.$ !== "Def") throw new Error(`no def ${name} in Base`);
  const text = Bend.term_key(def.e ?? Bend.term_lower(def.T));
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 8);
}

/** What to compile. Laws are those that the book adds to base, and exports are names of defs. */
export type Goal = { $: "main" } | { $: "laws"; base: Bend.Book } | { $: "library"; exports: string[] };

export function lower(book: Bend.Book, rt: Runtime, goal: Goal): Program<"raw"> {
  const defs: Def<"raw">[] = [];
  const codes: DefId[] = [];
  const locals = new Locals();
  const effects = new Map<string, Effect>();
  const c_files = new CFiles({ rejected: (m) => new Rejected(m), unsupported: (m) => new Unsupported(m) });
  const queue: (() => void)[] = [];
  const queued = new Set<DefId>();
  let opened = SHOW_VARS;

  const memo = <T>(f: (k: string) => T) => {
    const seen = new Map<string, T>();
    return (k: string): T => {
      if (!seen.has(k)) seen.set(k, f(k));
      return seen.get(k)!;
    };
  };

  const local = (s: Shape | null = null) => locals.fresh(s);
  const ref = (v: Local): Atom => ({ $: "var", v });
  const word = (n: number | bigint): Atom => ({ $: "word", n: BigInt(n) });
  const wrap = (pending: Pending, k: Raw): Raw => pending.reduceRight<Raw>((b, p) => "e" in p ? { $: "let", ...p, k: b } : { $: "fork", ...p, k: b }, k);
  const bind = (out: Pending, e: Rhs, s: Shape | null = null): Atom => {
    const v = local(s);
    out.push({ v, e });
    return ref(v);
  };

  // Types
  // -----

  const doms = memo((k) => Bend.tele_unbind(book, tld(k).T).doms);
  const is_live = ([q]: [Bend.Quant, ...unknown[]]) => q.$ !== "None";

  function tld(k: string): Bend.Def {
    const t = book.tlds[k];
    if (t?.$ !== "Def") throw new Error(`${k} is not a def`);
    return t;
  }

  const ctor = memo((k) => {
    const c = book.ctrs[k];
    const adt = book.tlds[c.f];
    if (adt?.$ !== "ADT") throw new Error(`${k} has no datatype`);
    const fields = Bend.tele_unbind(book, c.T).doms.slice(-c.n || Infinity);
    return { tag: adt.c.findIndex((x) => x.k === k), fields };
  });

  const enum_type = memo((k) => {
    const adt = book.tlds[k];
    return adt?.$ === "ADT" && adt.c.every((c) => !ctor(c.k).fields.some(is_live));
  });

  /** The one live field fits in 32 bits by its declaration alone, so the constructor needs no node. */
  const packed = memo((k) => {
    if (rt.ctors.has(k)) return false;
    const adt = book.tlds[book.ctrs[k].f];
    if (adt?.$ !== "ADT" || adt.c.length < 2) return false;
    const live = ctor(k).fields.filter(is_live);
    if (live.length !== 1) return false;
    const t = Bend.term_wnf(book, live[0][2]);
    const s = shape(t);
    return s === "u32" || s === "f32" || (t.$ === "ADT" && enum_type(t.k));
  });

  /** `deep` bounds how far fields are looked into. */
  function shape(T: Term, deep = 3): Shape | null {
    const t = Bend.term_wnf(book, T);
    if (t.$ !== "ADT") return null;
    if (t.k === "F32") return "f32";
    if (t.k === "U32" || t.k === "Char") return "u32";
    if (WORD_TYPES.has(t.k) || enum_type(t.k)) return "word";
    if (t.k === "Array") return word_cells(t.x[0]) ? "cells" : null;
    const adt = book.tlds[t.k];
    if (deep === 0 || adt?.$ !== "ADT" || adt.c.length !== 1) return null;
    const fields: (Shape | null)[] = [];
    let tel = Bend.tele_fill(book, adt.c[0].T, t.x, Bend.ctx_nil());
    for (let d = Bend.tele_open(book, tel); d; d = Bend.tele_open(book, tel)) {
      if (d.q.$ !== "None") fields.push(shape(d.A, deep - 1));
      opened += 1;
      tel = d.B(Bend.Var(d.k, opened));
    }
    return { tag: 0, fields };
  }

  function word_cells(T: Term): boolean {
    const s = shape(T, 0);
    return typeof s === "string" && s !== "cells";
  }

  /** The type of k applied to args. */
  function result(k: string, args: Term[]): Shape | null {
    return shape(Bend.tele_fill(book, tld(k).T, args, Bend.ctx_nil()));
  }

  function strip(t: Term): Term {
    let x = Bend.term_force(t);
    while (x.$ === "Ann" || x.$ === "Rwt") x = Bend.term_force(x.$ === "Ann" ? x.x : x.f);
    return x;
  }

  /** Splits a call. `erased` comes from the type the checker left on the head. */
  function spine(t: Term): { head: Term; args: Term[]; erased: (i: number) => boolean } {
    const args: Term[] = [];
    let type: Term | null = null;
    let x = Bend.term_force(t);
    for (;;) {
      if (x.$ === "App") {
        args.unshift(x.x);
        type = null;
        x = Bend.term_force(x.f);
      } else if (x.$ === "Ann") {
        type = x.T;
        x = Bend.term_force(x.x);
      } else if (x.$ === "Rwt") {
        x = Bend.term_force(x.f);
      } else break;
    }
    const ds = args.length === 0 ? [] : x.$ === "Ref" && book.tlds[x.k]?.$ === "Def" ? doms(x.k)
      : type ? Bend.tele_unbind(book, type).doms : [];
    return { head: x, args, erased: (i) => ds[i] !== undefined && !is_live(ds[i]) };
  }

  // Defs
  // ----

  const arity = (k: string) => tld(k).i ? doms(k).length : tld(k).n;

  type Made = { params: Local[]; body: Raw; record?: Rec | null };

  function need(id: DefId, make: () => Made): DefId {
    if (!queued.has(id)) {
      queued.add(id);
      queue.push(() => defs.push({ id, record: null, lent: new Set(), many: null, ...make() }));
    }
    return id;
  }

  function def(k: string): DefId {
    return need(k, () => {
      const d = tld(k);
      if (d.i) return effect(k);
      if (!d.e) throw new Unsupported(`${k} has no body and no runtime version`);
      const ds = doms(k).slice(0, d.n);
      const args = ds.map((x): Atom => is_live(x) ? ref(local(shape(x[2]))) : ZERO);
      const params = args.flatMap((a) => a.$ === "var" ? [a.v] : []);
      const { doms: all, ret } = Bend.tele_unbind(book, d.T);
      const record = all.length === d.n ? shape(ret) : null;
      return { params, body: body(new Map(), Bend.term_higher(d.e), args, k), record: typeof record === "string" ? null : record };
    });
  }

  /** An effect is a node the event loop reads: its live arguments, then its continuation. */
  function effect(k: string): { params: Local[]; body: Raw } {
    const d = tld(k);
    const c = c_file(k, d.i!, rt);
    if (c && "error" in c) {
      if (c.error === "base") throw new Unsupported(`effect ${k}`);
      throw new Rejected(c.error === "none" ? `Error: no .c import: ${k}` : `Error: a file that ${k} imports does not exist`);
    }
    if (c) c_files.add(c.path, d.m ?? "");
    const params = doms(k).filter(is_live).map((x) => local(shape(x[2])));
    const tag = EFFECT_TAG + effects.size;
    effects.set(k, { name: k, tag, args: params.length - 1, c: c !== null });
    return { params, body: { $: "ret", e: { $: "node", tag, xs: params.map(ref) } } };
  }

  /** type: the first argument, which for an array function is the type of its cells. */
  function call(k: string, live: Atom[], type: Term | null = null): Rhs {
    let op = rt.op(k, () => def_hash(book, k));
    if (op && type && WORD_CELLS.has(op) && word_cells(type)) op += "_word";
    return op ? { $: "op", op, xs: live } : { $: "call", f: def(k), xs: live };
  }

  function code(id: DefId, make: () => Made): DefId {
    if (!queued.has(id)) codes.push(id);
    return need(id, make);
  }

  /** The closure of k still waiting for its argument number `at`. */
  function partial(k: string, at: number, live: Atom[]): Rhs {
    const ds = doms(k).slice(0, arity(k));
    const id = code(`${k}/${at}`, () => {
      const params = ds.slice(0, at + 1).map((x, i) => i === at || is_live(x) ? local(shape(x[2])) : null);
      const next = params.flatMap((v, i) => v !== null && is_live(ds[i]) ? [ref(v)] : []);
      return {
        params: params.filter((v) => v !== null),
        body: { $: "ret", e: at + 1 === ds.length ? call(k, next) : partial(k, at + 1, next) },
      };
    });
    return { $: "clo", code: id, xs: live };
  }

  function lambda(env: Env, t: Term): Rhs {
    const x = local();
    const b = body(env, t, [ref(x)], null);
    const caps = [...free(b)].filter((v) => v !== x);
    const id = code(`fn ${x}`, () => ({ params: [...caps, x], body: b }));
    return { $: "clo", code: id, xs: caps.map(ref) };
  }

  // Terms
  // -----

  type Open = { ids: number[]; rest: Term };
  const opens = new WeakMap<Term, Open>();

  /** Each binder is opened once, so that its names are the same for `reads` and for lowering. */
  function open(t: Of<"Let"> | Of<"Lam">): Open {
    const hit = opens.get(t);
    if (hit) return hit;
    const vars = (t.$ === "Let" ? t.k : [t.k]).map((k) => Bend.Var<Bend.HBody>(k, -local()));
    const o = { ids: vars.map((v) => (v as Of<"Var">).i), rest: t.$ === "Let" ? t.f(vars) : t.f(vars[0]) };
    opens.set(t, o);
    return o;
  }

  const seen_reads = new WeakMap<Term, ReadonlySet<number>>();

  /** The variables that running t may read. */
  function reads(tm: Term): ReadonlySet<number> {
    const t = strip(tm);
    const hit = seen_reads.get(t);
    if (hit) return hit;
    const parts: Term[] = [];
    const out = new Set<number>();
    if (t.$ === "Var") out.add(t.i);
    if (t.$ === "Ctr") {
      const { fields } = ctor(t.k);
      parts.push(...t.x.filter((_, i) => is_live(fields[i])));
    }
    if (t.$ === "Mat") parts.push(t.h, t.m);
    if (t.$ === "Lam") parts.push(open(t).rest);
    if (t.$ === "Let") parts.push(open(t).rest, ...t.v.filter((_, i) => is_read(t, i)));
    if (t.$ === "App") {
      const { head, args, erased } = spine(t);
      parts.push(head, ...args.filter((_, i) => !erased(i)));
    }
    for (const x of parts) for (const i of reads(x)) out.add(i);
    seen_reads.set(t, out);
    return out;
  }

  const is_read = (t: Of<"Let">, i: number) => reads(open(t).rest).has(open(t).ids[i]);

  /** As in Bend, a value whose name is never read is not computed, even if that would stop the program. */
  function open_let(env: Env, out: Pending, t: Of<"Let">): { env: Env; rest: Term } {
    const next = new Map(env);
    const live = t.v.map((_, i) => t.q[i]?.$ !== "None" && is_read(t, i));
    const values = live.filter(Boolean).length > 1 ? fork(env, out, t.v, live) : t.v.map((v, i) => live[i] ? expr(env, out, v) : ZERO);
    const { ids, rest } = open(t);
    ids.forEach((id, i) => (live[i] || t.q[i]?.$ === "None") && next.set(id, values[i]));
    return { env: next, rest };
  }

  /** The values of a parallel let. Only those that call something are worth a fork. */
  function fork(env: Env, out: Pending, terms: Term[], live: boolean[]): Atom[] {
    const heavy: { i: number; body: Raw }[] = [];
    const values = terms.map((v, i) => {
      if (!live[i]) return ZERO;
      const part: Pending = [];
      const a = expr(env, part, v);
      if (!part.some((p) => "vs" in p || p.e.$ === "call" || p.e.$ === "apply")) {
        out.push(...part);
        return a;
      }
      heavy.push({ i, body: wrap(part, { $: "ret", e: { $: "atom", a } }) });
      return a;
    });
    const calls = heavy.map(({ body: b }): Call => {
      const caps = [...free(b)];
      // a closure needs an argument, so a call without any gets a dummy one
      const params = caps.length > 0 ? caps : [local("word")];
      const id = code(`fork ${local()}`, () => ({ params, body: b }));
      return { $: "call", f: id, xs: caps.length > 0 ? caps.map(ref) : [ZERO] };
    });
    if (calls.length === 1) {
      values[heavy[0].i] = bind(out, calls[0]);
    } else if (calls.length > 1) {
      const vs = calls.map(() => local());
      out.push({ vs, calls });
      heavy.forEach(({ i }, n) => values[i] = ref(vs[n]));
    }
    return values;
  }

  /** Lowers t applied to args, in tail position. `self` is the def being compiled. */
  function body(env: Env, tm: Term, args: Atom[], self: string | null): Raw {
    const t = strip(tm);
    const out: Pending = [];
    if (t.$ === "Let") {
      const o = open_let(env, out, t);
      return wrap(out, body(o.env, o.rest, args, self));
    }
    if (args.length > 0) {
      const [s, ...rest] = args;
      if (t.$ === "Lam") {
        const o = open(t);
        return body(new Map(env).set(o.ids[0], s), o.rest, rest, self);
      }
      if (t.$ === "Efq") return { $: "absurd" };
      if (t.$ === "Mat") return match(env, t, s, rest, self);
      const f = args.reduce((g, a) => bind(out, { $: "apply", xs: [g, a] }), expr(env, out, t));
      return wrap(out, { $: "ret", e: { $: "atom", a: f } });
    }
    if (t.$ === "App" || t.$ === "Ref") {
      const { head, args: xs, erased } = spine(tm);
      if (head.$ === "Ref" && head.k === self && xs.length === arity(self)) {
        return wrap(out, { $: "again", xs: xs.flatMap((x, i) => erased(i) ? [] : [expr(env, out, x)]) });
      }
    }
    const a = expr(env, out, tm);
    const last = out.at(-1);
    if (last && "e" in last && a.$ === "var" && a.v === last.v) {
      out.pop();
      return wrap(out, { $: "ret", e: last.e });
    }
    return wrap(out, { $: "ret", e: { $: "atom", a } });
  }

  function match(env: Env, t: Of<"Mat">, s0: Atom, rest: Atom[], self: string | null): Raw {
    if (NEWTYPES.has(t.k)) return body(env, t.h, [s0, ...rest], self);
    const { tag, fields } = ctor(t.k);
    const out: Pending = [];
    const s = (book.ctrs[t.k].f === "IO.OP" ? bind(out, { $: "op", op: "plain_step", xs: [s0] })
      : s0.$ === "var" ? s0 : bind(out, { $: "atom", a: s0 }, "word")) as Extract<Atom, { $: "var" }>;
    const other = strip(t.m);
    const orelse = other.$ === "Efq" ? null : body(env, other, [s, ...rest], self);
    const arm = (test: Extract<Raw, { $: "if" }>["t"], fs: Atom[]): Raw =>
      wrap(out, { $: "if", s: s.v, t: test, yes: body(env, t.h, [...fs, ...rest], self), no: orelse });
    if (t.k === "Zero") return arm({ $: "zero" }, []);
    if (t.k === "Succ") {
      const pred = local("word");
      return arm({ $: "succ", pred }, [ref(pred)]);
    }
    if (t.k === "ALeaf") {
      const value = local();
      return arm({ $: "leaf", value }, [ref(value)]);
    }
    if (t.k === "ANode") {
      const [low, high] = [local(), local()];
      return arm({ $: "halves", low, high }, [ref(low), ref(high)]);
    }
    if (t.k === "WNil") return body(env, t.h, rest, self);
    if (t.k === "WCon") {
      const [low, high] = [local("word"), local("word")];
      return arm({ $: "bits", low, rest: high }, [ref(low), ref(high)]);
    }
    const fs = fields.map((x): Atom => is_live(x) ? ref(local(shape(x[2]))) : ZERO);
    return arm({ $: "ctor", tag, packed: packed(t.k), binds: fs.flatMap((a) => a.$ === "var" ? [a.v] : []) }, fs);
  }

  function expr(env: Env, out: Pending, tm: Term): Atom {
    const t = strip(tm);
    switch (t.$) {
      case "Var": {
        const a = env.get(t.i);
        if (!a) throw new Error(`unbound variable ${t.k}`);
        return a;
      }
      case "Lit":
        return t.k === "String" ? bind(out, { $: "text", s: t.v }) : word(t.v);
      case "Ctr":
        return make(env, out, t);
      case "Let": {
        const o = open_let(env, out, t);
        return expr(o.env, out, o.rest);
      }
      case "Lam":
      case "Mat":
      case "Efq":
        return bind(out, lambda(env, t));
      case "Ref":
      case "App":
        return apply(env, out, tm);
      default:
        // types and proofs: present in the term, never read at run time
        return ZERO;
    }
  }

  /** The cells of a literal whose whole shape is known, else null. */
  function cells(tm: Term): Term[] | null {
    const t = strip(tm);
    if (t.$ !== "Ctr") return null;
    if (t.k === "ALeaf") return [t.x[0]];
    const [low, high] = t.x.map(cells);
    return low && high && low.length === high.length ? [...low, ...high] : null;
  }

  function make(env: Env, out: Pending, t: Of<"Ctr">): Atom {
    if (NEWTYPES.has(t.k)) return expr(env, out, t.x[0]);
    if (t.k === "Zero" || t.k === "WNil") return ZERO;
    if (t.k === "Succ") {
      let n = 1n;
      let x = strip(t.x[0]);
      for (; x.$ === "Ctr" && x.k === "Succ"; n += 1n) x = strip(x.x[0]);
      const a = expr(env, out, x);
      return a.$ === "word" ? word(a.n + n) : bind(out, { $: "op", op: "nat_add", xs: [a, word(n)] }, "word");
    }
    if (t.k === "WCon") {
      return bind(out, { $: "op", op: "word_con", xs: t.x.slice(-2).map((x) => expr(env, out, x)) }, "word");
    }
    if (t.k === "ALeaf" || t.k === "ANode") {
      const leaves = cells(t);
      return leaves
        ? bind(out, { $: "array", xs: leaves.map((x) => expr(env, out, x)) })
        : bind(out, { $: "op", op: "array_join", xs: t.x.map((x) => expr(env, out, x)) });
    }
    const { tag, fields } = ctor(t.k);
    const xs = t.x.flatMap((x, i) => is_live(fields[i]) ? [expr(env, out, x)] : []);
    return xs.length === 0 ? word(tag) : bind(out, { $: "node", tag, xs, packed: packed(t.k) }, packed(t.k) ? "word" : null);
  }

  function apply(env: Env, out: Pending, tm: Term): Atom {
    const { head, args, erased } = spine(tm);
    const arg = (x: Term, i: number) => erased(i) ? ZERO : expr(env, out, x);
    let f: Atom;
    let done = 0;
    if (head.$ === "Ref") {
      if (book.tlds[head.k]?.$ !== "Def") return ZERO;
      done = Math.min(args.length, arity(head.k));
      const live = args.slice(0, done).flatMap((x, i) => erased(i) ? [] : [arg(x, i)]);
      if (done < arity(head.k)) return bind(out, partial(head.k, done, live));
      f = bind(out, call(head.k, live, args[0]), result(head.k, args.slice(0, done)));
    } else {
      f = expr(env, out, head);
    }
    return args.slice(done).reduce((g, x, i) => bind(out, { $: "apply", xs: [g, arg(x, done + i)] }), f);
  }

  // Entry
  // -----

  function entry(): Program<"raw">["entry"] {
    for (const [k, tag] of rt.ctors) {
      if (book.ctrs[k] && ctor(k).tag !== tag) throw new Error(`Base changed the order of ${k}: update rt/ctors.blood`);
    }
    if (goal.$ === "library") return { $: "library", exports: goal.exports.map(exported) };
    if (goal.$ === "laws") {
      const show = (T: Term) => need(`show value ${Bend.term_key(Bend.term_lower(T))}`, () => {
        const v = local(shape(T));
        const out: Pending = [];
        show_value(out, T, ref(v), "");
        return { params: [v], body: wrap(out, { $: "ret", e: { $: "atom", a: ZERO } }) };
      });
      const x = { book, local, bind, wrap, need, shape, packed, show, ctor_tag: (k: string) => ctor(k).tag, fresh: () => opened += 1 };
      return { $: "laws", ...lower_laws({ ...x, body: (env, t) => body(env, t, [], null) }, goal.base) };
    }
    const main = book.tlds.main;
    if (main?.$ !== "Def") throw new Unsupported("a file without main");
    const T = Bend.term_wnf(book, main.T);
    const { ret, doms: ds } = Bend.tele_unbind(book, T);
    if (ret.$ === "ADT" && ret.k === "IO.OP" && ds.length === 2) {
      if (main.n !== 0) throw new Unsupported("a main that takes parameters");
      const x = local();
      const emit = code("emit", () => ({ params: [x], body: { $: "ret", e: { $: "node", tag: ctor("Emit").tag, xs: [ref(x)] } } }));
      return { $: "io", main: def("main"), emit };
    }
    const x = local();
    const show = need("show main", () => {
      const out: Pending = [];
      show_value(out, T, ref(x), "");
      write(out, "\n");
      return { params: [x], body: wrap(out, { $: "ret", e: { $: "atom", a: ZERO } }) };
    });
    return { $: "value", main: def("main"), show };
  }

  // Library
  // -------

  function exported(k: string): Export {
    if (book.tlds[k]?.$ !== "Def") throw new Rejected(`Error: cannot export ${k}: the file has no such def`);
    const { doms: ds, ret } = Bend.tele_unbind(book, tld(k).T);
    const params = ds.map((x) => {
      const [, name, T] = x;
      if (!is_live(x)) throw new Unsupported(`exporting ${k}: Blood code cannot give the erased ${name}`);
      return { name, type: port(T, `${k}: ${name}`) };
    });
    const result = port(ret, `${k}: its answer`);
    const id = need(`export ${k}`, () => {
      const vs = ds.map((x) => local(shape(x[2])));
      const n = Math.min(ds.length, arity(k));
      const out: Pending = [];
      const f = bind(out, call(k, vs.slice(0, n).map(ref)), n === ds.length ? shape(ret) : null);
      const a = vs.slice(n).reduce((g, v) => bind(out, { $: "apply", xs: [g, ref(v)] }), f);
      return { params: vs, body: wrap(out, { $: "ret", e: { $: "atom", a } }) };
    });
    return { name: k, def: id, params, result };
  }

  function port(T: Term, what: string): Port {
    const t = Bend.term_wnf(book, T);
    if (t.$ === "ADT") {
      if (t.k === "U32") return "u32";
      if (t.k === "Bool") return "bool";
      if (t.k === "Nat") return "nat";
      if (t.k === "Sigma") {
        const [a, b] = Bend.tele_unbind(book, Bend.tele_fill(book, book.ctrs.Tuple.T, t.x, Bend.ctx_nil())).doms;
        if (is_live(a) && is_live(b)) return { pair: [port(a[2], what), port(b[2], what)] };
      }
    }
    const text = Bend.term_show(Bend.term_lower(T)).replace(/\s+/g, " ").slice(0, 60);
    throw new Unsupported(`exporting ${what} is of type ${text}, and only U32, Bool, Nat and pairs of them can be exported`);
  }

  // Show: writes a value in Bend's own syntax, by its type
  // ----

  const write = (out: Pending, s: string) => write_text(out, bind(out, { $: "text", s }));
  const write_text = (out: Pending, a: Atom) => bind(out, { $: "op", op: "show_out", xs: [a] }, "word");

  /** `inside` is the bracket of a list or tuple whose rest this value is. */
  function show_value(out: Pending, T: Term, x: Atom, inside: string): void {
    const t = Bend.term_wnf(book, T);
    const via = (k: string, ...xs: Atom[]) => bind(out, call(k, xs));
    if (t.$ === "Rwt") return show_value(out, t.f, x, inside);
    if (t.$ === "Eql") return void write(out, "{==}");
    if (t.$ !== "ADT" || t.k === "IO.OP" || book.tlds[t.k]?.$ !== "ADT") {
      const text = Bend.term_show(Bend.term_lower(T)).replace(/\s+/g, " ").slice(0, 60);
      throw new Rejected(`Error: a value of type ${text} cannot be printed (a function, a Type, an erased or dependent field)`);
    }
    switch (t.k) {
      case "U32": return void write_text(out, via("U32.show", x));
      case "F32": return void write_text(out, via("F32.show.dot", via("F32.show", x)));
      case "String": return void write_text(out, via("String.quote", x));
      case "Nat":
        write_text(out, via("Nat.show", x));
        return void write(out, "n");
      case "Char":
        write(out, "'");
        write_text(out, via("Char.quote", { $: "word", n: 39n }, x));
        return void write(out, "'");
    }
    // opened variables get fresh numbers, so they are renamed in the key
    const names = new Map<string, string>();
    const key = Bend.term_key(Bend.term_lower(t)).replace(/\d{10,}/g, (v) => {
      if (!names.has(v)) names.set(v, `v${names.size}`);
      return names.get(v)!;
    });
    const f = need(`show ${key} ${inside}`, () => {
      const v = local(shape(t));
      return { params: [v], body: show_ctors(t, v, inside) };
    });
    bind(out, { $: "call", f, xs: [x] }, "word");
  }

  function show_ctors(t: Of<"ADT">, v: Local, inside: string): Raw {
    const end: Raw = { $: "ret", e: { $: "atom", a: ZERO } };
    if (t.k === "Array") {
      const out: Pending = [];
      const xs = bind(out, { $: "op", op: "array_to_list", xs: [ref(v)] });
      show_value(out, Bend.ADT("List", [Bend.Qnt(), t.x[0]]) as Term, xs, "");
      return wrap(out, end);
    }
    const adt = book.tlds[t.k] as Extract<Bend.TLD, { $: "ADT" }>;
    return adt.c.reduceRight<Raw | null>((rest, c) => {
      const out: Pending = [];
      const binds: Local[] = [];
      const open = c.k === "Tuple" ? "(" : c.k === "Con" || c.k === "Nil" ? "[" : "{";
      if (open === "{") write(out, Bend.name_key(c.k) + "{");
      else if (open !== inside) write(out, open);
      let tel = Bend.tele_fill(book, c.T, t.x, Bend.ctx_nil());
      for (let i = 0, d = Bend.tele_open(book, tel); d; i += 1, d = Bend.tele_open(book, tel)) {
        if (d.q.$ === "None") throw new Rejected("Error: a constructor with an erased field cannot be printed");
        if (open === "[" ? i === 0 && inside === open : i > 0) write(out, ", ");
        const field = local(shape(d.A));
        binds.push(field);
        show_value(out, d.A, ref(field), i === 1 && open !== "{" ? open : "");
        opened += 1;
        tel = d.B(Bend.Var(d.k, opened));
      }
      if (open === "{" || open !== inside) write(out, { "(": ")", "[": "]", "{": "}" }[open]);
      return { $: "if", s: v, t: { $: "ctor", tag: ctor(c.k).tag, binds, packed: packed(c.k) }, yes: wrap(out, end), no: rest };
    }, null) ?? { $: "absurd" };
  }

  const start = entry();
  for (let job = queue.shift(); job; job = queue.shift()) job();
  if (!c_files.empty) {
    const both = Object.entries(book.tlds).find(([k, t]) => t.$ === "Def" && t.i && Object.hasOwn(book.ctrs, k));
    if (both) throw new Rejected(`Error: ${Bend.name_key(both[0])} names both a constructor and a foreign def: name one apart`);
  }
  const ids = new Map([...effects.keys()].map((k, id) => [k, id]));
  const c_source = c_files.empty ? null : c_files.source(rt.c_prelude, effects.size, (k) => {
    if (Object.hasOwn(book.ctrs, k)) {
      const { tag, fields } = ctor(k);
      return { $: "ctor", tag, fields: fields.filter(is_live).length, packed: packed(k) };
    }
    const id = ids.get(k);
    if (id !== undefined) return { $: "effect", id };
    return Object.hasOwn(book.tlds, k) ? { $: "def" } : null;
  });
  return {
    defs, codes, locals, effects: [...effects.values()], c_source, entry: start,
  };
}

export const BASE = path.join(Bend.BEND_DIR, "base.bend");
