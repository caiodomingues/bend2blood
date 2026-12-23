import type { Atom, Body, Call, Def, DefId, Local, Program, Rhs } from "./ir.ts";
import type { Runtime } from "./rt.ts";

export type PrintOptions = {
  package: string;
  /** Catches use after free and reports leaked nodes. Never reuses memory. */
  debug: boolean;
};

/** The heap is reserved, not touched: 2^30 words is 8 GiB of address space. */
const HEAP_WORDS = 2 ** 30;
/** Without reuse a long program would fill the memory of the machine. */
const DEBUG_WORDS = 2 ** 27;
/** Bytes reserved for recursion. An endless one touches all of it before it stops. */
const STACK = 2 ** 32;
const DEBUG_STACK = 2 ** 30;
/** Blood's compiler fails on a match with many hundreds of arms. */
const DISPATCH = 128;

export function print(p: Program<"owned">, rt: Runtime, opts: PrintOptions): Map<string, string> {
  const fns = new Map(p.defs.map((d, i) => [d.id, `f${i}`]));
  const code = new Map(p.codes.map((id, i) => [id, i]));
  const forks = has_forks(p);
  const rec = forks ? recursive(p) : new Set<DefId>();
  if (forks) {
    for (const d of p.defs) if (rec.has(d.id) && d.params.length > 0 && !code.has(d.id)) code.set(d.id, code.size);
  }
  const codes = [...code.keys()];
  const lent = new Map(p.defs.map((d) => [d.id, d.lent]));
  const atom = (a: Atom) => a.$ === "word" ? `${a.n}u64` : `v${a.v}`;

  /** Whether the def being printed reads the heap through w. */
  let views = false;
  const words = () => {
    views = true;
    return "w";
  };

  /** Statements, then the expression that holds the value. */
  function rhs(e: Rhs, name: string, into: Local | null = null): [string[], string] {
    const args = (xs: Atom[]) => xs.map((a) => ", " + atom(a)).join("");
    const node = (tag: number, xs: Atom[]): [string[], string] => [[
      `let ${name}: u64 = rt.${into === null ? "alloc(m, mut l" : `alloc_in(m, mut l, v${into}`}, ${tag}, ${xs.length})`,
      ...xs.map((a, i) => `rt.put(m, ${name}, ${i}, ${atom(a)})`),
    ], name];
    switch (e.$) {
      case "atom": return [[], atom(e.a)];
      case "many": return [[], tuple(e.xs.map(atom))];
      case "borrow":
      case "op": return [[], `rt.${e.op}(${[...(rt.uses_words(e.op) ? [words()] : rt.uses_heap(e.op) ? ["m, mut l"] : []), ...e.xs.map(atom)].join(", ")})`];
      case "text": return [[], `rt.text(m, mut l, ${quote(e.s)})`];
      case "node": return node(e.tag, e.xs);
      case "array": return [[
        `let ${name}: u64 = rt.array(m, mut l, ${Math.log2(e.xs.length)})`,
        ...e.xs.map((a, i) => `rt.put(m, ${name}, ${i}, ${atom(a)})`),
      ], name];
      case "clo": {
        const id = code.get(e.code)!;
        return e.xs.length === 0 ? [[], `${id}u64`] : node(id, e.xs);
      }
      case "call": return [[], `${fns.get(e.f)}(m, mut l${args(e.xs)})`];
      case "apply": return [[], `apply(m, mut l${args(e.xs)})`];
    }
  }

  /** Runs a call in the sight of the depth counter, if it can lead back here. */
  function deeper(d: DefId, e: Rhs, s: string): string[] {
    return rec.has(d) && (e.$ === "call" ? rec.has(e.f) : e.$ === "apply") ? ["rt.deeper(mut l)", s, "rt.shallower(mut l)"] : [s];
  }

  /** A closure owns what it holds, so what is lent to the call gets a reference. */
  function closure(c: Call, name: string): string[] {
    const xs = c.xs.slice(0, -1);
    const keeps = c.xs.flatMap((a, i) => lent.get(c.f)!.has(i) && a.$ === "var" ? [`rt.keep(m, v${a.v}, 1)`] : []);
    const [pre, x] = rhs({ $: "clo", code: c.f, xs }, name);
    return [...keeps, ...(pre.length === 0 ? [`let ${name}: u64 = ${x}`] : pre)];
  }

  function block(d: DefId, b: Body<"owned">, out: string[]): void {
    for (;;) {
      switch (b.$) {
        case "let": {
          const [pre, x] = rhs(b.e, `v${b.v}`, b.into);
          out.push(...pre);
          if (pre.length === 0) out.push(...deeper(d, b.e, `let v${b.v}: u64 = ${x}`));
          b = b.k;
          continue;
        }
        case "lets": {
          const vs = b.vs.map((v) => `v${v}`);
          out.push(...deeper(d, b.e, `let ${tuple(vs)}${vs.length === 1 ? ": u64" : ""} = ${rhs(b.e, "")[1]}`));
          b = b.k;
          continue;
        }
        case "fork": {
          const rest = b.calls.slice(1).map((c, i) => ({ c, v: b.$ === "fork" ? b.vs[i + 1] : 0 }));
          for (const { c, v } of rest) {
            out.push(
              `let j${v}: u64 = 0`, "if rt.can_fork(l) {", ...closure(c, `c${v}`),
              `j${v} = rt.offer(m, mut l, c${v}, ${atom(c.xs.at(-1)!)})`, "}",
            );
          }
          out.push(...deeper(d, b.calls[0], `let v${b.vs[0]}: u64 = ${rhs(b.calls[0], "")[1]}`));
          for (const { c, v } of rest.reverse()) {
            out.push(
              `let v${v}: u64 = 0`, `if j${v} == 0 {`, ...deeper(d, c, `v${v} = ${rhs(c, "")[1]}`),
              "} else {", ...deeper(d, c, `v${v} = join(m, mut l, j${v})`), "}",
            );
          }
          b = b.k;
          continue;
        }
        case "keep":
          out.push(`rt.keep(m, v${b.v}, ${b.n})`);
          b = b.k;
          continue;
        case "sink":
          out.push(`rt.sink(m, mut l, v${b.v})`);
          b = b.k;
          continue;
        case "drop":
          out.push(`rt.drop(m, mut l, v${b.v}, ${b.n})`);
          b = b.k;
          continue;
        case "ret": {
          const [pre, x] = rhs(b.e, "result", b.into);
          out.push(...pre, `return ${x}`);
          return;
        }
        case "again":
          out.push(`continue(${b.xs.map(atom).join(", ")})`);
          return;
        case "absurd":
          out.push("return rt.absurd()");
          return;
        case "if": {
          // Blood's parser limits how deep blocks can nest, so the deeper
          // branch goes after the block instead of inside it.
          const yes = [...test_lets(b.s, b.t, b.how, b.spare)];
          block(d, b.yes, yes);
          if (!b.no) {
            out.push(...yes);
            return;
          }
          if (depth(b.yes) > depth(b.no)) {
            const orelse: string[] = [];
            block(d, b.no, orelse);
            out.push(`if !(${test(b.s, b.t)}) {`, ...orelse, "}", ...yes);
            return;
          }
          out.push(`if ${test(b.s, b.t)} {`, ...yes, "}");
          b = b.no;
          continue;
        }
      }
    }
  }

  function test(s: Local, t: Extract<Body<"owned">, { $: "if" }>["t"]): string {
    switch (t.$) {
      case "zero": return `v${s} == 0`;
      case "succ": return `v${s} != 0`;
      case "bits": return "true";
      case "leaf": return `rt.array_is_leaf(m, v${s})`;
      case "halves": return `!rt.array_is_leaf(m, v${s})`;
      case "ctor": return t.binds.length === 0 ? `v${s} == ${t.tag}` : `rt.is_ctor(m, v${s}, ${t.tag})`;
    }
  }

  function test_lets(s: Local, t: Extract<Body<"owned">, { $: "if" }>["t"], how: "take" | "keep" | "read", spare: Local | null): string[] {
    const kept = how === "keep" ? [`rt.keep(m, v${s}, 1)`] : [];
    switch (t.$) {
      case "zero": return [];
      case "succ": return [`let v${t.pred}: u64 = v${s} - 1`];
      case "bits": return [`let v${t.low}: u64 = v${s} & 1`, `let v${t.rest}: u64 = v${s} >> 1u64`];
      case "leaf":
        return [...kept, `let v${t.value}: u64 = rt.field(m, v${s}, 0)`, `rt.consume(m, mut l, v${s})`];
      case "halves":
        return [
          `let v${t.low}: u64 = rt.array_half(m, mut l, v${s}, 0)`,
          `let v${t.high}: u64 = rt.array_half(m, mut l, v${s}, 1)`,
          ...(how === "keep" ? [] : [`rt.sink(m, mut l, v${s})`]),
        ];
      case "ctor":
        return t.binds.length === 0 ? [] : [
          ...kept,
          ...t.binds.map((v, i) => `let v${v}: u64 = rt.field(m, v${s}, ${i})`),
          ...(how === "read" ? [] : [spare === null ? `rt.unpack(m, mut l, v${s}, ${t.binds.length})` : `let v${spare}: u64 = rt.empty(m, mut l, v${s})`]),
        ];
    }
  }

  function fn(d: Def<"owned">): string {
    views = false;
    const lines: string[] = [];
    if (rec.has(d.id) && d.params.length > 0 && code.has(d.id)) {
      const xs = d.params.map((v): Atom => ({ $: "var", v }));
      const over = `rt.hand_over(m, mut l, f, ${atom(xs.at(-1)!)})`;
      lines.push("if rt.too_deep(l) {", ...closure({ $: "call", f: d.id, xs }, "f"), 
        ...(d.many === null ? [`return ${over}`] : [`let r: u64 = ${over}`, ...unpacked("r", d.many), `return ${tuple(names(d.many))}`]), "}");
    }
    block(d.id, d.body, lines);
    const loops = lines.some((s) => s.startsWith("continue("));
    const params = d.params.map((v) => `, ${loops ? "p" : "v"}${v}: u64`).join("");
    const inner = lines.join("\n");
    // loaded once, since LLVM would load it again after every write in a loop
    const view = views ? ["let w: [std.sync.Atomic<u64>] = rt.words(m)"] : [];
    return [
      `// ${d.id}`,
      `fn ${fns.get(d.id)}(m: rt.Mem, mut l: rt.Lane${params}) -> ${tuple(Array(d.many ?? 1).fill("u64"))} needs { rt.Sys } {`,
      ...view,
      loops ? `loop (${d.params.map((v) => `v${v}: u64 = p${v}`).join(", ")}) {\n${inner}\n}` : inner,
      "}",
    ].join("\n");
  }

  function answer(d: Def<"owned">, call: string): string[] {
    const body = d.many !== null ? boxed(call, d.many) : d.lent.size > 0 ? [`let r: u64 = ${call}`, "r"] : [call];
    const ends = [...d.lent].map((i) => `rt.sink(m, mut l, ${i === d.params.length - 1 ? "x" : `c${i}`})`);
    return [...body.slice(0, -1), ...ends, body.at(-1)!];
  }

  /** Calls the def a closure points to, on its captures and one argument. */
  function dispatch(): string {
    const groups: string[] = [];
    for (let at = 0; at < codes.length; at += DISPATCH) {
      const arms = codes.slice(at, at + DISPATCH).map((id, i) => {
        const d = p.defs.find((d) => d.id === id)!;
        const caps = d.params.length - 1;
        const cs = [...Array(caps).keys()];
        const call = `${fns.get(id)}(m, mut l${cs.map((c) => `, c${c}`).join("")}, x)`;
        return caps === 0 && d.many === null && d.lent.size === 0 ? `${at + i} => ${call}` : [
          `${at + i} => {`,
          ...cs.map((c) => `let c${c}: u64 = rt.field(m, f, ${c})`),
          ...(caps === 0 ? [] : [`rt.unpack(m, mut l, f, ${caps})`]),
          ...answer(d, call), "}",
        ].join("\n");
      });
      groups.push(`fn apply${groups.length}(m: rt.Mem, mut l: rt.Lane, k: u64, f: u64, x: u64) -> u64 needs { rt.Sys } {\nmatch k {\n${arms.join("\n")}\n_ => rt.absurd()\n}\n}`);
    }
    const pick = groups.map((_, i) => `${i} => apply${i}(m, mut l, k, f, x)`).join("\n");
    return `${groups.join("\n")}
fn apply(m: rt.Mem, mut l: rt.Lane, f: u64, x: u64) -> u64 needs { rt.Sys } {
let k: u64 = rt.tag(m, f)
match k / ${DISPATCH} {
${pick}
_ => rt.absurd()
}
}`;
  }

  function run(): string {
    const e = p.entry;
    const main = `${fns.get(e.main)}(m, mut l)`;
    if (e.$ === "value") {
      return `let r: u64 = ${main}\nlet _ = ${fns.get(e.show)}(m, mut l, r)\nreturn 0`;
    }
    const effects = p.effects.map((x) => {
      const fn = rt.effect_fn(x.name);
      const cs = [...Array(x.args).keys()].map((c) => `, c${c}`).join("");
      const args = rt.uses_loop(fn) ? `m, mut l, mut io${cs}, k` : `m, mut l${cs}`;
      return [
        `${x.tag} => {`,
        ...[...Array(x.args).keys()].map((c) => `let c${c}: u64 = rt.field(m, op, ${c})`),
        `let k: u64 = rt.field(m, op, ${x.args})`,
        "rt.consume(m, mut l, op)",
        `let r: u64 = rt.${fn}(${args})${rt.fails(fn) ? "?" : ""}`,
        "if r == rt.PARKED { break }",
        "turn -= 1",
        "if turn == 0 {",
        "rt.queue(mut io, k, r)",
        "break",
        "}",
        "op = apply(m, mut l, k, r)", "}",
      ].join("\n");
    });
    return `let io = rt.Loop.new()
let start: u64 = ${main}
rt.spawn(mut io, start)
while rt.next(m, mut l, mut io) is .Some(step) {
let (f, x) = step
if x == rt.START {
f = apply(m, mut l, f, 0)
x = ${code.get(e.emit)}
}
let op: u64 = apply(m, mut l, f, x)
let turn: u64 = rt.TURN
loop {
match rt.tag(m, op) {
rt.EMIT => {
rt.sink(m, mut l, op)
rt.emitted(mut io)
break
}
rt.EXIT => {
rt.drain(m, mut l, mut io)
return rt.exit(m, mut l, op)
}
rt.HALT => {
rt.drain(m, mut l, mut io)
return rt.halt(m, mut l, op)?
}
${effects.join("\n")}
_ => { return rt.absurd().to_u8() }
}
}
}
0`;
  }

  const name = opts.package;
  const text = `// Generated by bend2blood.
namespace ${name}

${p.defs.map(fn).join("\n\n")}

${dispatch()}
${forks ? WORK : ""}
fn run(m: rt.Mem, mut l: rt.Lane) -> u8 needs { ${SERVICES} } fails { std.sys.IoError } {
${run()}
}

@c_fn("bend_main")
priv fn bend_main(_arg: u64) -> u64 {
provide { rt.Sys, rt.Posix, rt.Threads, rt.Opener, std.sys.ProcSys, std.sys.SystemStdio, std.sys.Clock.Live, std.sys.SystemEnv, std.sys.Random.Live, std.os.Libc } {
let m = rt.Mem.new(${opts.debug ? DEBUG_WORDS : HEAP_WORDS}, ${opts.debug}, rt.thread_option(${forks ? "std.os.cpu_count()" : "1"}))
let l = rt.open_thread(m, 0)
${forks ? `let status: u8 = 0
provide { std.tasks.PoolTasks } {
scope {
let workers = [fork { work(m, id) } for id in 1..m.jobs.threads()]
status = run(m, mut l) catch { _ => 1 }
${opts.debug ? "" : "rt.quit(status)\n"}rt.stop_workers(m)
for w in move workers { std.tasks.Task.join_ok(move w) }
}
}` : "let status: u8 = run(m, mut l) catch { _ => 1 }"}
${opts.debug ? `rt.close(m, mut l)
if m.live() != 0 {
std.sys.Stdio.eprintln("bend2blood: \${m.live()} nodes leaked")
rt.quit(70)
}
` : ""}rt.quit(status)
}
0
}

extern service Entry { @c_symbol("bend_main") fn main() -> std.ffi.CFn<u64>; }

pub fn main() -> u8 {
provide { Entry, rt.Sys, rt.Threads } { rt.start(Entry.main(), ${opts.debug ? DEBUG_STACK : STACK}) }
0
}
`;
  const files = new Map([
    ["package.blood", `Package {\n    name: "${name}"\n    version: "0.1.0"\n    entry: "${name}.main"\n    ffi: Ffi { symbols: ${JSON.stringify([...rt.symbols, "bend_main", "bend_open"])} }\n}\n`],
    ["main.blood", text],
  ]);
  for (const [f, s] of rt.files) files.set(`rt/${f}`, opts.debug ? s : unchecked(s));
  return files;
}

const tuple = (xs: string[]) => xs.length === 1 ? xs[0] : `(${xs.join(", ")})`;
const names = (n: number) => [...Array(n).keys()].map((i) => `r${i}`);

/** Closures and jobs carry one value, so an answer of many goes through a node. */
const boxed = (call: string, n: number) => [
  `let ${tuple(names(n))}${n === 1 ? ": u64" : ""} = ${call}`,
  `let r: u64 = rt.alloc(m, mut l, 0, ${n})`,
  ...names(n).map((x, i) => `rt.put(m, r, ${i}, ${x})`),
  "r",
];
const unpacked = (r: string, n: number) => [
  ...names(n).map((x, i) => `let ${x}: u64 = rt.field(m, ${r}, ${i})`),
  `rt.unpack(m, mut l, ${r}, ${n})`,
];

const unchecked = (s: string) => s.replace("const CHECKED: bool = true", "const CHECKED: bool = false");

function quote(s: string): string {
  const out = [...s].map((c) => {
    const u = c.codePointAt(0)!;
    if (c === "$") return "$$";
    if (c === '"' || c === "\\") return "\\" + c;
    if (c === "\n") return "\\n";
    return u < 32 || u === 127 ? `\\u{${u.toString(16)}}` : c;
  });
  return `"${out.join("")}"`;
}

const DEPTH = new WeakMap<Body<"owned">, number>();

/** How many blocks nest when a body is printed. */
function depth(b: Body<"owned">): number {
  const hit = DEPTH.get(b);
  if (hit !== undefined) return hit;
  const n = b.$ === "if"
    ? b.no ? fork(depth(b.yes), depth(b.no)) : depth(b.yes)
    : "k" in b ? depth(b.k) : 0;
  DEPTH.set(b, n);
  return n;
}

const fork = (a: number, b: number) => a === b ? a + 1 : Math.max(a, b);

/** What each thread does with jobs. It calls apply, so it cannot live in rt. */
/** What running effects may need. */
const SERVICES = "rt.Sys, rt.Posix, rt.Threads, rt.Opener, std.sys.ProcSys, std.sys.Stdio, std.sys.Clock, std.sys.Env, std.sys.Random";

const WORK = `
fn take_job(m: rt.Mem, mut l: rt.Lane) -> bool needs { rt.Sys } {
let job: u64 = rt.steal(m, l)
if job == 0 { return false }
let r: u64 = apply(m, mut l, rt.field(m, job, 0), rt.field(m, job, 1))
rt.finish(m, job, r)
true
}

fn join(m: rt.Mem, mut l: rt.Lane, job: u64) -> u64 needs { rt.Sys } {
if rt.withdraw_offer(m, mut l, job) {
let f: u64 = rt.field(m, job, 0)
let x: u64 = rt.field(m, job, 1)
rt.consume(m, mut l, job)
return apply(m, mut l, f, x)
}
let tries: u64 = 0
while !rt.is_done(m, job) {
if take_job(m, mut l) { tries = 0 } else { rt.pause(mut tries) }
}
rt.answer(m, mut l, job)
}

fn work(m: rt.Mem, id: u64) needs { rt.Sys } {
let l = rt.open_thread(m, id)
let tries: u64 = 0
while !rt.stopped(m) {
if take_job(m, mut l) { tries = 0 } else { rt.pause(mut tries) }
}
rt.close(m, mut l)
}
`;

function visit(b: Body<"owned">, f: (b: Body<"owned">) => void): void {
  f(b);
  if ("k" in b) visit(b.k, f);
  if (b.$ === "if") {
    visit(b.yes, f);
    if (b.no) visit(b.no, f);
  }
}

function has_forks(p: Program<"owned">): boolean {
  let found = false;
  for (const d of p.defs) visit(d.body, (b) => found ||= b.$ === "fork");
  return found;
}

/** Defs that can call themselves again through others. A closure call may reach any code. */
function recursive(p: Program<"owned">): Set<DefId> {
  const APPLY = "";
  const calls = new Map<DefId, Set<DefId>>([[APPLY, new Set(p.codes)]]);
  for (const d of p.defs) {
    const to = new Set<DefId>();
    calls.set(d.id, to);
    visit(d.body, (b) => {
      const es = b.$ === "let" || b.$ === "lets" || b.$ === "ret" ? [b.e] : b.$ === "fork" ? b.calls : [];
      for (const e of es) if (e.$ === "call") to.add(e.f); else if (e.$ === "apply") to.add(APPLY);
    });
  }
  const reach = (from: DefId) => {
    const seen = new Set<DefId>();
    const todo = [...calls.get(from)!];
    for (let k = todo.pop(); k !== undefined; k = todo.pop()) {
      if (seen.has(k)) continue;
      seen.add(k);
      todo.push(...calls.get(k)!);
    }
    return seen;
  };
  return new Set(p.defs.filter((d) => reach(d.id).has(d.id)).map((d) => d.id));
}
