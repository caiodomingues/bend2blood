import { type Atom, type Body, type Def, type Program, free, test_binds } from "./ir.ts";

/** Blood's resolver refuses 192 nested levels, and a binding can take two. */
const MAX_DEPTH = 64;

/** Moves the rest of a long body into a def of its own. */
export function split(p: Program<"raw">): Program<"raw"> {
  const defs: Def<"raw">[] = [];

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
      if (b.$ === "let") return { ...b, k: go(b.k, depth + 1) };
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
