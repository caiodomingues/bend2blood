# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

Of 738 programs in Bend's own test suites, 487 compile and print the expected output with no leaked memory. 197 do not work yet, and 54 only test Bend's checker.

Works: the whole pure language (data types, closures, polymorphism, dependent types, `U32`, `F32`, `Nat`, strings, arrays, deep recursion), printing the value of a pure `main`, and these effects: console output, arguments, environment, clock, random numbers, `IO.sleep`, `IO.spawn`, `IO.fork` and channels.

Not yet: running in parallel, files, TCP, UDP and `Process.run`. Programs that define their own effects in C or JavaScript cannot work. [`test/known.tsv`](test/known.tsv) has the full list.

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
