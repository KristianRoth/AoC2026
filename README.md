# Advent of Code 2026 in ARM64 assembly

Advent of Code 2025 was solved on a 32-bit CPU built in the game Virtual Circuit Board (the AoC2025 repository). This year's programs are written by hand in the assembly language of the Mac they run on (Apple silicon, ARM64), one folder per day:

```
days/day1/part1.s
days/day1/part2.s
```

## The rules

1. **Platform.** macOS on ARM64, assembled with the system's `clang`.
2. **Input.** The program opens the raw puzzle text, named on its command line, and parses it in assembly. Nothing else touches the input.
3. **System calls only.** The program's code calls no library function; input, output and memory come from the kernel. (macOS cannot run a fully static program, so the binary still names `libSystem`; the build fails if the code refers to anything in it.)
4. **Output.** The answer is printed as a decimal number and a newline.
5. **Self-contained files.** Each `partM.s` is a complete program. A routine used on several days is copied.
6. **No reference solver.** The assembly program is the only solver; a wrong answer is debugged in the assembly.

## Solved

| Day | Part | Program | Run time | As a command |
|---|---|---|---|---|
| 1 | 1 | [`days/day1/part1.s`](days/day1/part1.s) | 0.019 ms (18,976 ns) | 1.3 ms |
| 1 | 2 | [`days/day1/part2.s`](days/day1/part2.s) | 0.018 ms (18,458 ns) | 1.3 ms |

- **Run time** is from the program's first instruction until the answer is printed: opening and reading the input, the computation, and the output. It is the fastest of 5,000 runs (the medians were 22,434 ns and 21,643 ns).
- **As a command** is the time to start the program, run it and see it exit, the fastest of 3,000 runs. Nearly all of it is macOS starting a process: a program that only exits takes 1.3 ms.
- Measured on 2026-12-04 on an Apple M5 with macOS 26.6, on the owner's puzzle input (1,976 lines).
- These are the second versions, which use the number itself as the index of its counter. The first versions (commit `11ba6cc`) searched a list of counters for every line and took 153,920 ns and 153,005 ns in the same measuring session: the new ones are 8 times faster.

The run time is read from the processor's own timer, which a program can read without a system call and which counts nanoseconds on this machine. A temporary copy of the program gets one line at its start and three before its exit:

```
    mrs     x27, cntvct_el0         ; at _main: the timer now

    mrs     x0, cntvct_el0          ; before the exit
    sub     x0, x0, x27             ; nanoseconds since the start
    bl      print
```

## Running

```
make day=1 part=1            # build days/day1/part1.s, run it on days/day1/input.txt, print the run time
make example day=1 part=1    # the same on days/day1/example.txt
make build day=1 part=1      # build only, for lldb
make clean
```

The programs read `days/dayN/input.txt` and `example.txt`. Git ignores both names (Advent of Code asks that inputs are not published); day 1's input is in the repository by the owner's choice, added with `git add -f`.

## Where to look

- [`docs/arm64-macos.md`](docs/arm64-macos.md): a reference for ARM64 assembly on macOS (registers, instructions, system calls, lldb).
- [`days/day0/part1.s`](days/day0/part1.s): a worked example that adds up the numbers in a file (`make day=0 part=1`).
- [`tools/vscode-arm64/`](tools/vscode-arm64/README.md): a VS Code extension for these files (colours, go to definition, a hover with each instruction's manual page).
- [`specs/arm64-assembly-setup.md`](specs/arm64-assembly-setup.md): how this setup was decided.
