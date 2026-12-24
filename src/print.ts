import { call_graph, exits, repeats } from "./calls.ts";
import type { Atom, Body, Call, Def, DefId, Export, Law, Local, Port, Program, Rhs } from "./ir.ts";
import type { Held, Runtime } from "./rt.ts";

export type PrintOptions = {
  package: string;
  /** Catches use after free and reports leaked nodes. Never reuses memory. */
  debug: boolean;
};

/** The heap is reserved, not touched: 8 GiB of address space, less on a Linux machine with less memory. */
const HEAP_WORDS = "rt.heap_words(rt.WORDS)";
/** Without reuse a long program would fill the memory of the machine. */
const DEBUG_WORDS = `rt.heap_words(${2 ** 27})`;
/** Bytes reserved for recursion. An endless one touches all of it before it stops. */
const STACK = 2 ** 32;
const DEBUG_STACK = 2 ** 30;
/** Blood's compiler fails on a match with many hundreds of arms. */
const DISPATCH = 128;
const NONE: ReadonlySet<DefId> = new Set();
/** One thread runs everything, with a stack that needs no limit. */
const NO_FORKS = { depths: NONE, checks: NONE, forking: NONE };

export function print(p: Program<"owned">, rt: Runtime, opts: PrintOptions): Map<string, string> {
  const fns = new Map(p.defs.map((d, i) => [d.id, `f${i}`]));
  const code = new Map(p.codes.map((id, i) => [id, i]));
  const calls = call_graph(p);
  const forks = calls.branches.size > 0;
  const { depths, checks, forking } = forks ? calls : NO_FORKS;
  // what a thread hands over is a closure
  for (const d of p.defs) if (checks.has(d.id) && !code.has(d.id)) code.set(d.id, code.size);
  const codes = [...code.keys()];
  const lent = new Map(p.defs.map((d) => [d.id, d.lent]));
  const params = new Map(p.defs.map((d) => [d.id, d.params]));
  const kind = (v: Local): Held => p.locals.kind(v) ?? "u64";
  const atom = (a: Atom, to: Held = "u64") => a.$ === "word" ? literal(a.n, to) : held(`v${a.v}`, kind(a.v), to);
  const let_v = (v: Local, x: string, from: Held = "u64") => `let v${v}: ${kind(v)} = ${held(x, from, kind(v))}`;
  const binding = (d: Def<"owned">) => d.params.map((v) => `v${v}: ${kind(v)} = p${v}`).join(", ");

  /** The def being printed. */
  let self: Def<"owned">;
  /** Whether the function being printed reads the heap through w. */
  let views = false;
  /**
   * Whether it is the copy of a def for when all slots for offers are taken.
   * None gets free before that call ends, so nothing below it can fork.
   */
  let plain = false;
  const words = () => {
    views = true;
    return "w";
  };

  /** Statements, then the expression that holds the value. */
  function rhs(e: Rhs, name: string, into: Local | null = null): [string[], string] {
    const args = (xs: Atom[]) => xs.map((a) => ", " + atom(a)).join("");
    const params_of = (f: DefId, xs: Atom[]) => xs.map((a, i) => ", " + atom(a, kind(params.get(f)![i]))).join("");
    const node = (tag: number, xs: Atom[]): [string[], string] => [[
      `let ${name}: u64 = rt.${into === null ? `new(m, ${words()}, mut l` : `renew(${words()}, v${into}`}, ${tag}, ${xs.length})`,
      ...xs.map((a, i) => `rt.set(w, ${name}, ${i}, ${atom(a)})`).reverse(),
    ], name];
    switch (e.$) {
      case "atom": return [[], atom(e.a, answers(e))];
      case "many": return [[], tuple(e.xs.map((a) => atom(a)))];
      case "borrow":
      case "op": return [[], `rt.${e.op}(${[...(rt.uses_words(e.op) ? [words()] : rt.uses_heap(e.op) ? ["m, mut l"] : []), ...e.xs.map((a, i) => atom(a, rt.types(e.op).args[i]))].join(", ")})`];
      case "text": return [[], `rt.text(m, mut l, ${quote(e.s)})`];
      case "node": return e.packed ? [[], `rt.pack(${e.tag}, ${atom(e.xs[0])})`] : node(e.tag, e.xs);
      case "array": return [[
        `let ${name}: u64 = rt.array(m, mut l, ${Math.log2(e.xs.length)})`,
        ...e.xs.map((a, i) => `rt.put(m, ${name}, ${i}, ${atom(a)})`),
      ], name];
      case "clo": {
        const id = code.get(e.code)!;
        return e.xs.length === 0 ? [[], `${id}u64`] : node(id, e.xs);
      }
      case "call": return [[], called(e.f, params_of(e.f, e.xs), deeper())];
      case "apply": return [[], `apply(m, mut l${forks ? `, ${deeper()}` : ""}${args(e.xs)})`];
    }
  }

  /** The type of the expression that rhs makes. */
  const answers = (e: Rhs): Held =>
    e.$ === "op" || e.$ === "borrow" ? rt.types(e.op).ret : e.$ === "atom" && e.a.$ === "var" ? kind(e.a.v) : "u64";

  const deeper = () => `rt.deeper(d, ${calls.weights.get(self.id)})`;

  /** levels: how many calls may still nest. */
  const called = (f: DefId, args: string, levels: string, from = "") =>
    `${from}${name_of(f)}(m, mut l${depths.has(f) ? `, ${levels}` : ""}${args})`;
  const name_of = (f: DefId) => (plain && forking.has(f) ? "s" : "") + fns.get(f);

  /** A closure owns what it holds, so what is lent to the call gets a reference. */
  function closure(c: Call, name: string): string[] {
    const xs = c.xs.slice(0, -1);
    const keeps = c.xs.flatMap((a, i) => lent.get(c.f)!.has(i) && a.$ === "var" && !p.locals.is_word(a.v) ? [`rt.keep(m, v${a.v}, 1)`] : []);
    const [pre, x] = rhs({ $: "clo", code: c.f, xs }, name);
    return [...keeps, ...(pre.length === 0 ? [`let ${name}: u64 = ${x}`] : pre)];
  }

  function block(b: Body<"owned">, out: string[]): void {
    for (;;) {
      switch (b.$) {
        case "let": {
          const [pre, x] = rhs(b.e, `v${b.v}`, b.into);
          out.push(...pre);
          if (pre.length === 0) out.push(let_v(b.v, x, answers(b.e)));
          b = b.k;
          continue;
        }
        case "lets":
          out.push(`let ${tuple(b.vs.map((v) => `x${v}`))}${b.vs.length === 1 ? ": u64" : ""} = ${rhs(b.e, "")[1]}`);
          out.push(...b.vs.map((v) => let_v(v, `x${v}`)));
          b = b.k;
          continue;
        case "fork":
          fork(b.vs, b.calls, out);
          b = b.k;
          continue;
        case "keep":
          out.push(`rt.keep(m, v${b.v}, ${b.n})`);
          b = b.k;
          continue;
        case "sink":
          out.push(`rt.${p.locals.get(b.v) === "cells" ? "sink_cells" : "sink"}(m, mut l, v${b.v})`);
          b = b.k;
          continue;
        case "drop":
          out.push(`rt.give(m, ${words()}, mut l, v${b.v}, ${b.n})`);
          b = b.k;
          continue;
        case "ret": {
          const [pre, x] = rhs(b.e, "result", b.into);
          out.push(...pre, `return ${held(x, answers(b.e), "u64")}`);
          return;
        }
        case "again":
          out.push(`continue(${b.xs.map((a, i) => atom(a, kind(self.params[i]))).join(", ")})`);
          return;
        case "absurd":
          out.push(`return ${tuple(["rt.absurd()", ...Array<string>((self.many ?? 1) - 1).fill("0u64")])}`);
          return;
        case "if": {
          // Blood's parser limits how deep blocks can nest, so the deeper
          // branch goes after the block instead of inside it.
          const yes = [...test_lets(b.s, b.t, b.how, b.spare)];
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

  /** Offers all calls but the first, runs that one, then runs or awaits the others. */
  function fork(vs: Local[], calls: Call[], out: string[]): void {
    const go = (c: Call) => rhs(c, "")[1];
    if (plain) return void out.push(...vs.map((v, i) => `let v${v}: u64 = ${go(calls[i])}`));
    const rest = calls.slice(1).map((c, i) => ({ c, v: vs[i + 1] }));
    out.push(...vs.map((v) => `let v${v}: u64 = 0`), "if rt.can_fork(l) {");
    for (const { c, v } of rest) {
      out.push(
        `let j${v}: u64 = 0`, "if rt.can_fork(l) {", ...closure(c, `c${v}`),
        `j${v} = rt.offer(m, mut l, c${v}, ${atom(c.xs.at(-1)!)})`, "}",
      );
    }
    out.push(`v${vs[0]} = ${go(calls[0])}`);
    for (const { c, v } of rest.reverse()) {
      out.push(`v${v} = if j${v} == 0 { ${go(c)} } else { join(m, mut l, ${deeper()}, j${v}) }`);
    }
    plain = true;
    out.push("} else {", ...vs.map((v, i) => `v${v} = ${go(calls[i])}`), "}");
    plain = false;
  }

  function test(s: Local, t: Extract<Body<"owned">, { $: "if" }>["t"]): string {
    switch (t.$) {
      case "zero": return `v${s} == 0`;
      case "succ": return `v${s} != 0`;
      case "bits": return "true";
      case "leaf": return `rt.array_is_leaf(m, v${s})`;
      case "halves": return `!rt.array_is_leaf(m, v${s})`;
      case "ctor": return t.binds.length === 0 ? `v${s} == ${t.tag}` : `rt.${t.packed ? "is_packed" : "is_ctor"}(v${s}, ${t.tag})`;
    }
  }

  function test_lets(s: Local, t: Extract<Body<"owned">, { $: "if" }>["t"], how: "take" | "keep" | "read", spare: Local | null): string[] {
    const kept = how === "keep" ? [`rt.keep(m, v${s}, 1)`] : [];
    switch (t.$) {
      case "zero": return [];
      case "succ": return [`let v${t.pred}: u64 = v${s}.wrapping_sub(1)`];
      case "bits": {
        const w = atom({ $: "var", v: s });
        return [`let v${t.low}: u64 = ${w} & 1`, `let v${t.rest}: u64 = ${w} >> 1u64`];
      }
      case "leaf":
        return [...kept, `let v${t.value}: u64 = rt.field(m, v${s}, 0)`, `rt.consume(m, mut l, v${s})`];
      case "halves":
        return [
          `let v${t.low}: u64 = rt.array_half(m, mut l, v${s}, 0)`,
          `let v${t.high}: u64 = rt.array_half(m, mut l, v${s}, 1)`,
          ...(how === "keep" ? [] : [`rt.sink(m, mut l, v${s})`]),
        ];
      case "ctor": {
        if (t.packed) return [let_v(t.binds[0], `rt.unpacked(v${s})`)];
        const n = t.binds.length;
        return n === 0 ? [] : [
          ...kept,
          ...t.binds.map((v, i) => let_v(v, `rt.get(${words()}, v${s}, ${i})`)).reverse(),
          ...(how === "read" ? [] : [spare === null ? `rt.unpack(m, w, mut l, v${s}, ${n})` : `let v${spare}: u64 = rt.clear(m, w, mut l, v${s}, ${n})`]),
        ];
      }
    }
  }

  /** The functions of a def. */
  function fn(d: Def<"owned">): string {
    self = d;
    const out = [...(checks.has(d.id) ? [handed_over(d)] : []), ...entered(d)];
    if (forking.has(d.id)) {
      plain = true;
      out.push(...entered(d));
      plain = false;
    }
    return `// ${d.id}\n${out.join("\n")}`;
  }

  function func(attr: string, name: string, d: Def<"owned">, p: "v" | "p", first: string[], lines: () => string[]): string {
    views = false;
    const inner = lines();
    // loaded once, since LLVM would load it again after every write in a loop
    const view = views ? [`let w: [std.sync.Atomic<u64>] = rt.words(m)`] : [];
    return [
      `${attr}fn ${name}(m: rt.Mem, mut l: rt.Lane${depths.has(d.id) ? ", d: u64" : ""}${d.params.map((v) => `, ${p}${v}: ${kind(v)}`).join("")}) -> ${tuple(Array(d.many ?? 1).fill("u64"))} needs { rt.Sys } {`,
      ...first, ...view, ...inner, "}",
    ].join("\n");
  }

  /** Runs a call that is too deep for this thread on the main one. */
  function handed_over(d: Def<"owned">): string {
    const xs = d.params.map((v): Atom => ({ $: "var", v }));
    const over = `rt.hand_over(m, mut l, f, ${atom(xs.at(-1)!)})`;
    return func("@inline(never) ", `${fns.get(d.id)}_deep`, d, "v", ["let _ = d"], () => [
      ...closure({ $: "call", f: d.id, xs }, "f"),
      ...(d.many === null ? [`return ${over}`] : [`let r: u64 = ${over}`, ...unpacked("r", d.many), `return ${tuple(names(d.many))}`]),
    ]);
  }

  /** The def itself. Its short ways out are copied into the callers, so those need no call. */
  function entered(d: Def<"owned">): string[] {
    const name = name_of(d.id);
    const cut = calls.cyclic.has(d.id) ? exits(d, calls.cyclic) : null;
    if (!cut) return [whole(calls.inlined.has(d.id) || (plain && calls.branches.has(d.id) && !checks.has(d.id)) ? "@inline(always) " : "", name, d, d.body)];
    const args = `${depths.has(d.id) ? ", d" : ""}${d.params.map((v) => `, v${v}`).join("")}`;
    return [
      func("@inline(always) ", name, d, "v", [], () => [
        ...cut.tests.flatMap(({ s, t, yes, how, spare, body }) => {
          const side = yes ? test_lets(s, t, how, spare) : [];
          block(body, side);
          return [`if ${yes ? test(s, t) : `!(${test(s, t)})`} {`, ...side, "}"];
        }),
        `return ${name}_rest(m, mut l${args})`,
      ]),
      whole("@inline(never) ", `${name}_rest`, d, cut.rest),
    ];
  }

  function whole(attr: string, name: string, d: Def<"owned">, b: Body<"owned">): string {
    const loops = repeats(b);
    const p = loops ? "p" : "v";
    const deep = checks.has(d.id) ? [`if rt.too_deep(d) { return ${fns.get(d.id)}_deep(m, mut l, d${d.params.map((v) => `, ${p}${v}`).join("")}) }`] : [];
    return func(attr, name, d, p, deep, () => {
      const lines: string[] = [];
      block(b, lines);
      return loops ? [`loop (${binding(d)}) {`, ...lines, "}"] : lines;
    });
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
        const call = called(id, d.params.map((v, i) => ", " + held(i === caps ? "x" : `c${i}`, "u64", kind(v))).join(""), "d");
        return caps === 0 && d.many === null && d.lent.size === 0 ? `${at + i} => ${call}` : [
          `${at + i} => {`,
          ...cs.map((c) => `let c${c}: u64 = rt.field(m, f, ${c})`),
          ...(caps === 0 ? [] : [`rt.unpack(m, rt.words(m), mut l, f, ${caps})`]),
          ...answer(d, call), "}",
        ].join("\n");
      });
      groups.push(`fn apply${groups.length}(m: rt.Mem, mut l: rt.Lane${forks ? ", d: u64" : ""}, k: u64, f: u64, x: u64) -> u64 needs { rt.Sys } {\nmatch k {\n${arms.join("\n")}\n_ => rt.absurd()\n}\n}`);
    }
    const pick = groups.map((_, i) => `${i} => apply${i}(m, mut l${forks ? ", d" : ""}, k, f, x)`).join("\n");
    return `${groups.join("\n")}
fn apply(m: rt.Mem, mut l: rt.Lane${forks ? ", d: u64" : ""}, f: u64, x: u64) -> u64 needs { rt.Sys } {
let k: u64 = rt.tag(f)
match k / ${DISPATCH} {
${pick}
_ => rt.absurd()
}
}`;
  }

  function run(): string {
    const e = p.entry;
    if (e.$ === "laws" || e.$ === "library") throw new Error(`${e.$} without main`);
    const levels = "rt.levels(l)";
    const main = called(e.main, "", levels);
    const at = forks ? `, ${levels}` : "";
    if (e.$ === "value") {
      return `let r: u64 = ${main}\nlet _ = ${called(e.show, `, ${held("r", "u64", kind(params.get(e.show)![0]))}`, levels)}\nreturn 0`;
    }
    const effects = p.effects.map((x, id) => {
      const cs = [...Array(x.args).keys()].map((c) => `c${c}`);
      const call = () => {
        if (x.c) return `rt.foreign(m, mut l, mut io, ${id}, [${cs.join(", ") || "0u64"}], k)`;
        const fn = rt.effect_fn(x.name);
        const args = ["m", "mut l", ...rt.uses_loop(fn) ? ["mut io", ...cs, "k"] : cs];
        return `rt.${fn}(${args.join(", ")})`;
      };
      return [
        `${x.tag} => {`,
        ...[...Array(x.args).keys()].map((c) => `let c${c}: u64 = rt.field(m, op, ${c})`),
        `let k: u64 = rt.field(m, op, ${x.args})`,
        "rt.consume(m, mut l, op)",
        `let r: u64 = ${call()}`,
        "if r == rt.PARKED { break }",
        "turn -= 1",
        "if turn == 0 {",
        "rt.queue(mut io, k, r)",
        "break",
        "}",
        `op = apply(m, mut l${at}, k, r)`, "}",
      ].join("\n");
    });
    return `let io = rt.Loop.new()
let start: u64 = ${main}
rt.spawn(mut io, start)
while rt.next(m, mut l, mut io) is .Some(step) {
let (f, x) = step
if x == rt.START {
f = apply(m, mut l${at}, f, 0)
x = ${code.get(e.emit)}
}
let op: u64 = apply(m, mut l${at}, f, x)
let turn: u64 = rt.TURN
loop {
match rt.tag(op) {
rt.EMIT => {
rt.sink(m, mut l, op)
rt.emitted(mut io)
break
}
rt.EXIT => {
rt.drain(m, mut l, mut io)
return rt.end_loop(io, rt.exit(m, mut l, op))
}
rt.HALT => {
rt.drain(m, mut l, mut io)
return rt.end_loop(io, rt.halt(m, mut l, op))
}
${effects.join("\n")}
_ => { return rt.absurd().to_u8() }
}
}
}
${opts.debug ? "rt.drain(m, mut l, mut io)\n" : ""}rt.end_loop(io, 0)`;
  }

  /**
   * Runs a law on every combination of small numbers, or on made values if it
   * takes anything else. One thread, so no fork takes a slot.
   */
  function law({ name, vars, left, right }: Law): string {
    const run = (f: DefId, xs: string[]) =>
      called(f, xs.map((x, i) => `, ${held(x, "u64", kind(params.get(f)![i]))}`).join(""), "rt.levels(l)");
    const xs = vars.map((_, i) => `n${i}`);
    const numbers = vars.every((v) => v.make === null);
    const top = Math.max(2, Math.min(MAX_INPUT, Math.floor(LAW_CASES ** (1 / Math.max(1, vars.length)))));
    const inputs = numbers ? xs.map((x) => `for ${x} in 0..${top}u64 {`) : [
      `for i in 0..${MADE_CASES}u64 {`,
      // small values first, so that the first failure is easy to read
      ...vars.map((v, k) => {
        const seed = `rt.gen_next(i, ${k})`;
        return `let ${xs[k]}: u64 = ${v.make === null ? `rt.gen_nat(${seed})` : run(v.make, [seed, `i * ${MAX_SIZE} / ${MADE_CASES} + 1`])}`;
      }),
    ];
    const say = (s: string) => `rt.show_text(b${quote(s)})`;
    return [
      `test ${quote(`law ${name}`)} {`, "provide { rt.Sys } {",
      `let m = rt.Mem.new(${opts.debug ? DEBUG_WORDS : HEAP_WORDS}, ${opts.debug}, 1)`, "let l = rt.open_thread(m, 0)",
      ...inputs,
      // each side takes its own reference, and one stays to show
      ...xs.map((x) => `rt.keep(m, ${x}, 2)`),
      `let x: u64 = ${run(left, xs)}`,
      `let y: u64 = ${run(right, xs)}`,
      "if !rt.same(m, mut l, x, y) {",
      say(`${name} fails`),
      ...vars.flatMap((v, i) => [say(`${i === 0 ? " for " : ", "}${v.name} = `), `let _ = ${run(v.show, [xs[i]])}`]),
      say("\n"),
      `std.test.fail_msg(${quote(name)})`, "}",
      ...["x", "y", ...xs].map((x) => `rt.sink(m, mut l, ${x})`),
      ...(numbers ? xs.map(() => "}") : ["}"]),
      "rt.close(m, mut l)", ...(opts.debug ? ["assert m.live() == 0"] : []),
      "}", "}",
    ].join("\n");
  }

  /** A function with the types of Blood. It owns the heap, so a call that stops frees it too. */
  function exported({ name, def, params: ps, result }: Export): string {
    const names = new Set<string>(OWN_NAMES);
    const xs = ps.map((p) => {
      let x = p.name === "_" ? "x" : blood_name(p.name);
      while (names.has(x) || OWN_NAME.test(x)) x += "_";
      names.add(x);
      return x;
    });
    const body: string[] = [];
    let last = 0;
    /** The word of a value from Blood. */
    const enter = (x: string, t: Port): string => {
      if (t === "u32") return `${x}.to_u64()`;
      if (t === "bool") return `if ${x} { 1u64 } else { 0u64 }`;
      if (t === "nat") return `rt.nat_add(${x}, 0)`;
      const v = `x${last += 1}_`;
      const [a, b] = t.pair.map((t, i) => {
        const y = `${v}${i}`;
        body.push(`let ${y}: u64 = ${enter(`${x}.${i}`, t)}`);
        return y;
      });
      body.push(`let ${v}: u64 = rt.pair(m, mut l, ${a}, ${b})`);
      return v;
    };
    const args = xs.map((x, i) => {
      const w = enter(x, ps[i].type);
      body.push(`let a${i}_: u64 = ${w}`);
      return `, ${held(`a${i}_`, "u64", kind(params.get(def)![i]))}`;
    });
    body.push(`let r: u64 = ${called(def, args.join(""), "rt.levels(l)", "code.")}`);
    const outs: Port[] = [];
    /** Reads the words of an answer, and answers with the value for Blood. */
    const leave = (r: string, t: Port): string => {
      if (typeof t === "string") {
        const o = `o${outs.push(t) - 1}_`;
        body.push(`${o} = ${r}`);
        return t === "u32" ? `rt.u32_of(${o})` : t === "bool" ? `${o} != 0` : o;
      }
      return `(${t.pair.map((t, i) => leave(`rt.field(m, ${r}, ${i})`, t)).join(", ")})`;
    };
    const value = leave("r", result);
    body.push("rt.sink(m, mut l, r)", "rt.close(m, mut l)", ...(opts.debug ? ["assert m.live() == 0"] : []));
    return [
      `pub fn ${blood_name(name)}(${xs.map((x, i) => `${x}: ${port_type(ps[i].type)}`).join(", ")}) -> ${port_type(result)} needs { rt.Sys } fails { Stopped } {`,
      // not DEBUG_WORDS: macOS keeps a freed block of that size and clears all of it for the next call
      `let m = rt.Mem.new(${HEAP_WORDS}, ${opts.debug}, 1)`, "let l = rt.open_thread(m, 0)",
      ...outs.map((_, i) => `let o${i}_: u64 = 0`),
      `let message: [u8; ${MESSAGE}] = [0; ${MESSAGE}]`,
      "let length: i64 = rt.Sys.call(|_ctx: std.ffi.Ctx| -> () {", ...body,
      `}, std.ffi.Ctx.null(), mut message, rt.stack_bytes(${opts.debug ? DEBUG_STACK : STACK}))`,
      "if length != 0 { fail Stopped { why: rt.reason(message, length) } }",
      value, "}",
    ].join("\n");
  }

  const name = opts.package;
  const defs = `// Generated by bend2blood.
namespace ${p.entry.$ === "library" ? `${name}.code` : name}

${p.defs.map(fn).join("\n\n")}

${dispatch()}
${forks ? WORK : ""}`;
  if (p.entry.$ === "library") {
    return library(`// Generated by bend2blood.
namespace ${name}

/// The Bend code stopped before it had an answer.
pub struct Stopped { pub why: str }

${p.entry.exports.map(exported).join("\n\n")}
`);
  }
  if (p.entry.$ === "laws") {
    return package_of(name, "", `${name}_tests.blood`, `${defs}\n${p.entry.laws.map(law).join("\n\n")}\n`);
  }
  const text = `${defs}
fn run(m: rt.Mem, mut l: rt.Lane) -> u8 needs { ${SERVICES} } {
${run()}
}

@c_fn("bend_main")
priv fn bend_main(_arg: u64) -> u64 {
provide { rt.Sys, rt.Posix, rt.Effects, rt.Threads, rt.Opener, std.sys.ProcSys, std.sys.SystemStdio, std.sys.Clock.Live, std.sys.SystemEnv, std.sys.Random.Live, std.os.Libc } {
let m = rt.Mem.new(${opts.debug ? DEBUG_WORDS : HEAP_WORDS}, ${opts.debug}, rt.thread_option(${forks ? "std.os.cpu_count()" : "1"}))
let l = rt.open_thread(m, 0)
${forks ? `let status: u8 = 0
provide { std.tasks.PoolTasks } {
scope {
let workers = [fork { work(m, id) } for id in 1..m.jobs.threads()]
status = run(m, mut l)
${opts.debug ? "" : "rt.quit(status)\n"}rt.stop_workers(m)
for w in move workers { std.tasks.Task.join_ok(move w) }
}
}` : "let status: u8 = run(m, mut l)"}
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
provide { Entry, rt.Sys, rt.Threads } { rt.start(Entry.main(), rt.stack_bytes(${opts.debug ? DEBUG_STACK : STACK})) }
0
}
`;
  return package_of(name, `    entry: "${name}.main"\n`, "main.blood", text);

  function package_of(name: string, entry: string, file: string, text: string): Map<string, string> {
    const used = p.c_source === null || p.entry.$ !== "io" ? rt.files : rt.foreign;
    const symbols = JSON.stringify([...rt.symbols(used.values()), "bend_main", "bend_open"]);
    const link = used === rt.foreign ? `, common: Link { c_sources: ["rt/effects.c"], c_flags: ["-O2"] }` : "";
    const files = new Map([
      ["package.blood", `Package {\n    name: "${name}"\n    version: "0.1.0"\n${entry}    ffi: Ffi { symbols: ${symbols}${link} }\n}\n`],
      [file, text],
    ]);
    for (const [f, s] of used) files.set(`rt/${f}`, opts.debug ? s : unchecked(s));
    if (link) files.set("rt/effects.c", p.c_source!);
    return files;
  }

  /** Names of C functions and of rt start with the package, so that a program can have two libraries. */
  function library(text: string): Map<string, string> {
    const own = (s: string) => s.replace(/\bbend_(call|leave)\b/g, `${name}_bend_$1`);
    // inside name.code, Blood looks for rt only at the top; comments and texts stay as they are
    const code = defs.replace(/\/\/.*|"(?:[^"\\]|\\.)*"|\brt\./g, (s) => s === "rt." ? `${name}.rt.` : s);
    const files = new Map([[`${name}.blood`, text], ["code.blood", code]]);
    for (const [f, s] of rt.library) {
      if (IO_FILES.has(f)) continue;
      const mine = own(s).replace(/^namespace rt$/m, `namespace ${name}.rt`);
      files.set(`rt/${f}`, opts.debug ? mine : unchecked(mine));
    }
    const symbols = JSON.stringify(rt.symbols(files.values()));
    files.set("package.blood", `Package {
    name: "${name}"
    version: "0.1.0"
    caps: []
    ffi: Ffi { symbols: ${symbols}, common: Link { c_sources: ["rt/call.c"], c_flags: ["-O2"] } }
}
`);
    return files;
  }
}

/** Parts of the runtime that only programs with effects use. */
const IO_FILES = new Set(["file.blood", "foreign.blood", "io.blood", "loop.blood", "net.blood", "posix.blood", "process.blood", "start.blood", "wait.blood"]);

/** Room for the longest message of rt.stop. */
const MESSAGE = 256;

const port_type = (t: Port): string =>
  t === "nat" ? "u64" : typeof t === "string" ? t : `(${t.pair.map(port_type).join(", ")})`;

/** What the wrapper of an export calls its own variables. */
const OWN_NAME = /^[aox]\d+_\d?$/;
const OWN_NAMES = ["m", "l", "r", "message", "length", "code", "rt", "std"];
/** Words that Blood takes as names only after r#. */
const KEYWORDS = new Set("namespace priv fn struct enum const test requires ensures view mut move let if else match loop for recur continue while return break region self true false assert fail try provide scope fork all race quote".split(" "));

export function blood_name(s: string): string {
  const x = s.replace(/\W/g, "_").replace(/^(?![a-z_])/i, "_");
  return KEYWORDS.has(x) ? `r#${x}` : x;
}

/** x, which is of type `from`, as one of type `to`. */
function held(x: string, from: Held, to: Held): string {
  if (from === to) return x;
  const word = from === "u64" ? x : `rt.${from}_word(${x})`;
  return to === "u64" ? word : `rt.${to}_of(${word})`;
}

const literal = (n: bigint, to: Held) => to === "f32" ? `rt.f32_of(${n}u64)` : `${n}${to}`;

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
  `rt.unpack(m, rt.words(m), mut l, ${r}, ${n})`,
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
    ? b.no ? nested(depth(b.yes), depth(b.no)) : depth(b.yes)
    : "k" in b ? depth(b.k) : 0;
  DEPTH.set(b, n);
  return n;
}

const nested = (a: number, b: number) => a === b ? a + 1 : Math.max(a, b);

/** Laws run on numbers below this, or fewer if they have many variables. */
const MAX_INPUT = 8;
const LAW_CASES = 4096;
/** Made values: how many, and up to how many constructors deep. */
const MADE_CASES = 400;
const MAX_SIZE = 8;

/** What running effects may need. */
const SERVICES = "rt.Sys, rt.Posix, rt.Effects, rt.Threads, rt.Opener, std.sys.ProcSys, std.sys.Stdio, std.sys.Clock, std.sys.Env, std.sys.Random";

/** What each thread does with jobs. It calls apply, so it cannot live in rt. */
const WORK = `
fn take_job(m: rt.Mem, mut l: rt.Lane, d: u64) -> bool needs { rt.Sys } {
let job: u64 = rt.steal(m, l, d)
if job == 0 { return false }
let r: u64 = apply(m, mut l, d, rt.field(m, job, 0), rt.field(m, job, 1))
rt.finish(m, job, r)
true
}

fn join(m: rt.Mem, mut l: rt.Lane, d: u64, job: u64) -> u64 needs { rt.Sys } {
if rt.withdraw_offer(m, mut l, job) {
let f: u64 = rt.field(m, job, 0)
let x: u64 = rt.field(m, job, 1)
rt.consume(m, mut l, job)
return apply(m, mut l, d, f, x)
}
let tries: u64 = 0
while !rt.is_done(m, job) {
if take_job(m, mut l, d) { tries = 0 } else { rt.pause(mut tries) }
}
rt.answer(m, mut l, job)
}

fn work(m: rt.Mem, id: u64) needs { rt.Sys } {
let l = rt.open_thread(m, id)
let tries: u64 = 0
while !rt.stopped(m) {
if take_job(m, mut l, rt.levels(l)) { tries = 0 } else { rt.pause(mut tries) }
}
rt.close(m, mut l)
}
`;
