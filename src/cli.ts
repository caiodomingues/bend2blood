#!/usr/bin/env bun
import { parseArgs } from "node:util";
import { compile, library_name, write_package } from "./index.ts";

const USAGE = "usage: bend2blood <file.bend> -o <dir> [--debug] [--laws | --lib --export <def> ...]";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string", short: "o" }, debug: { type: "boolean" }, laws: { type: "boolean" }, lib: { type: "boolean" }, export: { type: "string", multiple: true }, help: { type: "boolean", short: "h" } },
});
if (values.help) {
  console.log(USAGE);
} else if (positionals.length !== 1 || !values.out || !values.lib !== !values.export || (values.lib && values.laws)) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  const r = await compile(positionals[0], { debug: values.debug, laws: values.laws, exports: values.export });
  if (r.ok) {
    write_package(r.files, values.out);
    if (values.lib) console.log(`library ${library_name(positionals[0])}: see "Calling Bend from Blood" in the README of bend2blood`);
    if (r.laws) {
      console.log(`${r.laws.tested.length} laws to test: run "blood test --all-reaching --engine native" in ${values.out}`);
      for (const { name, why } of r.laws.skipped) console.log(`skipped ${name}: ${why}`);
    }
  } else {
    console.error(r.error.kind === "unsupported" ? `bend2blood: not supported yet: ${r.error.message}` : r.error.message);
    process.exitCode = r.error.kind === "unsupported" ? 3 : 1;
  }
}
