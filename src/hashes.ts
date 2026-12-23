// Rewrites the hashes in rt/*.blood. Run it only after reviewing each changed def.
import * as fs from "node:fs";
import * as path from "node:path";
import { BASE, def_hash, load } from "./core.ts";
import { NATIVE, RT_DIR, runtime_read } from "./rt.ts";

const book = await load(BASE);
for (const [file, text] of runtime_read().files) {
  const next = text.replace(NATIVE, (all, def: string, old: string) => {
    const hash = def_hash(book, def);
    if (hash !== old) console.log(`${def} ${old} -> ${hash}`);
    return all.replace(`${def} ${old}`, `${def} ${hash}`);
  });
  if (next !== text) fs.writeFileSync(path.join(RT_DIR, file), next);
}
