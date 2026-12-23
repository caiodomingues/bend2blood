import { type Atom, type Body, type Def, type Program, free } from "./ir.ts";

/** Blood refuses a function whose branches run longer than its resolver's depth limit. */
const MAX_TESTS = 48;

/** Moves the rest of a long chain of tests into a def of its own. */
export function split(p: Program<"raw">): Program<"raw"> {
  const defs: Def<"raw">[] = [];

  function split_def(d: Def<"raw">): void {
    let parts = 0;
    const go = (b: Body<"raw">, tests: number): Body<"raw"> => {
      if (b.$ === "let") return { ...b, k: go(b.k, tests) };
      if (b.$ !== "if") return b;
      if (tests === MAX_TESTS) {
        const id = `${d.id} part ${++parts}`;
        const params = [...free(b)];
        split_def({ id, params, body: calls_back(b, d.id) });
        return { $: "ret", e: { $: "call", f: id, xs: params.map((v): Atom => ({ $: "var", v })) } };
      }
      return { ...b, yes: go(b.yes, tests + 1), no: b.no && go(b.no, tests + 1) };
    };
    defs.push({ ...d, body: go(d.body, 0) });
  }

  p.defs.forEach(split_def);
  return { ...p, defs };
}

/** Outside its own def, a tail call to it is an ordinary call. */
function calls_back(b: Body<"raw">, f: string): Body<"raw"> {
  switch (b.$) {
    case "let": return { ...b, k: calls_back(b.k, f) };
    case "if": return { ...b, yes: calls_back(b.yes, f), no: b.no && calls_back(b.no, f) };
    case "again": return { $: "ret", e: { $: "call", f, xs: b.xs } };
    default: return b;
  }
}
