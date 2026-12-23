# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

Of 481 programs in Bend's own test suites, 334 compile and print the expected output with no leaked memory. 115 use something not supported yet, and 32 only test Bend's checker.

Works: data types, closures, polymorphism and dependent types, `U32`, `Nat`, strings, arrays, deep recursion, `IO.print` and `IO.write`.

Not yet: `F32`, most other effects, printing a `main` that is not `IO`, `U32` or `Nat`, and running in parallel. [`test/known.tsv`](test/known.tsv) has the full list.

Not planned: GPU execution. A Bend `!` call runs on the CPU.

## Use

Needs [Bun](https://bun.sh) and Blood 0.0.19.

```sh
git clone --recurse-submodules https://github.com/caiodomingues/bend2blood
cd bend2blood && bun install
bun src/cli.ts program.bend -o out
cd out && blood build -o program && ./program
```

`--debug` adds checks for memory errors and leaks. It is slower and never reuses memory.

## Develop

```sh
bun run typecheck && bun run lint
bun run rt        # tests of the Blood runtime
bun run conform   # Bend's test programs, about a minute on 8 cores
```

[docs/architecture](docs/architecture/README.md) explains how it works.

## License

MIT. `vendor/bend2` is a submodule of Bend, under Apache-2.0.
