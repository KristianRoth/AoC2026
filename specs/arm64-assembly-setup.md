# Advent of Code 2026 in ARM64 assembly on macOS: the setup

Status: agreed with the owner and built on 2026-12-01. Not reviewed (the owner skipped `/spec-review`).

## Problem & goal

Advent of Code 2025 was solved on the owner's own CPU in Virtual Circuit Board. For 2026 the owner writes the solutions in the assembly language of their Mac (Apple M5, ARM64), and has not written ARM64 assembly before.

The goal of this spec is that everything except the puzzle solutions exists before the owner starts day 1: a build command, a reference to learn from, and one worked example. Success: the owner can write `days/day1/part1.s`, run `make day=1 part=1` and see an answer and a run time, without asking how to build.

## Users & roles

- **The owner** writes every solution, including the routines for reading the file, parsing numbers and printing.
- **Claude** builds the setup in this spec. During the puzzles Claude explains instructions, finds bugs in code the owner wrote, and reviews a finished part. Claude does not suggest an algorithm, write solution code, or compute a reference answer, unless the owner explicitly asks for that on that day.

## Scope

### In scope (v1)

1. A `Makefile` in the repository root.
2. A reference document, `docs/arm64-macos.md`.
3. One worked example program, `days/day0/part1.s`, with its own `days/day0/input.txt`.
4. A paragraph in `README.md` with the rules of the challenge, and `.gitignore` entries.

### Out of scope

- A test that compares example answers with expected answers.
- A shared library of routines (`lib/`). Routines are copied into each program.
- A `RULES.md`.
- Linux or x86_64 targets. Both were considered: a Linux container gives truly static programs, but x86_64 is emulated on this Mac and its debugger is unreliable; the owner chose macOS.
- Any change to the engine or to `AoC2025`.

## The rules of the challenge

These go into the README paragraph.

1. **Platform.** macOS on ARM64, assembled with the system's `clang`.
2. **Input.** The program opens the raw puzzle text, named on its command line, and parses it in assembly. No host step touches the input.
3. **System calls only.** The program's code calls no library function. Input, output and memory come from the kernel (`svc #0x80`).
4. **Output.** The answer is written to standard output as a decimal number and a newline.
5. **Self-contained files.** Each `days/dayN/partM.s` is a complete program. A routine used on several days is copied.
6. **No reference solver.** The assembly program is the only solver. A wrong answer is debugged in the assembly.

Why rule 3 says "calls no library function" and not "links nothing": macOS cannot run a fully static program. The kernel starts every program through the loader `/usr/lib/dyld`, and the linker refuses a program that does not list `libSystem.dylib`. Tried on 2026-12-01: without `libSystem` the linker says `dynamic executables or dylibs must link with libSystem.dylib`; a program linked with `-static` is killed at launch (exit 137). So the binary names `libSystem` in its header, and its code never jumps into it. Two consequences:

- A program ends with the `exit` system call, never by returning from `_main` (the return goes into `libSystem`).
- System call numbers are not an official interface on macOS. `read`, `write`, `open` and `exit` have kept theirs for decades; a future macOS could change them.

## Behavior

### The Makefile

1. `make day=N part=M` builds `days/dayN/partM.s` into `build/dayN-partM`, with debug information (`-g`), then runs it in `days/dayN/` with `input.txt` as its one argument. The object file `build/dayN-partM.o` is kept: `lldb` reads the source lines from it (building in one step left line breakpoints unresolved).
2. `make example day=N part=M` does the same with `example.txt` as the argument.
3. `make build day=N part=M` builds without running (for `lldb build/dayN-partM`).
4. Every build sets `SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`. The default macOS 27 SDK fails at link time on this machine (tried on 2026-12-01).
5. After linking, the build lists the binary's undefined symbols (`nm -u`). If there are any, the build fails and prints them: the program refers to a library function.
6. Each run prints the program's output and then its run time (`/usr/bin/time -p`).
7. `make clean` removes `build/`.

### The reference document

`docs/arm64-macos.md`, for a reader who knows how a CPU works and has written assembly for their own CPU, but not ARM64. Sections:

1. The smallest complete program, line by line.
2. Registers: `x0`–`x30`, the `w` halves, `sp`, the zero register, the flags.
3. The calling convention: arguments, results, which registers a subroutine must preserve, `bl` and `ret`, saving `x30`, the 16-byte stack rule.
4. The instructions most puzzles need, each with one example: moves and constants, arithmetic, `udiv` with `msub` for a remainder, logic and shifts, compare and the conditional branches, `cbz`/`cbnz`, load and store with their addressing modes, bytes against words.
5. Data: `.data`, `.bss`, `.ascii`, `.quad`, `.space`, and reaching it with `adrp` + `add` (`@PAGE`, `@PAGEOFF`).
6. System calls on macOS: the convention (number in `x16`, `svc #0x80`, the carry flag on error) and a table for `exit`, `read`, `write`, `open`, `close`, `mmap`.
7. macOS quirks: the leading underscore, `.align 2`, `x18` is reserved, no fully static programs (the paragraph above).
8. Debugging with `lldb`: breakpoints, stepping one instruction, reading registers and memory. A table from what the owner used with the engine (`--watch`, the Breakpoint, `--verbose`) to the `lldb` command.
9. Comparison with the owner's CPU, in a few lines.

Every code fragment in the document is assembled and run before it is written down.

### The worked example

`days/day0/part1.s`: opens the file named on its command line, reads it, adds up the decimal numbers in it (one per line), prints the sum. Commented in the style of `AoC2025/RULES.md` ("How a solution is written"): the explanation and pseudo code at the top, pseudo code before each section, a comment on the code rows in terms of the variables. `days/day0/input.txt` is a made-up list of numbers and is committed.

`make day=0 part=1` runs it, which is also the check that the Makefile works.

## Edge cases

- `days/dayN/partM.s` does not exist: the Makefile says which file is missing and stops.
- `input.txt` does not exist: the Makefile says so before running the program.
- `day` or `part` not given: the Makefile prints its usage line.
- The worked example on a file it cannot open: it writes a message to standard error and exits with status 1.
- The worked example's limits (file size, sum above 64 bits) are stated in its header.

## Data

- Committed: `Makefile`, `docs/arm64-macos.md`, `days/dayN/partM.s`, `days/day0/input.txt`, `README.md`.
- Git-ignored: `build/`, every `input.txt` and `example.txt` except day 0's. Advent of Code asks that puzzle inputs and puzzle text are not published.

## Acceptance criteria

- [x] `make day=0 part=1` on a clean checkout prints the sum of `days/day0/input.txt` and a run time.
- [x] A program that calls `_printf` fails to build, and the message names `_printf`.
- [x] `make day=9 part=1` with no such file prints the missing path and exits non-zero.
- [x] `make` with no arguments prints the usage line.
- [x] `lldb build/day0-part1` can break on a source line (`b part1.s:91`) and show the source.
- [x] Every code fragment in `docs/arm64-macos.md` assembles and runs as the document says.
- [x] `git status` after a build and a run shows no untracked `build/`, `input.txt` or `example.txt` (day 0's input excepted).

## Rollout

One local commit in `AoC2026` (`git -C AoC2026 …`) when all criteria pass. Never pushed by Claude.

## Open questions

None. One thing the owner may still change: the worked example contains a file read, a number parser and a number printer, which are the first routines the owner would otherwise write. A smaller example (print a fixed string) is the alternative.

## Decision log

- Input → the program reads `input.txt` itself.
- Purity → system calls only.
- Author → the owner writes; Claude helps.
- Output → printed as decimal.
- ARM64 experience → none; a full reference is written.
- Starting point → build script and one worked example.
- Build → `make day=1 part=1`.
- Checks → the no-library check and the run time; no example-answer test.
- Help limits → assembly help, no puzzle help.
- Reference computation by Claude → never.
- Shared routines → copied into each program.
- `RULES.md` → none; a README paragraph.
- Platform → macOS ARM64, after comparing it with ARM64 and x86_64 Linux containers.
- Spec review → skipped by the owner.
- Example runs → the file name is the program's first argument.
- The deleted `README.md` → restored and rewritten for this year.
- Next → built on the same day.
