#!/usr/bin/env bun
import { parseArgs } from "node:util";
import { compile, write_package } from "./index.ts";

const USAGE = "usage: bend2blood <file.bend> -o <dir> [--debug]";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string", short: "o" }, debug: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});
if (values.help) {
  console.log(USAGE);
} else if (positionals.length !== 1 || !values.out) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  const r = await compile(positionals[0], { debug: values.debug });
  if (r.ok) {
    write_package(r.files, values.out);
  } else {
    console.error(r.error.kind === "unsupported" ? `bend2blood: not supported yet: ${r.error.message}` : r.error.message);
    process.exitCode = r.error.kind === "unsupported" ? 3 : 1;
  }
}
