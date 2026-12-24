# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

Of 737 programs in Bend's own test suites, 578 compile and print the expected output with no leaked memory. 23 do not work yet, most of them because their C code depends on the inside of Bend's own runtime. Bend itself does not compile 82 others to a native program, and 54 only test its checker.

Works: the whole pure language (data types, closures, polymorphism, dependent types, `U32`, `F32`, `Nat`, strings, arrays, deep recursion), printing the value of a pure `main`, and these effects: console output, arguments, environment, clock, time zone, random numbers, `IO.sleep`, `IO.spawn`, `IO.fork`, channels, files, TCP, UDP and `Process.run`.

Parallel lets (`a b = f(x) g(y)`) run on several threads.

Also works: [effects that you write in C](#effects-in-c). Not yet: windows and audio. Effects that exist only in JavaScript cannot work. [`test/known.tsv`](test/known.tsv) has the full list.

Not planned: GPU execution. A Bend `!` call runs on the CPU.

## Use

Needs [Bun](https://bun.sh) and Blood 0.0.22, on macOS (arm64) or Linux (arm64 or x86-64, the latter tested only under emulation). Programs with effects in C, and libraries, also need clang.

On Linux a program can use up to 8 GiB for its data, or most of the memory and swap if the machine has less.

```sh
git clone --recurse-submodules https://github.com/caiodomingues/bend2blood
cd bend2blood && bun install
bun src/cli.ts program.bend -o out
cd out && blood build -o program && ./program
```

A program uses all cores by default. `./program +RTS --threads 4` sets the number of threads.

`--debug` adds checks for memory errors and leaks. It is slower and never reuses memory.

`--laws` compiles the laws of a file instead of its `main`, as a test that runs both sides of each law and compares them:

```sh
bun src/cli.ts file.bend -o out --laws
cd out && blood test --all-reaching --engine native
```

Bend proves a law about the source. The test looks for mistakes in the compiled code. Laws over `Nat` run on small numbers. Laws over other types run on 400 values made from the type of each variable, with up to 8 levels of constructors, and a failure prints the values. Laws that involve `F32`, functions, arrays, type parameters or conditions are skipped, and the command lists them. A law whose numbers pass 2^48-1 stops the test, since that is the largest `Nat` here.

## Effects in C

A def whose body is `import "./clock.c"` is an effect written in C. The compiler puts that file in the package, so `blood build` needs clang, and an error in the C code names your file and line.

The C code can use what Bend's [guide to effects](https://github.com/bendlang/bend/blob/main/guide/EFFECTS.md) lists, including `io_wait_on` to wait without stopping other computations and `io_work` to run on another thread. The rest of Bend's runtime, such as `e.mem`, `term_aux` or `FID`, does not exist here: a file that uses it does not compile.

If the C code needs a library, add `libs` to the `Link` in the generated `package.blood`.

## Calling Bend from Blood

`--lib` compiles the functions you name with `--export` to a Blood package, named after the file:

```sh
bun src/cli.ts bank.bend -o bank --lib --export transfer
```

Put the package in the workspace of your app:

```
Workspace { members: ["app", "bank"] }
```

and declare it in the app's `package.blood`:

```
Package {
    name: "app"
    entry: "app.main"
    deps: [Dep { name: "bank", allow_ffi: true }]
    ffi: Ffi {}
}
```

`def transfer(amount: Nat, payer: Nat, payee: Nat) -> Nat & Nat` is then a function with Blood types:

```rust
pub fn main() -> u8 {
    provide { bank.rt.Sys, std.sys.SystemStdio, std.os.Libc } {
        let (payer, payee) = bank.transfer(1, 5, 7) catch {
            bank.Stopped { why } => {
                std.sys.Stdio.eprintln(why)
                return 1
            }
        }
        std.sys.Stdio.eprintln("${payer} ${payee}")
    }
    0
}
```

- `Nat` becomes `u64`, `U32` becomes `u32`, `Bool` becomes `bool`, and a pair becomes a tuple. Functions with other types cannot be exported yet.
- What would end a Bend program, such as a `Nat` past 2^48-1 or no memory left, fails with `Stopped` instead. Recursion without an end still crashes the app, once it has used its stack, which is at most 4 GiB.
- Each call sets up its own memory, which takes about 60 microseconds. Export a function that does a lot of work, not one to call in a tight loop.
- A call runs on the thread that made it, also where the Bend code forks. Several threads can call at once.
- Needs arm64 or x86-64, and clang to build.

## Speed

On a CPU, between twice as fast as the C that Bend itself produces and twice as slow. That C can also use the GPU, which is much faster on some programs. All 17 of Bend's runtime benchmarks give the right answer. Seconds with 8 threads on an 8-core Mac, CPU only (`--gpu off` for Bend), median of three runs:

| Benchmark | bend2blood | Bend's C |
|---|---|---|
| tree-matmul | 0.37 | 0.88 |
| symreg | 0.46 | 0.86 |
| hashmap | 0.43 | 0.58 |
| gameoflife | 2.10 | 2.06 |
| mandelbrot | 1.09 | 1.04 |
| nbody | 1.26 | 1.18 |
| queens | 1.40 | 1.32 |
| editdist | 0.99 | 0.93 |
| raytrace | 1.42 | 1.30 |
| merkle | 1.37 | 1.21 |
| bfs | 0.94 | 0.76 |
| kmeans | 0.76 | 0.59 |
| tree-radix | 1.32 | 1.01 |
| lexer | 0.86 | 0.58 |
| histogram | 0.83 | 0.47 |
| tree-bitonic | 3.34 | 1.80 |
| terrain | 1.05 | 0.54 |

## Develop

```sh
bun run typecheck && bun run lint
bun run rt        # tests of the Blood runtime
bun run conform   # Bend's test programs, about four minutes on 8 cores; also try --release
```

[docs/architecture](docs/architecture/README.md) explains how it works.

## License

MIT. `vendor/bend2` is a submodule of Bend, under Apache-2.0.
