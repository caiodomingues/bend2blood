import * as fs from "node:fs";
import * as Bend from "../../../vendor/bend2/bend2/bend.ts";
type H = Bend.HTerm;
const [file, out] = process.argv.slice(2);
const book = Bend.book_nil();
await Bend.book_load(book, file, "", new Map());
Bend.book_valid(book);
class Unsup extends Error {}
const uns = (m: string): never => { throw new Unsup(m); };
const M = "4294967295";
const bin = (o: string, w = false) => (a: string[]) => w ? `(${a[0]} ${o} ${a[1]}) & ${M}` : `${a[0]} ${o} ${a[1]}`;
const cmpo = (o: string) => (a: string[]) => `b2w(${a[0]} ${o} ${a[1]})`;
const OPS: Record<string, (a: string[]) => string> = {
  "U32.add": bin("+", true), "U32.sub": a => `(${a[0]} + 4294967296 - ${a[1]}) & ${M}`,
  "U32.mul": a => `${a[0]}.wrapping_mul(${a[1]}) & ${M}`,
  "U32.div": a => `if ${a[1]} == 0 { 0 } else { ${a[0]} / ${a[1]} }`, "U32.mod": a => `if ${a[1]} == 0 { ${a[0]} } else { ${a[0]} % ${a[1]} }`,
  "U32.and": bin("&"), "U32.or": bin("|"), "U32.xor": bin("^"), "U32.not": a => `${a[0]} ^ ${M}`,
  "U32.inc": a => `(${a[0]} + 1) & ${M}`, "U32.shl": a => `(${a[0]} << 1u64) & ${M}`, "U32.shr": a => `${a[0]} >> 1u64`,
  "U32.shln": a => `if ${a[1]} >= 32 { 0 } else { (${a[0]} << ${a[1]}) & ${M} }`, "U32.shrn": a => `if ${a[1]} >= 32 { 0 } else { ${a[0]} >> ${a[1]} }`,
  "U32.is_zero": a => `b2w(${a[0]} == 0)`, "U32.cmp": a => `cmp(${a[0]}, ${a[1]})`, "Nat.cmp": a => `cmp(${a[0]}, ${a[1]})`,
  "U32.to_nat": a => a[0], "U32.from_nat": a => `${a[0]} & ${M}`,
  "Nat.add": a => `nat_chk(${a[0]} + ${a[1]})`, "Nat.double": a => `nat_chk(${a[0]} + ${a[0]})`, "Nat.sub": a => `if ${a[0]} < ${a[1]} { 0 } else { ${a[0]} - ${a[1]} }`,
  "Nat.mul": a => `nat_chk(${a[0]} * ${a[1]})`, "Nat.is_lt": cmpo("<"),
  "Nat.divmod": a => `if ${a[1]} == 0 { pair(mut h, 0, ${a[0]}) } else { pair(mut h, ${a[0]} / ${a[1]}, ${a[0]} % ${a[1]}) }`,
  "Array.new": a => `arr_new(mut h, ${a[0]}, ${a[1]})`, "Array.set": a => `arr_set(mut h, ${a.join(", ")})`,
  "Array.get": a => `arr_get(mut h, ${a.join(", ")})`, "Array.swap": a => `arr_swap(mut h, ${a.join(", ")})`,
  "Array.clone": a => `arr_clone(mut h, ${a[0]})`, "Array.size": a => `pair(mut h, ${a[0]}, h.m[${a[0]}])`,
};
for (const [k, o] of Object.entries({ is_eq: "==", is_ne: "!=", is_lt: "<", is_le: "<=", is_gt: ">", is_ge: ">=" })) OPS["U32." + k] = cmpo(o);
const fns: string[] = [], ids = new Map<string, number>(), queue: (() => void)[] = [];
const clos: { cap: number; call: (caps: string[], x: string) => string }[] = [];
const effs: string[] = [];
let uid = 0;
const doms = (k: string) => Bend.tele_unbind(book, (book.tlds[k] as any).T).doms;
const domc = new Map<string, any>();
const dm = (k: string) => { if (!domc.has(k)) domc.set(k, doms(k)); return domc.get(k); };
const ctrIx = (k: string) => { const c = book.ctrs[k]; const a = book.tlds[c.f] as Bend.ADT; return { i: a.c.findIndex(x => x.k === k), n: c.n, c, a }; };
const ctrQ = new Map<string, boolean[]>();
function ctrLive(k: string): boolean[] {
  if (!ctrQ.has(k)) { const { n, a, c } = ctrIx(k); const d = Bend.tele_unbind(book, c.T).doms; ctrQ.set(k, d.slice(d.length - n).map(x => x[0].$ !== "None")); }
  return ctrQ.get(k)!;
}
const force = (t: H): H => { t = Bend.term_force(t); while (t.$ === "Ann" || t.$ === "Rwt") t = Bend.term_force(t.$ === "Ann" ? t.x : t.f); return t; };
type Env = Map<number, string>;
type Ctx = { L: string[]; env: Env; self?: { k: string; n: number } };
const fresh = () => "v" + uid++;
const bindv = (c: Ctx, e: string) => { const v = fresh(); c.L.push(`let ${v}: u64 = ${e}`); return v; };
function defFn(k: string): number {
  if (ids.has(k)) return ids.get(k)!;
  const id = ids.size; ids.set(k, id);
  const d = book.tlds[k] as Bend.Def;
  queue.push(() => {
    if (d.i) {
      const n = dm(k).length; let e = effs.indexOf(k); if (e < 0) e = effs.push(k) - 1;
      const ps = [...Array(n).keys()].map(i => "p" + i);
      fns.push(`fn f${id}(mut h: Heap${ps.map(p => `, ${p}: u64`).join("")}) -> u64 { // ${k}\n let r: u64 = h.m.len()\n h.m.push(${100 + e})\n${ps.map(p => ` h.m.push(${p})`).join("\n")}\n r }`); return;
    }
    if (!d.e) uns("unfilled law " + k);
    const n = d.n, ps = [...Array(n).keys()].map(i => "p" + i), as = ps.map((_, i) => "a" + i);
    const selfTail = n > 0;
    const c: Ctx = { L: [], env: new Map(), self: selfTail ? { k, n } : undefined };
    body(c, Bend.term_higher(d.e!), as);
    const usesLoop = c.L.join("\n").includes("continue(");
    const head = `fn f${id}(mut h: Heap${ps.map(p => `, ${p}: u64`).join("")}) -> u64 { // ${k}\n`;
    fns.push(head + (usesLoop ? `loop (${ps.map((p, i) => `a${i}: u64 = ${p}`).join(", ")}) {\n${c.L.join("\n")}\n}\n}`
      : `${ps.map((p, i) => `let a${i}: u64 = ${p}`).join("\n")}\n${c.L.join("\n")}\n}`));
  });
  return id;
}
const arity = (k: string) => { const d = book.tlds[k] as Bend.Def; return d.i ? dm(k).length : d.n; };
function newClo(cap: number, call: (c: string[], x: string) => string) { clos.push({ cap, call }); return clos.length - 1; }
function alloc(c: Ctx, tag: number | string, xs: string[]) { const v = fresh(); c.L.push(`let ${v}: u64 = h.m.len()`, `h.m.push(${tag})`, ...xs.map(x => `h.m.push(${x})`)); return v; }
const paps = new Map<string, number>();
function papId(k: string, m: number): number {
  const key = k + "/" + m; if (paps.has(key)) return paps.get(key)!;
  const n = arity(k);
  const id = newClo(m, (cs, x) => {
    if (OPS[k]) { const lv = dm(k).map((d: any) => d[0].$ !== "None"); if (m + 1 === n) return OPS[k]([...cs, x].filter((_, i) => lv[i])); }
    else if (m + 1 === n) return `f${defFn(k)}(mut h, ${[...cs, x].join(", ")})`;
    const p2 = papId(k, m + 1); return `{ let r: u64 = h.m.len()\n h.m.push(${p2})\n${[...cs, x].map(q => ` h.m.push(${q})`).join("\n")}\n r }`;
  });
  paps.set(key, id); return id;
}
function app1(c: Ctx, f: string, x: string) { return bindv(c, `apply(mut h, ${f}, ${x})`); }
function strOf(t: H): string | null { t = force(t); return t.$ === "Lit" && t.k === "String" ? t.v as string : null; }
function call(c: Ctx, k: string, args: H[]): { k: string; xs: string[] } {
  const q = dm(k); return { k, xs: args.map((a, i) => q[i] && q[i][0].$ === "None" ? "0u64" : expr(c, a)) };
}
function spine(t: H): [H, H[]] { const as: H[] = []; t = force(t); while (t.$ === "App") { as.unshift(t.x); t = force(t.f); } return [t, as]; }
function emitCall(k: string, xs: string[]) { return `f${defFn(k)}(mut h${xs.map(x => ", " + x).join("")})`; }
function expr(c: Ctx, t0: H): string {
  const t = force(t0);
  switch (t.$) {
    case "Var": return c.env.get(t.i) ?? uns("unbound " + t.k);
    case "Lit": {
      if (t.k === "String") { const s = t.v as string; return bindv(c, `str_lit(mut h, "${[...s].map(ch => { const u = ch.codePointAt(0)!; return ch === '"' || ch === "\\" || ch === "$" ? "\\" + ch : u === 10 ? "\\n" : u < 32 || u === 127 ? uns("ctl char") : ch; }).join("")}", ${ctrIx("SNil").i}, ${ctrIx("SCon").i})`); }
      return String(t.v) + "u64";
    }
    case "Ctr": {
      if (t.k === "Zero") return "0u64";
      if (t.k === "Succ") { let n = 1, b = force(t.x[0]); while (b.$ === "Ctr" && b.k === "Succ") { n++; b = force(b.x[0]); } return bindv(c, `nat_chk(${expr(c, b)} + ${n})`); }
      if (t.k === "U32" || t.k === "Chr" || t.k === "F32") return expr(c, t.x[0]);
      if (t.k === "WNil") return "0u64";
      if (t.k === "WCon") { const a = expr(c, t.x[0]), b = expr(c, t.x[1]); return bindv(c, `(${a} & 1) | (${b} << 1u64)`); }
      const { i, n, a } = ctrIx(t.k); if (a.b && ["Array"].includes(book.ctrs[t.k].f)) uns("array ctor " + t.k);
      if (n === 0) return `${(9223372036854775808n + BigInt(i))}u64`;
      const lv = ctrLive(t.k), xs = t.x.map((x, j) => lv[j] === false ? "0u64" : expr(c, x)); return alloc(c, i, xs);
    }
    case "Let": { const o = openLet(c, t); return expr(c, o); }
    case "Lam": case "Mat": case "Efq": return closure(c, t);
    case "Ref": case "App": {
      const [hd, as] = spine(t);
      if (hd.$ === "Ref") {
        const tld = book.tlds[hd.k]; if (tld?.$ !== "Def") return "0u64";
        const n = arity(hd.k);
        if (as.length < n) { const { xs } = call(c, hd.k, as); return alloc(c, papId(hd.k, as.length), xs); }
        const { xs } = call(c, hd.k, as.slice(0, n)); const lv = dm(hd.k).map((d: any) => d[0].$ !== "None");
        let r = OPS[hd.k] ? bindv(c, OPS[hd.k](xs.filter((_, i) => lv[i]))) : bindv(c, emitCall(hd.k, xs));
        const q = dm(hd.k); as.slice(n).forEach((a, i) => { r = app1(c, r, q[n + i]?.[0].$ === "None" ? "0u64" : expr(c, a)); }); return r;
      }
      let f = expr(c, hd); for (const a of as) f = app1(c, f, expr(c, a)); return f;
    }
    default: return "0u64";
  }
}
function openLet(c: Ctx, t: Extract<H, { $: "Let" }>): H {
  const vs = t.v.map((v, j) => t.q[j]?.$ === "None" ? "0u64" : expr(c, v));
  const ps = t.k.map((k, j) => { const i = 1000000 + uid++; c.env.set(i, vs[j]); return Bend.Var<Bend.HBody>(k, i); });
  return (t.f as any)(ps);
}
function closure(c: Ctx, t: H): string {
  const caps = [...new Set(c.env.values())].filter(v => /^[a-z]/.test(v));
  const id = uid++, ps = caps.map((_, i) => "c" + i), ren = new Map(caps.map((v, i) => [v, ps[i]]));
  const env: Env = new Map([...c.env].map(([k, v]) => [k, ren.get(v) ?? v]));
  const cc: Ctx = { L: [], env }; body(cc, t, ["x"]);
  const txt = cc.L.join("\n"); const used = ps.map((p, i) => new RegExp(`\\b${p}\\b`).test(txt) ? i : -1).filter(i => i >= 0);
  fns.push(`fn l${id}(mut h: Heap${used.map(i => `, ${ps[i]}: u64`).join("")}, x: u64) -> u64 {\n${txt}\n}`);
  const fid = newClo(used.length, (cs, x) => `l${id}(mut h${cs.map(y => ", " + y).join("")}, ${x})`);
  return alloc(c, fid, used.map(i => caps[i]));
}
function body(c: Ctx, t0: H, args: string[]): void {
  const t = force(t0);
  if (t.$ === "Lam" && args.length) { const i = 1000000 + uid++; const c2 = { ...c, env: new Map(c.env).set(i, args[0]) }; return body(c2, (t.f as any)(Bend.Var(t.k, i)), args.slice(1)); }
  if (t.$ === "Efq" && args.length) { c.L.push("unreachable_arm()"); return; }
  if (t.$ === "Let") { const c2 = { ...c, env: new Map(c.env) }; return body(c2, openLet(c2, t), args); }
  if (t.$ === "Mat" && args.length) {
    const s = args[0], k = t.k, fam = book.ctrs[k].f; let cond: string, fs: string[]; const pre: string[] = [];
    if (k === "Zero") { cond = `${s} == 0`; fs = []; } else if (k === "Succ") { cond = `${s} != 0`; fs = [`${s} - 1`]; }
    else if (["U32", "Chr", "F32"].includes(k)) { cond = "true"; fs = [s]; } else if (k === "WNil") { cond = "true"; fs = []; }
    else if (k === "WCon") { cond = "true"; fs = [`NUL + (${s} & 1)`, `${s} >> 1u64`]; }
    else if (fam === "Array") uns("match on Array"); else { const { i, n, a } = ctrIx(k); cond = a.c.length === 1 ? "true" : `tag(h, ${s}) == ${i}`; fs = [...Array(n).keys()].map(j => `h.m[${s} + ${j + 1}]`); }
    const arm = (h: H, bs: string[], rest: string[]) => { const L: string[] = []; const vs = bs.map(b => { const v = fresh(); L.push(`let ${v}: u64 = ${b}`); return v; }); body({ ...c, L, env: new Map(c.env) }, h, [...vs, ...rest]); return L.join("\n"); };
    const a1 = arm(t.h, fs!, args.slice(1));
    if (cond! === "true" || force(t.m).$ === "Efq") { c.L.push(a1); return; }
    c.L.push(`if ${cond!} {\n${a1}\n} else {\n${arm(t.m, [], args)}\n}`); return;
  }
  if (args.length) { let f = expr(c, t); for (const a of args) f = app1(c, f, a); c.L.push(ret(c, f)); return; }
  if ((t.$ === "App") && c.self) { const [hd, as] = spine(t); if (hd.$ === "Ref" && hd.k === c.self.k && as.length === c.self.n) { const { xs } = call(c, hd.k, as); c.L.push(`continue(${xs.join(", ")})`); return; } }
  c.L.push(ret(c, expr(c, t)));
}
const ret = (_c: Ctx, v: string) => `return ${v}`;
try {
  const main = book.tlds.main as Bend.Def; if (!main) uns("no main");
  const d = dm("main"); const io = d.length === 2; const T = Bend.tele_unbind(book, main.T).ret as any;
  if (!io && !(d.length === 0 && ["U32", "Nat", "String"].includes(T.k))) uns("main type " + T.$ + " " + (T.k ?? ""));
  const mid = defFn("main");
  const emit = newClo(0, (_, x) => `{ let r: u64 = h.m.len()\n h.m.push(${ctrIx("Emit").i})\n h.m.push(${x})\n r }`);
  while (queue.length) queue.shift()!();
  const ap: string[] = [];
  for (let i = 0; i < clos.length; i++) { ap.push(` ${i} => ${clos[i].call([...Array(clos[i].cap).keys()].map(j => `h.m[f + ${j + 1}]`).map((e, j) => `c${j}`), "x").replace(/^/, `{ ${[...Array(clos[i].cap).keys()].map(j => `let c${j}: u64 = h.m[f + ${j + 1}]`).join("\n")}\n`)} }`); while (queue.length) queue.shift()!(); }
  const W = "std.sys.Stdio.write_out";
  const ef = effs.map((k, e) => { const base = `op + 1`, kont = `h.m[op + ${dm(k).length}]`;
    if (k === "IO.print" || k === "IO.write") return ` ${100 + e} => { let b = str_out(h, h.m[${base}])\n ${k === "IO.print" ? "b.push_byte(10)\n" : ""} ${W}(b.view_of())?\n let kk: u64 = ${kont}\n op = apply(mut h, kk, ${9223372036854775808n}) }`;
    return uns("effect " + k); });
  const run = io ? `let e: u64 = h.m.len()\n h.m.push(${emit})\n let op: u64 = ${arity("main") === 0 ? `f${mid}(mut h)\n op = apply(mut h, op, 0)\n op = apply(mut h, op, e)` : uns("main arity")}
 while true { let t: u64 = tag(h, op)\n match t { ${ctrIx("Emit").i} => { return 0 }\n ${ctrIx("Exit").i} => { return h.m[op + 1].to_u8() }\n ${ctrIx("Halt").i} => { return h.m[op + 1].to_u8() }\n${ef.join("\n")}\n _ => { return 99 } } }\n 0`
    : T.k === "String" ? uns("String value main") : `let r: u64 = f${mid}(mut h)\n ${W}("\${r}${T.k === "Nat" ? "n" : ""}\\n")?\n 0`;
  const src = `namespace app\n${fs.readFileSync(import.meta.dir + "/rt.blood", "utf8")}\nfn apply(mut h: Heap, f: u64, x: u64) -> u64 {\n let k: u64 = h.m[f]\n match k {\n${ap.join("\n")}\n _ => unreachable_arm() } }\n${fns.join("\n")}\npub fn main() -> u8 needs { std.sys.Stdio } fails { std.sys.IoError } {\n let h = Heap { m: Vec.with_capacity<u64>(1048576), code: 0 }\n ${run}\n}\n`;
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + "/main.blood", src);
  fs.writeFileSync(out + "/package.blood", `Package {\n    name: "app"\n    version: "0.1.0"\n    entry: "app.main"\n}\n`);
} catch (e) { if (e instanceof Unsup) { console.error("UNSUPPORTED " + e.message); process.exit(3); } throw e; }
