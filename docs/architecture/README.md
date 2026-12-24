# Architecture

Written against Bend 2.0.41 (commit `6dda209`) and Blood 0.0.22.

## Pipeline

| Step | File | What it does |
|---|---|---|
| Load | `src/core.ts` | Runs Bend's own parser and checker, from the pinned submodule. The only file that sees Bend's types. |
| Lower | `src/core.ts` | Turns checked terms into a small first-order IR (`src/ir.ts`). Drops types, proofs and erased arguments. |
| Optimize | `src/opt.ts` | Copies small defs into their callers, then drops matches on constructors built nearby and the constructors themselves. An array read then needs no pair. |
| Flatten | `src/flat.ts` | Passes records between defs as separate fields, in parameters and in answers, guided by the types that lowering kept. A loop that carries a pair then allocates nothing. |
| Join | `src/join.ts` | Moves work on words that both branches of a test do in front of the test. If the rest then differs only in a few words, the test picks those and one copy of the rest remains. |
| Split | `src/split.ts` | Cuts long chains of tests into several functions, because Blood limits how deep a body can go. A part of a loop does not call the loop. It answers what the next turn starts with, so a turn takes no stack. |
| Lend | `src/lend.ts` | Finds parameters that a def only reads and that some caller still needs. The caller keeps its reference, so walking a shared tree counts nothing. |
| Own | `src/own.ts` | Makes every path consume each value exactly once, with explicit `keep` and `sink`. |
| Reuse | `src/reuse.ts` | Builds new nodes in the memory of nodes that a match just took apart. Off in debug builds. |
| Print | `src/print.ts` | Writes a Blood package: one function per def, a table for closures, and a copy of `rt/`. `src/calls.ts` reads the call graph for it: which defs to copy into their callers, and which must check how deep they run. |

The IR has two phases, `"raw"` and `"owned"`. Only `own` makes the second and only the second can be printed, so code without ownership decisions cannot reach the output.

## Values

Every value is one `u64` that describes itself. Below 2^62 it is an immediate: a number, a character, or a constructor without fields. Otherwise it is the tag and the index of a heap node, so a match reads no memory to find the constructor.

Inside a function, a local whose Bend type is `U32` or `F32` is a Blood `u32` or `f32`. Parameters are too. Answers and fields are words.

This makes dependent types and polymorphism a non-issue, since nothing at run time depends on a type. The price is that the generated Blood is not a readable, typed API.

- **Constructor:** a node with a tag and its live fields. A constructor whose one live field fits in 32 bits is an immediate instead, with the tag above the field.
- **Closure:** a node whose tag is a code number and whose fields are the captures. `apply` finds the function by that number, because Blood cannot store closures.
- **Array:** a block of 2^d cells, written in place. Its word also holds d, so a read needs no header. When the type says that cells hold numbers, reads and writes skip the reference counts, and freeing the array does not look at its cells.
- **Effect:** a node with the live arguments and the continuation. The loop in `run` reads it, and `rt/loop.blood` holds the computations that wait for a timer or a channel.

## Memory

`rt/heap.blood` is one heap of relaxed atomics, shared by all tasks, without `unsafe`. Each node counts its references. A match on the last reference frees the node at once. In normal builds a freed block of up to 255 fields keeps its header, so using it again writes only the fields.

With `--debug`, freed memory is never reused, so any use after free stops the program, and a program that leaves nodes behind exits with status 70. The conformance tests run in this mode by default. `--release` tests normal builds, the only ones that reuse memory.

Each thread keeps its own free lists and its own stock of freed nodes. It gives nodes to the shared depot only when it has plenty, because memory that moves between cores is slow.

## Parallel lets

A parallel let with at least two calls becomes a fork. `rt/fork.blood` offers one side as a job, runs the other, then takes the job back or waits for the thread that took it. A waiting thread runs other jobs meanwhile.

A thread offers at most 8 calls at once. Those are its outermost forks, so the stolen work is large and the many small forks below cost little. Defs that lead to a fork also exist in a second copy without forks, which runs once a thread has no offers left.

Workers are Blood tasks, with 8 MiB stacks, because Blood does not let threads created through FFI share the heap. A parameter counts how many calls may still nest, and a call from a def with many locals counts as several. A call that gets too deep on a worker goes to the main thread, which has the large stack. Programs that recurse deeply on every side of a fork therefore gain little from more threads.

## Deep recursion

Bend programs recurse as deep as their data. They run on a thread with 4 GiB of reserved stack, and the system only commits the pages in use. The first design used an explicit stack instead, at about 1.45 times the cost of native recursion in a tree probe.

## Memory on Linux

macOS lets a program reserve far more memory than the machine has. By default Linux refuses any single reservation larger than its memory and swap, unless it is made with `MAP_NORESERVE`. The runtime maps the stack that way, as Bend does. A recursion without an end uses the whole stack before it stops, so on a machine with less than about 9 GiB the stack is half of what fits. The system would kill the program first otherwise.

Blood allocates the heap, and has no way to ask for the flag or to use memory that C reserved. So on Linux the program starts with the largest heap that the system accepts, up to the 8 GiB it has on macOS. The size is then not known when compiling, and LLVM keeps its bounds checks: about 5% more time, up to 9%, in six of the benchmarks.

## Libraries

With `--lib`, lowering starts from the exported defs. The printer writes a function with Blood types for each one, in a namespace apart from the code, so that a def named `join` does not clash with the runtime. The names of `rt` and of its C functions start with the package, so that a program can have two libraries.

The wrapper owns the heap and calls the code through `library/call.c`. That file switches to a stack of 4 GiB, and `rt.stop` jumps back to it with a message. The heap is a local of the wrapper, so it is freed either way.

The call stays on the thread of the caller. The first version ran it on a thread with a large stack, as programs do, and lost about 27 KB per call: Blood's allocator does not take back what a thread that Blood did not start leaves behind.

## Files, network and processes

One loop runs all IO computations on the main thread. An effect tries its system call at once. If the call would block, the computation parks as a `Wait` (`rt/wait.blood`), the loop runs others, and `select` says when to try again. `Process.run` is a `Child` with three pipes in the same loop.

Effects that a program writes in C go through `src/effects.ts`. It replaces `CID(name)` in their files, as Bend does, and joins them with `foreign/effects.c` into one C file. `foreign/effects.c` has the functions that Bend's guide lists, over the values of `rt`. `foreign/foreign.blood` takes the place of the empty `rt/foreign.blood` and calls them. C never touches the heap: it reads lists through a callback, and what it makes or consumes is a list of nodes that Blood goes through when the effect answers.

Reads and writes of files on disk run directly on the loop, so a very large one delays other computations. Bend uses helper threads there. Blood tasks are no replacement: a task stuck in a system call keeps one of the pool's few places, and programs with forks need them all.

The exception is opening a FIFO, which blocks until the other end opens. A thread does that one call. It shares no memory with the program and talks to it through two pipes.

## Native versions of Base functions

`U32.add` and others have native versions in `rt/`. The comment above each one names the Bend def and a hash of its body. If a Bend update changes the body, the compiler stops until someone reviews the native version and runs `bun run hashes`.

## Tests

`bun run conform` compiles Bend's own test programs, runs them and compares the output with the expected lines in each file. The programs in `test/programs` cover forks and what the optimizing steps do, and run with 1, 2 and 8 threads. `test/known.tsv` lists the programs that do not work yet and why. Those marked `rejected` are programs that Bend does not compile to a native program either, such as those with effects only in JavaScript. A new failure is an error, and so is a listed program that starts to pass.

The programs in `test/libs` are Blood apps that call a library. With `--laws`, lowering starts from the laws of the file. Each side of the equation becomes a def over the variables of the law, and goes through the same steps as any def. If all variables are `Nat`, the printed test runs both sides on every combination of small numbers. Otherwise it runs a def that makes values of each type from a seed and a size (`src/laws.ts`). `rt.same` compares the results.

## Limits

- Bend's proofs hold for the Bend program. This compiler and its runtime are not verified, so the guarantee does not extend to the binary.
- Tail calls between different defs are jumps only when LLVM makes them so. Defs with very different numbers of parameters that call each other for millions of steps can run out of stack.
- After `Array.fork`, a plain read or write that races with a write to the same cell is undefined when cells hold nodes. Bend has atomics for `U32` and `F32` cells only.
- A `Word` fits in one value, so a program that sets a bit past the 62nd stops with an error. `U32` and `F32` are not affected.
- A node can have at most 2^24-1 references. Bend does not count those to constants, so `Array.new` with a constant node works there at depth 24 and stops here.
- Out of scope: GPU execution (`!` runs on the CPU), windows, audio, the Windows system, user effects written in JavaScript, and those in C that use parts of Bend's runtime that its guide does not list.

## Alternatives considered

- **Typed Blood**, one enum per Bend type: a nicer API, but it rejects valid programs and loses Bend's cheap sharing. Sharing a node with itself 23 times took 850 MB, against 1.9 MB in Bend.
- **Wrapping the C that Bend already emits:** not Bend compiled to Blood.
- **One giant `match` as a state machine:** Blood compiled 500 states and failed at 700.

The first [spike](spike/) that tested the idea is kept for reference.
