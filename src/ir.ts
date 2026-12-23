export type Local = number;
export type DefId = string;

export type Atom = { $: "var"; v: Local } | { $: "word"; n: bigint };

/** Every rhs consumes the variables it names, once per mention. A borrow leaves its first one. */
export type Rhs =
  | { $: "atom"; a: Atom }
  | { $: "op"; op: string; xs: Atom[] }
  | { $: "borrow"; op: string; xs: Atom[] }
  | { $: "text"; s: string }
  /** packed: the one field fits in 32 bits and shares a word with the tag. */
  | { $: "node"; tag: number; xs: Atom[]; packed?: boolean }
  /** 2^depth cells. */
  | { $: "array"; xs: Atom[] }
  | { $: "clo"; code: DefId; xs: Atom[] }
  | { $: "call"; f: DefId; xs: Atom[] }
  | { $: "apply"; xs: [Atom, Atom] }
  /** The fields of a record that a def answers without building it. Only after ret. */
  | { $: "many"; xs: Atom[] };

export type Call = Extract<Rhs, { $: "call" }>;

/** Words that Blood can hold in a type of its own. */
export type Kind = "u32" | "f32";
/**
 * What a type says of its values: a word, an array whose cells are words, or a
 * node of the only constructor there is.
 */
export type Shape = "word" | Kind | "cells" | Rec;
export type Rec = { tag: number; fields: (Shape | null)[] };

/** Hands out locals, and keeps what their types say. All passes over a program share one. */
export class Locals {
  private readonly shapes = new Map<Local, Shape>();
  private last = 0;

  fresh(s: Shape | null = null): Local {
    this.last += 1;
    if (s) this.shapes.set(this.last, s);
    return this.last;
  }
  get(v: Local): Shape | null {
    return this.shapes.get(v) ?? null;
  }
  /** Notes the type of a local that had none. */
  learn(v: Local, s: Shape | null): void {
    if (s && !this.shapes.has(v)) this.shapes.set(v, s);
  }
  /** Such a local never holds a node, so reference counting can ignore it. */
  is_word(v: Local): boolean {
    const s = this.get(v);
    return typeof s === "string" && s !== "cells";
  }
  rec(v: Local): Rec | null {
    const s = this.get(v);
    return typeof s === "string" ? null : s;
  }
  kind(v: Local): Kind | null {
    const s = this.get(v);
    return s === "u32" || s === "f32" ? s : null;
  }
}

export type Test =
  /** `binds` holds the fields kept at run time; none means an immediate. packed: as in a node. */
  | { $: "ctor"; tag: number; binds: Local[]; packed?: boolean }
  | { $: "zero" }
  | { $: "succ"; pred: Local }
  | { $: "bits"; low: Local; rest: Local }
  | { $: "leaf"; value: Local }
  | { $: "halves"; low: Local; high: Local };

export type Phase = "raw" | "owned";

/** Only the "owned" phase has keep and sink, and only it can be printed. */
export type Body<P extends Phase> =
  | ({ $: "let"; v: Local; e: Rhs; k: Body<P> } & Into<P>)
  /** `yes` owns the binds instead of s; `no` still owns s. No `no`: the test always holds. */
  | ({ $: "if"; s: Local; t: Test; yes: Body<P>; no: Body<P> | null }
    /**
     * how: "take" ends a reference to s. "keep" does not, since `yes` reads s
     * again. "read" is for a lent s: the binds are lent too.
     * spare: gets the memory of s, or 0 if something else still refers to s.
     */
    & (P extends "owned" ? { how: "take" | "keep" | "read"; spare: Local | null } : {}))
  /** Calls that may run at the same time. Each goes to a def in codes. */
  | { $: "fork"; vs: Local[]; calls: Call[]; k: Body<P> }
  /** A call of a def that answers many. */
  | { $: "lets"; vs: Local[]; e: Call; k: Body<P> }
  | ({ $: "ret"; e: Rhs } & Into<P>)
  /** A tail call of the def to itself. */
  | { $: "again"; xs: Atom[] }
  | { $: "absurd" }
  | (P extends "owned"
    ? { $: "keep"; v: Local; n: number; k: Body<P> } | { $: "sink"; v: Local; k: Body<P> }
      /** Frees a spare of n fields. */
      | { $: "drop"; v: Local; n: number; k: Body<P> }
    : never);

/** The spare that a new node or closure takes. */
type Into<P extends Phase> = P extends "owned" ? { into: Local | null } : {};

export type Def<P extends Phase> = {
  id: DefId;
  params: Local[];
  body: Body<P>;
  /** The record it answers with, if its type is one. */
  record: Rec | null;
  /** Parameters that stay with the caller: the def reads them and never ends a reference. */
  lent: ReadonlySet<number>;
  /** How many fields it answers instead of one value. */
  many: number | null;
};

/** c: its own C code runs it, not the runtime. */
export type Effect = { name: string; tag: number; args: number; c: boolean };

export type Program<P extends Phase> = {
  defs: Def<P>[];
  /** Defs that closures point to. Their last parameter is the argument, the others are captures. */
  codes: DefId[];
  locals: Locals;
  effects: Effect[];
  /** The C code of the effects that have their own. */
  c_source: string | null;
  entry:
    | { $: "io"; main: DefId; emit: DefId }
    /** show writes the value to standard output. */
    | { $: "value"; main: DefId; show: DefId }
    /** No program, but laws to test. */
    | { $: "laws"; laws: Law[]; skipped: { name: string; why: string }[] }
    /** No program, but functions that Blood code can call. */
    | { $: "library"; exports: Export[] };
};

/** A type of a value that Blood code and Bend code can hand to each other. */
export type Port = "u32" | "bool" | "nat" | { pair: [Port, Port] };
export type Export = { name: string; def: DefId; params: { name: string; type: Port }[]; result: Port };

/**
 * Two defs that must answer the same for any values of the variables. make
 * takes a seed and a size, and is null for a Nat, which needs none.
 */
export type Law = { name: string; vars: { name: string; make: DefId | null; show: DefId }[]; left: DefId; right: DefId };

/** The defs that the printed code calls by itself. Their signatures must stay. */
export function entry_defs({ entry: e }: { entry: Program<Phase>["entry"] }): DefId[] {
  switch (e.$) {
    case "io": return [e.main, e.emit];
    case "value": return [e.main, e.show];
    case "library": return e.exports.map((x) => x.def);
    case "laws": return e.laws.flatMap((l) => [l.left, l.right, ...l.vars.flatMap((v) => v.make ? [v.make, v.show] : [v.show])]);
  }
}

export function rhs_atoms(e: Rhs): Atom[] {
  return e.$ === "atom" ? [e.a] : e.$ === "text" ? [] : e.xs;
}

export function test_binds(t: Test): Local[] {
  switch (t.$) {
    case "ctor": return t.binds;
    case "zero": return [];
    case "succ": return [t.pred];
    case "bits": return [t.low, t.rest];
    case "leaf": return [t.value];
    case "halves": return [t.low, t.high];
  }
}

const FREE = new WeakMap<Body<"raw">, ReadonlySet<Local>>();

export function free(b: Body<"raw">): ReadonlySet<Local> {
  const hit = FREE.get(b);
  if (hit) return hit;
  const out = new Set<Local>();
  const use = (xs: Atom[]) => xs.forEach((a) => a.$ === "var" && out.add(a.v));
  if (b.$ === "let") {
    free(b.k).forEach((v) => out.add(v));
    out.delete(b.v);
    use(rhs_atoms(b.e));
  } else if (b.$ === "lets") {
    free(b.k).forEach((v) => out.add(v));
    b.vs.forEach((v) => out.delete(v));
    use(b.e.xs);
  } else if (b.$ === "fork") {
    free(b.k).forEach((v) => out.add(v));
    b.vs.forEach((v) => out.delete(v));
    b.calls.forEach((c) => use(c.xs));
  } else if (b.$ === "if") {
    free(b.yes).forEach((v) => out.add(v));
    test_binds(b.t).forEach((v) => out.delete(v));
    if (b.no) free(b.no).forEach((v) => out.add(v));
    out.add(b.s);
  } else if (b.$ === "ret") {
    use(rhs_atoms(b.e));
  } else if (b.$ === "again") {
    use(b.xs);
  }
  FREE.set(b, out);
  return out;
}
