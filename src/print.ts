import type { Atom, Body, Def, Local, Program, Rhs } from "./ir.ts";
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
  const atom = (a: Atom) => a.$ === "word" ? `${a.n}u64` : `v${a.v}`;

  /** Statements, then the expression that holds the value. */
  function rhs(e: Rhs, name: string): [string[], string] {
    const args = (xs: Atom[]) => xs.map((a) => ", " + atom(a)).join("");
    const node = (tag: number, xs: Atom[]): [string[], string] => [[
      `let ${name}: u64 = rt.alloc(m, mut l, ${tag}, ${xs.length})`,
      ...xs.map((a, i) => `rt.put(m, ${name}, ${i}, ${atom(a)})`),
    ], name];
    switch (e.$) {
      case "atom": return [[], atom(e.a)];
      case "op": return [[], rt.uses_heap(e.op) ? `rt.${e.op}(m, mut l${args(e.xs)})` : `rt.${e.op}(${e.xs.map(atom).join(", ")})`];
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

  function block(b: Body<"owned">, out: string[]): void {
    for (;;) {
      switch (b.$) {
        case "let": {
          const [pre, x] = rhs(b.e, `v${b.v}`);
          out.push(...pre);
          if (pre.length === 0) out.push(`let v${b.v}: u64 = ${x}`);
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
        case "ret": {
          const [pre, x] = rhs(b.e, "result");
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
          const yes = [...test_lets(b.s, b.t, b.reuse)];
          block(b.yes, yes);
          if (!b.no) {
            out.push(...yes);
            return;
          }
          if (depth(b.yes) > depth(b.no)) {
            const orelse: string[] = [];
            block(b.no, orelse);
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

  function test_lets(s: Local, t: Extract<Body<"owned">, { $: "if" }>["t"], reuse: boolean): string[] {
    const kept = reuse ? [`rt.keep(m, v${s}, 1)`] : [];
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
          ...(reuse ? [] : [`rt.sink(m, mut l, v${s})`]),
        ];
      case "ctor":
        return t.binds.length === 0 ? [] : [
          ...kept,
          ...t.binds.map((v, i) => `let v${v}: u64 = rt.field(m, v${s}, ${i})`),
          `rt.consume(m, mut l, v${s})`,
        ];
    }
  }

  function fn(d: Def<"owned">): string {
    const lines: string[] = [];
    block(d.body, lines);
    const loops = lines.some((s) => s.startsWith("continue("));
    const params = d.params.map((v) => `, ${loops ? "p" : "v"}${v}: u64`).join("");
    const inner = lines.join("\n");
    return [
      `// ${d.id}`,
      `fn ${fns.get(d.id)}(m: rt.Mem, mut l: rt.Lane${params}) -> u64 needs { rt.Sys } {`,
      loops ? `loop (${d.params.map((v) => `v${v}: u64 = p${v}`).join(", ")}) {\n${inner}\n}` : inner,
      "}",
    ].join("\n");
  }

  /** Calls the def a closure points to, on its captures and one argument. */
  function dispatch(): string {
    const groups: string[] = [];
    for (let at = 0; at < p.codes.length; at += DISPATCH) {
      const arms = p.codes.slice(at, at + DISPATCH).map((id, i) => {
        const caps = p.defs.find((d) => d.id === id)!.params.length - 1;
        const cs = [...Array(caps).keys()];
        const call = `${fns.get(id)}(m, mut l${cs.map((c) => `, c${c}`).join("")}, x)`;
        return caps === 0 ? `${at + i} => ${call}` : [
          `${at + i} => {`,
          ...cs.map((c) => `let c${c}: u64 = rt.field(m, f, ${c})`),
          "rt.consume(m, mut l, f)", call, "}",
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

fn run(m: rt.Mem, mut l: rt.Lane) -> u8 needs { rt.Sys, std.sys.Stdio, std.sys.Clock, std.sys.Env, std.sys.Random } fails { std.sys.IoError } {
${run()}
}

@c_fn("bend_main")
priv fn bend_main(_arg: u64) -> u64 {
let m = rt.Mem.new(${opts.debug ? DEBUG_WORDS : HEAP_WORDS}, ${opts.debug})
let l = rt.open()
provide { rt.Sys, std.sys.SystemStdio, std.sys.Clock.Live, std.sys.SystemEnv, std.sys.Random.Live } {
let status: u8 = run(m, mut l) catch { _ => 1 }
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
    ["package.blood", `Package {\n    name: "${name}"\n    version: "0.1.0"\n    entry: "${name}.main"\n    ffi: Ffi { symbols: ${JSON.stringify([...rt.symbols, "bend_main"])} }\n}\n`],
    ["main.blood", text],
  ]);
  for (const [f, s] of rt.files) files.set(`rt/${f}`, s);
  return files;
}

function quote(s: string): string {
  const out = [...s].map((c) => {
    const u = c.codePointAt(0)!;
    if (c === '"' || c === "\\" || c === "$") return "\\" + c;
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
