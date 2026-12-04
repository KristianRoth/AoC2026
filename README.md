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
