import { type Atom, type Body, type Call, type Def, type Local, type Program, free, rhs_atoms, test_binds } from "./ir.ts";
import { repeats } from "./flat.ts";

/** Blood's resolver refuses 192 nested levels, and a binding can take two. */
const MAX_DEPTH = 64;
/** Lets in a row share their levels, but only about 500 of them. */
const LET_IN_A_ROW = 1 / 6;

/** Moves the rest of a long body into a def of its own. */
export function split(p: Program<"raw">): Program<"raw"> {
  const defs: Def<"raw">[] = [];

  /** True if b prints as one let, without a keep or a sink next to it. */
  const plain = (b: Extract<Body<"raw">, { $: "let" }>): boolean => {
    if (b.e.$ === "node" || b.e.$ === "array" || b.e.$ === "clo" || b.e.$ === "text") return false;
    const later = free(b.k);
    const nodes = rhs_atoms(b.e).flatMap((a) => a.$ === "var" && !p.locals.is_word(a.v) ? [a.v] : []);
    return (p.locals.is_word(b.v) || later.has(b.v)) && new Set(nodes).size === nodes.length
      && nodes.every((v, i) => later.has(v) === (b.e.$ === "borrow" && i === 0));
  };

  function split_def(d: Def<"raw">): void {
    let parts = 0;
    const width = 1 + Math.max(d.params.length, d.many ?? 1);
    // a part of a loop gives back this many values, and each takes a level
    const limit = repeats(d.body) ? MAX_DEPTH - width : MAX_DEPTH;
    const go = (b: Body<"raw">, depth: number): Body<"raw"> => {
      if (b.$ !== "let" && b.$ !== "lets" && b.$ !== "fork" && b.$ !== "if") return b;
      if (depth >= limit) {
        const id = `${d.id} part ${++parts}`;
        const params = [...free(b)];
        const e: Call = { $: "call", f: id, xs: params.map(at) };
        if (!repeats(b)) {
          split_def({ ...d, id, params, body: b });
          return { $: "ret", e };
        }
        split_def({ ...d, id, params, body: one_turn(b, d.many, width), record: null, many: width });
        const more = p.locals.fresh("word");
        const vs = Array.from({ length: width - 1 }, () => p.locals.fresh());
        return {
          $: "lets", vs: [more, ...vs], e,
          k: {
            $: "if", s: more, t: { $: "ctor", tag: 1, binds: [] },
            yes: { $: "again", xs: vs.slice(0, d.params.length).map(at) },
            no: { $: "ret", e: d.many === null ? { $: "atom", a: at(vs[0]) } : { $: "many", xs: vs.slice(0, d.many).map(at) } },
          },
        };
      }
      if (b.$ === "let") return { ...b, k: go(b.k, depth + (plain(b) ? LET_IN_A_ROW : 1)) };
      if (b.$ === "lets") return { ...b, k: go(b.k, depth + b.vs.length) };
      if (b.$ === "fork") return { ...b, k: go(b.k, depth + 2 * b.vs.length) };
      const inner = depth + 1 + test_binds(b.t).length;
      return { ...b, yes: go(b.yes, inner), no: b.no && go(b.no, inner) };
    };
    defs.push({ ...d, body: go(d.body, 0) });
  }

  /**
   * The body of a loop's part. It answers 1 and what the next turn starts with,
   * or 0 and the answer of the loop. If it called the loop instead, each turn
   * could take stack: LLVM makes such a call a jump only if the arguments of
   * both functions take the same room.
   */
  function one_turn(b: Body<"raw">, many: number | null, width: number): Body<"raw"> {
    const answer = (more: bigint, xs: Atom[]): Body<"raw"> => {
      const pad = Array<Atom>(width - 1 - xs.length).fill({ $: "word", n: 0n });
      return { $: "ret", e: { $: "many", xs: [{ $: "word", n: more }, ...xs, ...pad] } };
    };
    const go = (b: Body<"raw">): Body<"raw"> => {
      switch (b.$) {
        case "let":
        case "lets":
        case "fork": return { ...b, k: go(b.k) };
        case "if": return { ...b, yes: go(b.yes), no: b.no && go(b.no) };
        case "again": return answer(1n, b.xs);
        case "absurd": return b;
        case "ret": {
          if (b.e.$ === "atom") return answer(0n, [b.e.a]);
          if (b.e.$ === "many") return answer(0n, b.e.xs);
          if (many === null) {
            const v = p.locals.fresh();
            return { $: "let", v, e: b.e, k: answer(0n, [at(v)]) };
          }
          if (b.e.$ !== "call") throw new Error(`a ${b.e.$} cannot answer many values`);
          const vs = Array.from({ length: many }, () => p.locals.fresh());
          return { $: "lets", vs, e: b.e, k: answer(0n, vs.map(at)) };
        }
      }
    };
    return go(b);
  }

  p.defs.forEach(split_def);
  return { ...p, defs };
}

const at = (v: Local): Atom => ({ $: "var", v });
