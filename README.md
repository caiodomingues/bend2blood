# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

Of 737 programs in Bend's own test suites, 540 compile and print the expected output with no leaked memory. 143 do not work yet, and 54 only test Bend's checker.

Works: the whole pure language (data types, closures, polymorphism, dependent types, `U32`, `F32`, `Nat`, strings, arrays, deep recursion), printing the value of a pure `main`, and these effects: console output, arguments, environment, clock, random numbers, `IO.sleep`, `IO.spawn`, `IO.fork`, channels, files, TCP, UDP and `Process.run`.

Parallel lets (`a b = f(x) g(y)`) run on several threads.

Not yet: windows and audio. Programs that define their own effects in C or JavaScript cannot work. [`test/known.tsv`](test/known.tsv) has the full list.

Not planned: GPU execution. A Bend `!` call runs on the CPU.

## Use

Needs [Bun](https://bun.sh) and Blood 0.0.19.

```sh
git clone --recurse-submodules https://github.com/caiodomingues/bend2blood
cd bend2blood && bun install
bun src/cli.ts program.bend -o out
cd out && blood build -o program && ./program
```

A program uses all cores by default. `./program +RTS --threads 4` sets the number of threads.

`--debug` adds checks for memory errors and leaks. It is slower and never reuses memory.

## Speed

On a CPU, between about the same speed as the C that Bend itself produces and four times slower. That C can also use the GPU, which is much faster on some programs. All 17 of Bend's runtime benchmarks give the right answer. Seconds with 8 threads on an 8-core Mac, CPU only (`--gpu off` for Bend), one run each:

| Benchmark | bend2blood | Bend's C |
|---|---|---|
| hashmap | 0.5 | 0.6 |
| gameoflife | 1.9 | 2.1 |
| symreg | 0.9 | 0.9 |
| nbody | 1.2 | 1.2 |
| merkle | 1.4 | 1.2 |
| queens | 1.5 | 1.3 |
| mandelbrot | 1.3 | 1.0 |
| editdist | 1.3 | 0.9 |
| raytrace | 2.1 | 1.3 |
| tree-radix | 1.9 | 0.9 |
| lexer | 1.2 | 0.6 |
| tree-matmul | 1.8 | 0.8 |
| terrain | 1.2 | 0.5 |
| bfs | 1.9 | 0.8 |
| tree-bitonic | 5.8 | 1.6 |
| kmeans | 2.1 | 0.6 |
| histogram | 1.8 | 0.5 |

## Develop

```sh
bun run typecheck && bun run lint
bun run rt        # tests of the Blood runtime
bun run conform   # Bend's test programs, about four minutes on 8 cores; also try --release
```

[docs/architecture](docs/architecture/README.md) explains how it works.

## License

MIT. `vendor/bend2` is a submodule of Bend, under Apache-2.0.
