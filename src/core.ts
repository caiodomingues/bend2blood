import * as crypto from "node:crypto";
import * as path from "node:path";
import * as Bend from "../vendor/bend2/bend2/bend.ts";
import { type Atom, type Body, type Def, type DefId, type Effect, type Local, type Program, type Rhs, free } from "./ir.ts";
import type { Runtime } from "./rt.ts";

// The only module that sees Bend's own types.
type Term = Bend.HTerm;
type Of<K> = Extract<Term, { $: K }>;
type Env = ReadonlyMap<number, Atom>;
type Raw = Body<"raw">;
/** Lets waiting for the body that follows them, in evaluation order. */
type Pending = { v: Local; e: Rhs }[];

export class Rejected extends Error {}
export class Unsupported extends Error {}

const EFFECT_TAG = 1000;
const ZERO: Atom = { $: "word", n: 0n };
/** Datatypes whose one field is itself a word, so the constructor is free. */
const NEWTYPES = new Set(["U32", "F32", "Chr"]);
const WORD_TYPES = new Set(["U32", "F32", "Nat", "Char", "Word.Nil", "Word.Con"]);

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

export function lower(book: Bend.Book, rt: Runtime): Program<"raw"> {
  const defs: Def<"raw">[] = [];
  const codes: DefId[] = [];
  const words = new Set<Local>();
  const effects = new Map<string, Effect>();
  const queue: (() => void)[] = [];
  const queued = new Set<DefId>();
  let count = 0;

  const memo = <T>(f: (k: string) => T) => {
    const seen = new Map<string, T>();
    return (k: string): T => {
      if (!seen.has(k)) seen.set(k, f(k));
      return seen.get(k)!;
    };
  };

  const local = (word = false): Local => {
    count += 1;
    if (word) words.add(count);
    return count;
  };
  const ref = (v: Local): Atom => ({ $: "var", v });
  const word = (n: number | bigint): Atom => ({ $: "word", n: BigInt(n) });
  const wrap = (pending: Pending, k: Raw): Raw => pending.reduceRight<Raw>((b, { v, e }) => ({ $: "let", v, e, k: b }), k);
  const bind = (out: Pending, e: Rhs, isWord = false): Atom => {
    const v = local(isWord);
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

  function word_type(T: Term): boolean {
    const t = Bend.term_wnf(book, T);
    return t.$ === "ADT" && (WORD_TYPES.has(t.k) || enum_type(t.k));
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

  function need(id: DefId, make: () => { params: Local[]; body: Raw }): DefId {
    if (!queued.has(id)) {
      queued.add(id);
      queue.push(() => defs.push({ id, ...make() }));
    }
    return id;
  }

  function def(k: string): DefId {
    return need(k, () => {
      const d = tld(k);
      if (d.i) return effect(k);
      if (!d.e) throw new Unsupported(`${k} has no body and no runtime version`);
      const ds = doms(k).slice(0, d.n);
      const args = ds.map((x): Atom => is_live(x) ? ref(local(word_type(x[2]))) : ZERO);
      const params = args.flatMap((a) => a.$ === "var" ? [a.v] : []);
      return { params, body: body(new Map(), Bend.term_higher(d.e), args, k) };
    });
  }

  /** An effect is a node the event loop reads: its live arguments, then its continuation. */
  function effect(k: string): { params: Local[]; body: Raw } {
    if (!rt.effect(k)) throw new Unsupported(`effect ${k}`);
    const params = doms(k).filter(is_live).map((x) => local(word_type(x[2])));
    const tag = EFFECT_TAG + effects.size;
    effects.set(k, { name: k, tag, args: params.length - 1 });
    return { params, body: { $: "ret", e: { $: "node", tag, xs: params.map(ref) } } };
  }

  function call(k: string, live: Atom[]): Rhs {
    const op = rt.op(k, () => def_hash(book, k));
    return op ? { $: "op", op, xs: live } : { $: "call", f: def(k), xs: live };
  }

  function code(id: DefId, make: () => { params: Local[]; body: Raw }): DefId {
    if (!queued.has(id)) codes.push(id);
    return need(id, make);
  }

  /** The closure of k still waiting for its argument number `at`. */
  function partial(k: string, at: number, live: Atom[]): Rhs {
    const ds = doms(k).slice(0, arity(k));
    const id = code(`${k}/${at}`, () => {
      const params = ds.slice(0, at + 1).map((x, i) => i === at || is_live(x) ? local(word_type(x[2])) : null);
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

  function open_let(env: Env, out: Pending, t: Of<"Let">): { env: Env; rest: Term } {
    const next = new Map(env);
    const vars = t.k.map((k, i) => {
      const id = -local();
      next.set(id, t.q[i]?.$ === "None" ? ZERO : expr(env, out, t.v[i]));
      return Bend.Var<Bend.HBody>(k, id);
    });
    return { env: next, rest: t.f(vars) };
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
        const id = -local();
        return body(new Map(env).set(id, s), t.f(Bend.Var(t.k, id)), rest, self);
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
    if (last && a.$ === "var" && a.v === last.v) {
      out.pop();
      return wrap(out, { $: "ret", e: last.e });
    }
    return wrap(out, { $: "ret", e: { $: "atom", a } });
  }

  function match(env: Env, t: Of<"Mat">, s0: Atom, rest: Atom[], self: string | null): Raw {
    if (NEWTYPES.has(t.k)) return body(env, t.h, [s0, ...rest], self);
    const { tag, fields } = ctor(t.k);
    const out: Pending = [];
    const s = s0.$ === "var" ? s0 : bind(out, { $: "atom", a: s0 }, true) as Extract<Atom, { $: "var" }>;
    const other = strip(t.m);
    const orelse = other.$ === "Efq" ? null : body(env, other, [s, ...rest], self);
    const arm = (test: Extract<Raw, { $: "if" }>["t"], fs: Atom[]): Raw =>
      wrap(out, { $: "if", s: s.v, t: test, yes: body(env, t.h, [...fs, ...rest], self), no: orelse });
    if (t.k === "Zero") return arm({ $: "zero" }, []);
    if (t.k === "Succ") {
      const pred = local(true);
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
      const [low, high] = [local(true), local(true)];
      return arm({ $: "bits", low, rest: high }, [ref(low), ref(high)]);
    }
    const fs = fields.map((x): Atom => is_live(x) ? ref(local(word_type(x[2]))) : ZERO);
    return arm({ $: "ctor", tag, binds: fs.flatMap((a) => a.$ === "var" ? [a.v] : []) }, fs);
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
      return a.$ === "word" ? word(a.n + n) : bind(out, { $: "op", op: "nat_add", xs: [a, word(n)] }, true);
    }
    if (t.k === "WCon") {
      return bind(out, { $: "op", op: "word_con", xs: t.x.slice(-2).map((x) => expr(env, out, x)) }, true);
    }
    if (t.k === "ALeaf" || t.k === "ANode") {
      const leaves = cells(t);
      return leaves
        ? bind(out, { $: "array", xs: leaves.map((x) => expr(env, out, x)) })
        : bind(out, { $: "op", op: "array_join", xs: t.x.map((x) => expr(env, out, x)) });
    }
    const { tag, fields } = ctor(t.k);
    const xs = t.x.flatMap((x, i) => is_live(fields[i]) ? [expr(env, out, x)] : []);
    return xs.length === 0 ? word(tag) : bind(out, { $: "node", tag, xs });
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
      const T = Bend.tele_unbind(book, tld(head.k).T);
      f = bind(out, call(head.k, live), T.doms.length === done && word_type(T.ret));
    } else {
      f = expr(env, out, head);
    }
    return args.slice(done).reduce((g, x, i) => bind(out, { $: "apply", xs: [g, arg(x, done + i)] }), f);
  }

  // Entry
  // -----

  function entry(): Program<"raw">["entry"] {
    const main = book.tlds.main;
    if (main?.$ !== "Def") throw new Unsupported("a file without main");
    const { ret: T, doms: ds } = Bend.tele_unbind(book, main.T);
    const ret = Bend.term_wnf(book, T);
    if (ret.$ === "ADT" && ret.k === "IO.OP" && ds.length === 2) {
      if (main.n !== 0) throw new Unsupported("a main that takes parameters");
      const x = local();
      const emitTag = ctor("Emit").tag;
      const emit = code("emit", () => ({ params: [x], body: { $: "ret", e: { $: "node", tag: emitTag, xs: [ref(x)] } } }));
      return { $: "io", main: def("main"), emit, emitTag, haltTag: ctor("Halt").tag, exitTag: ctor("Exit").tag };
    }
    if (ds.length === 0 && ret.$ === "ADT" && (ret.k === "U32" || ret.k === "Nat")) {
      return { $: "value", main: def("main"), show: ret.k };
    }
    throw new Unsupported(`printing a main of type ${Bend.term_show(Bend.term_lower(ret)).replace(/\s+/g, " ").slice(0, 60)}`);
  }

  const start = entry();
  for (let job = queue.shift(); job; job = queue.shift()) job();
  return {
    defs, codes, words, effects: [...effects.values()], entry: start,
    text: { nil: ctor("SNil").tag, con: ctor("SCon").tag },
  };
}

export const BASE = path.join(Bend.BEND_DIR, "base.bend");
