export type Local = number;
export type DefId = string;

export type Atom = { $: "var"; v: Local } | { $: "word"; n: bigint };

/** Every rhs consumes the variables it names, once per mention. */
export type Rhs =
  | { $: "atom"; a: Atom }
  | { $: "op"; op: string; xs: Atom[] }
  | { $: "text"; s: string }
  | { $: "node"; tag: number; xs: Atom[] }
  /** 2^depth cells. */
  | { $: "array"; xs: Atom[] }
  | { $: "clo"; code: DefId; xs: Atom[] }
  | { $: "call"; f: DefId; xs: Atom[] }
  | { $: "apply"; xs: [Atom, Atom] };

export type Test =
  /** `binds` holds the fields kept at run time; none means an immediate. */
  | { $: "ctor"; tag: number; binds: Local[] }
  | { $: "zero" }
  | { $: "succ"; pred: Local }
  | { $: "bits"; low: Local; rest: Local }
  | { $: "leaf"; value: Local }
  | { $: "halves"; low: Local; high: Local };

export type Phase = "raw" | "owned";

/** Only the "owned" phase has keep and sink, and only it can be printed. */
export type Body<P extends Phase> =
  | { $: "let"; v: Local; e: Rhs; k: Body<P> }
  /** `yes` owns the binds instead of s; `no` still owns s. No `no`: the test always holds. */
  | ({ $: "if"; s: Local; t: Test; yes: Body<P>; no: Body<P> | null }
    /** reuse: `yes` reads s again, so the match must not take the last reference. */
    & (P extends "owned" ? { reuse: boolean } : {}))
  | { $: "ret"; e: Rhs }
  /** A tail call of the def to itself. */
  | { $: "again"; xs: Atom[] }
  | { $: "absurd" }
  | (P extends "owned"
    ? { $: "keep"; v: Local; n: number; k: Body<P> } | { $: "sink"; v: Local; k: Body<P> }
    : never);

export type Def<P extends Phase> = { id: DefId; params: Local[]; body: Body<P> };

export type Effect = { name: string; tag: number; args: number };

export type Program<P extends Phase> = {
  defs: Def<P>[];
  /** Defs that closures point to. Their last parameter is the argument, the others are captures. */
  codes: DefId[];
  /** Locals that never hold a node, so reference counting can ignore them. */
  words: ReadonlySet<Local>;
  effects: Effect[];
  entry:
    | { $: "io"; main: DefId; emit: DefId; emitTag: number; haltTag: number; exitTag: number }
    | { $: "value"; main: DefId; show: "U32" | "Nat" };
  text: { nil: number; con: number };
};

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
