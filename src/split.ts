import { type Atom, type Body, type Def, type Program, free, rhs_atoms, test_binds } from "./ir.ts";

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
    const go = (b: Body<"raw">, depth: number): Body<"raw"> => {
      if (b.$ !== "let" && b.$ !== "lets" && b.$ !== "fork" && b.$ !== "if") return b;
      if (depth >= MAX_DEPTH) {
        const id = `${d.id} part ${++parts}`;
        const params = [...free(b)];
        split_def({ ...d, id, params, body: calls_back(b, d.id) });
        return { $: "ret", e: { $: "call", f: id, xs: params.map((v): Atom => ({ $: "var", v })) } };
      }
      if (b.$ === "let") return { ...b, k: go(b.k, depth + (plain(b) ? LET_IN_A_ROW : 1)) };
      if (b.$ === "lets") return { ...b, k: go(b.k, depth + b.vs.length) };
      if (b.$ === "fork") return { ...b, k: go(b.k, depth + 2 * b.vs.length) };
      const inner = depth + 1 + test_binds(b.t).length;
      return { ...b, yes: go(b.yes, inner), no: b.no && go(b.no, inner) };
    };
    defs.push({ ...d, body: go(d.body, 0) });
  }

  p.defs.forEach(split_def);
  return { ...p, defs };
}

/** Outside its own def, a tail call to it is an ordinary call. */
function calls_back(b: Body<"raw">, f: string): Body<"raw"> {
  switch (b.$) {
    case "let":
    case "lets":
    case "fork": return { ...b, k: calls_back(b.k, f) };
    case "if": return { ...b, yes: calls_back(b.yes, f), no: b.no && calls_back(b.no, f) };
    case "again": return { $: "ret", e: { $: "call", f, xs: b.xs } };
    default: return b;
  }
}
