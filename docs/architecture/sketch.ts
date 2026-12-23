/**
 * bend2blood: Bend 2 -> Blood source, over a uniform word runtime.
 *
 *   $ bend2blood tree.bend -o tree/        # writes a Blood package
 *   $ cd tree && blood build -o tree && ./tree
 *
 *   import { compile } from "bend2blood";
 *   const r = await compile("tree.bend");
 *   if (r.ok) await r.package.write("tree/");
 *   else console.error(r.error.message);   // e.g. "unsupported effect Window.open"
 *
 * Module map (each owns one kind of knowledge)
 *   src/index.ts      public API and CLI
 *   src/core.ts       the only importer of vendor/bend2/bend.ts; Core -> Ir
 *   src/own.ts        ownership: Ir -> Ir<"owned"> with explicit keep/sink
 *   src/seg.ts        call graph, SCCs, resume points: Ir<"owned"> -> Seg[]
 *   src/print.ts      Seg[] -> Blood text; Blood's syntax and size limits
 *   src/rt.ts         reads rt/*.blood; answers "does the runtime have X?"
 *   rt/heap.blood     words, headers, free lists, arrays, keep/sink/consume
 *   rt/drive.blood    explicit stack, trampoline, fork
 *   rt/ops.blood      op_<name>: U32, Nat, F32, String and Array operations
 *   rt/io.blood       event loop, fibers, channels, eff_<name>
 *   test/conform.ts   upstream tests, plus generated inputs against stock Bend
 *   vendor/bend2/     git submodule at one upstream commit, never edited
 */

// Public API (src/index.ts)
// =========================

export type Options = {
  /** 1 compiles every parallel let as a sequential one. Default: "auto". */
  threads?: "auto" | 1;
};

export type CompileError =
  /** Bend's own diagnostic, verbatim. */
  | { kind: "rejected"; message: string }
  | { kind: "unsupported"; what: Unsupported; at: string; message: string };

export type Unsupported = "effect" | "foreign-effect" | "main-type";

export interface BloodPackage {
  readonly files: ReadonlyMap<string, string>;
  /** Replaces the files it names; safe to run again. */
  write(dir: string): Promise<void>;
}

export type Compiled =
  | { ok: true; package: BloodPackage }
  | { ok: false; error: CompileError };

export async function compile(file: string, opts?: Options): Promise<Compiled> {
  throw new Error("not implemented");
}

// Words (contract implemented by rt/heap.blood)
// =============================================
//
// Every runtime value is one self-describing u64, so keep, sink and
// drop need no type and exist once, in the runtime.
//
// Nodes exist in rt/heap.blood; arrays and handles are still to be written.
//
//   bits 63..62  0 immediate | 1 node | 2 array | 3 handle
//   immediate    U32, Char, F32 bits, Nat < 2^48, constructor without fields,
//                erased value (0)
//   node         loc of [header, field...]
//                header = tag:32 | fields:8 | extra refs:24; tag is a constructor
//                index or, for a closure, its code id; a count past 2^24-1
//                fail-stops with upstream's message
//   array        boxed:1 | depth:5 | loc; no header, never shared, so either
//                half is itself a valid array word
//   handle       index into the event loop's table (File, Socket, Chan)
//
// Mem  = one Vec<Atomic<u64>> for the program, plus a lock-free depot of free
//        lists. Every task reads and writes it.
// Lane = one task's allocator and stack. Opened and closed by its task.

// IR (src/core.ts produces, src/own.ts refines)
// =============================================

export type Local = number & { readonly __local: unique symbol };
export type DefId = string & { readonly __def: unique symbol };
export type OpId = string & { readonly __op: unique symbol };

export type Atom =
  | { $: "var"; v: Local }
  | { $: "word"; n: bigint };

/** Right-hand sides. Erased arguments, fields and lets are already gone. */
export type Rhs =
  | { $: "atom"; a: Atom }
  | { $: "op"; op: OpId; xs: Atom[] }
  | { $: "text"; s: string }
  | { $: "node"; tag: number; xs: Atom[] }
  | { $: "clo"; code: DefId; caps: Atom[] }
  | { $: "leaf"; x: Atom }
  | { $: "join"; l: Atom; r: Atom }
  | { $: "call"; f: DefId; xs: Atom[] }
  | { $: "apply"; f: Atom; x: Atom };

export type Test =
  | { $: "ctor"; tag: number; binds: (Local | null)[] }
  | { $: "zero" }
  | { $: "succ"; pred: Local | null }
  | { $: "low-bit"; bit: 0 | 1; rest: Local | null }
  | { $: "leaf"; value: Local | null }
  | { $: "halves"; l: Local | null; r: Local | null };

export type Phase = "raw" | "owned";

/**
 * Statement form. "owned" is the only phase that has keep and sink, and only
 * it reaches seg.ts, so code without reclamation cannot be printed.
 */
export type Body<P extends Phase> =
  | { $: "let"; v: Local; e: Rhs; k: Body<P> }
  /** Any argument or result may cross: all tasks share one heap, each with its own Lane. */
  | { $: "par"; vs: Local[]; calls: { f: DefId; xs: Atom[] }[]; k: Body<P> }
  /** Consumes s: frees an unshared node, or keeps its fields and drops one ref. */
  | { $: "match"; s: Local; arms: { t: Test; k: Body<P> }[]; rest: Body<P> | null }
  | { $: "ret"; e: Rhs }
  | { $: "absurd" }
  | (P extends "owned" ? { $: "keep"; v: Local; n: number; k: Body<P> } | { $: "sink"; v: Local; k: Body<P> } : never);

export type Def<P extends Phase> = { id: DefId; params: Local[]; body: Body<P> };

export type Program<P extends Phase> = {
  defs: Def<P>[];
  /** Constructor indices that rt/*.blood names, such as SCon, Some and Emit. */
  tags: ReadonlyMap<string, number>;
  entry: { $: "io"; main: DefId } | { $: "value"; main: DefId; show: ShowType[] };
};

/** Row 0 is main's type; fields point at rows, so recursive types are finite. */
export type ShowType =
  | { $: "u32" | "nat" | "f32" | "char" | "string" }
  | { $: "array"; of: number }
  | { $: "adt"; ctors: { name: string; fields: number[] }[] };

// Core boundary (src/core.ts)
// ===========================

/**
 * Loads, checks and lowers a file. All Bend types end here: bend.ts, HTerm and
 * quantities are not visible to any other module.
 *
 * Erasure: a spine's quantities come from its def's telescope, or from the Ann
 * the elaborator leaves on the head. A head with neither is an internal error,
 * never a guess, because an erased argument may name an affine value again.
 */
export async function core_load(file: string, rt: Runtime): Promise<Program<"raw">> {
  throw new Error("not implemented");
}

// Ownership (src/own.ts)
// ======================

/**
 * Parameters arrive owned; every path uses or sinks each local exactly once.
 * A local used n > 1 times gets keep(n - 1) before its first use. An arm that
 * does not bind a field sinks it. Pure, and total on checked programs.
 */
export function own(p: Program<"raw">): Program<"owned"> {
  throw new Error("not implemented");
}

// Segments (src/seg.ts)
// =====================

/**
 * direct   not on any call cycle: a plain Blood fn(mut h, args) -> u64
 * looped   its only cycle is itself: a direct signature around one
 *          loop(pc, args); non-tail self calls push a frame on h.stk
 * driven   shares a cycle with another def or with apply: fn(mut h) -> u64
 *          returns the next code id to the trampoline
 *
 * apply is an edge to every closure, so all unbounded recursion ends up in
 * h.stk and native depth is bounded by the call graph's acyclic height.
 */
export type Mode = "direct" | "looped" | "driven";

export type Seg = {
  def: DefId;
  mode: Mode;
  /** Resume point 0 is the entry. live is what its frame saves. */
  points: { live: Local[]; body: Body<"owned"> }[];
};

export function segment(p: Program<"owned">): Seg[] {
  // TODO: Tarjan over call and apply edges; split bodies at non-tail calls
  // that stay inside the SCC; hoist nested calls to the nearest let.
  throw new Error("not implemented");
}

// Printing (src/print.ts)
// =======================

/** Blood 0.0.19 builds a 500-state match and fails at 700. */
export const MAX_POINTS_PER_FN = 256;

/**
 * Blood rejects a recursive function that forks, so a def with a par prints as
 * one function per fork level, ending in a sequential one.
 *
 * Arms print as sequential `if test { ..; return }`, never as nested else:
 * Blood's parser rejects deep nesting. A looped def over MAX_POINTS_PER_FN is
 * printed as driven segments.
 */
export function print(p: Program<"owned">, segs: Seg[], rt: Runtime, opts: Options): BloodPackage {
  throw new Error("not implemented");
}

// Runtime catalogue (src/rt.ts)
// =============================

/**
 * Built by scanning rt/*.blood for op_*, eff_* and TAG_* declarations, so the
 * Blood source is the one list of what is native. A Base def without an op_*
 * compiles from its Bend body; an effect without an eff_* is "unsupported".
 */
export interface Runtime {
  /**
   * bodyHash is the hash of def's Bend body. Each op_* records the hash it was
   * written against; a mismatch throws, so an upstream edit cannot leave a
   * native op silently out of date.
   */
  op(def: string, bodyHash: string): OpId | null;
  effect(def: string): boolean;
  readonly tagNames: readonly string[];
  readonly sources: ReadonlyMap<string, string>;
}

export function runtime_read(dir: string): Runtime {
  throw new Error("not implemented");
}

// Conformance (test/conform.ts)
// =============================

export type Verdict =
  | { $: "pass" }
  | { $: "differs"; want: string; got: string; exit: number }
  | { $: "leaks"; liveNodes: number }
  | { $: "build-failed" | "rejected"; message: string }
  | { $: "unsupported"; what: Unsupported; at: string };

/**
 * expected.json lists every non-pass by test name. An unlisted failure and a
 * listed test that now passes both fail the run.
 */
export async function conform(filter?: RegExp): Promise<Map<string, Verdict>> {
  throw new Error("not implemented");
}

/**
 * Runs one program on generated inputs through stock Bend's C output and
 * through ours, with the heap in poisoning mode (a freed node traps on read).
 */
export async function differential(file: string, seed: number, runs: number): Promise<Verdict> {
  throw new Error("not implemented");
}
