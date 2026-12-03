# ARM64 assembly on macOS: a reference

For someone who has written assembly for their own CPU but not for ARM64. Every fragment here was assembled and run on this Mac (Apple M5, macOS 26, Apple clang 21) on 2026-12-01. A complete commented program is [`days/day0/part1.s`](../days/day0/part1.s).

## 1. The smallest program

```
.global _main               ; make the name visible to the linker
.align 2                    ; instructions start at a multiple of 4 (2^2)
_main:                      ; the program starts here
    mov     x0, #1          ; 1 = standard output
    adrp    x1, text@PAGE   ; x1 = the address of text (two steps, section 5)
    add     x1, x1, text@PAGEOFF
    mov     x2, #6          ; 6 bytes
    mov     x16, #4         ; system call 4: write
    svc     #0x80           ; ask the kernel
    mov     x0, #0          ; status 0
    mov     x16, #1         ; system call 1: exit
    svc     #0x80

.data
text:
    .ascii  "hello\n"
```

Build and run it as `days/day1/part1.s` with `make day=1 part=1` (it needs an `input.txt` beside it, which may be empty).

- A comment starts with `;`. A `//` also starts one, but GitHub's ARM colouring only knows `;`, so this repository uses `;`.
- A label is a name and a colon. A label that is not made `.global` is still usable everywhere in the file.
- Numbers: `#10`, `#0x1F`, `#'a'` (the character's code), `#-1`.

## 2. Registers

| Name | What it is |
|---|---|
| `x0` to `x30` | 31 general registers, 64 bits each. |
| `w0` to `w30` | The low 32 bits of the same registers. **Writing a `w` register clears the upper 32 bits** of the `x` register. |
| `sp` | The stack pointer. |
| `xzr`, `wzr` | Always reads 0; writing to it does nothing. |
| `pc` | The program counter. It cannot be named in an instruction. |
| flags N, Z, C, V | Negative, zero, carry, overflow. Set only by the instructions that say so (`cmp`, `tst`, and `adds`/`subs`/`ands`). A plain `add` or `sub` leaves them alone. |

Which registers to use for what:

| Registers | Use |
|---|---|
| `x0`–`x7` | Arguments of a subroutine and its result (`x0`). Also the arguments and result of a system call. |
| `x9`–`x15` | Scratch. Anything you call may change them. |
| `x16`, `x17` | Scratch too. `x16` carries the system call number. |
| `x18` | **Reserved by macOS. Never use it.** |
| `x19`–`x28` | Kept: a subroutine that uses one must put the old value back before it returns. A system call leaves them alone. The place for a program's long-lived variables. |
| `x29` | The frame pointer (by convention; a debugger uses it to list the callers). |
| `x30` | The link register: `bl` puts the return address here. |

These roles are a convention between pieces of code. Inside your own program you may break it, but keeping it means any routine can be copied to another day unchanged.

## 3. Subroutines and the stack

```
    mov     x0, #20
    bl      twice_plus_one      ; x30 = address of the next instruction; jump
    ...                         ; here x0 is 41

add_one:                        ; a leaf: it calls nothing
    add     x0, x0, #1
    ret                         ; jump to the address in x30

twice_plus_one:                 ; calls add_one, so it must save x30
    stp     x29, x30, [sp, #-16]!   ; sp = sp - 16; store x29 and x30 there
    lsl     x0, x0, #1
    bl      add_one             ; this overwrites x30
    ldp     x29, x30, [sp], #16     ; load them back; sp = sp + 16
    ret
```

- There is no `push` and `pop`, and `bl` does not touch the stack. The return address is only in `x30`; a subroutine that itself calls something stores `x30` first. This is the main difference from a CPU whose `call` pushes.
- The stack grows downwards, and **`sp` must always be a multiple of 16**. macOS stops the program with a bus error when memory is reached through an `sp` that is not. So take stack space in steps of 16: `sub sp, sp, #32` … `add sp, sp, #32`, and store registers in pairs (`stp`/`ldp`).
- To keep `x19` and `x20` across a subroutine: `stp x19, x20, [sp, #-16]!` at its start and `ldp x19, x20, [sp], #16` before `ret`.

## 4. The instructions most programs need

Almost every instruction has the form `op destination, source1, source2`, and only `ldr`/`str` and their relatives touch memory.

### Moving and constants

| Instruction | Effect |
|---|---|
| `mov x0, x1` | x0 = x1 |
| `mov x0, #1000` | A constant. Works for 16-bit values, such values shifted, and repeating bit patterns; the assembler says when a value does not fit. |
| `ldr x0, =0x123456789ABCDEF0` | Any 64-bit constant. The assembler stores the value near the code and loads it. |
| `movz x0, #0xDEF0` then `movk x0, #0x9ABC, lsl #16` … | The same built 16 bits at a time (`movk` keeps the other bits). |

### Arithmetic

| Instruction | Effect |
|---|---|
| `add x0, x1, x2` / `add x0, x1, #12` | x0 = x1 + x2. An immediate is 0 to 4095 (or that shifted left by 12). |
| `sub x0, x1, x2` | x0 = x1 − x2 |
| `neg x0, x1` | x0 = −x1 |
| `mul x0, x1, x2` | x0 = x1 × x2, the low 64 bits. No immediate form. |
| `madd x0, x1, x2, x3` | x0 = x1 × x2 + x3 |
| `msub x0, x1, x2, x3` | x0 = x3 − x1 × x2 |
| `umulh x0, x1, x2` | The high 64 bits of the unsigned product (`smulh` signed). |
| `udiv x0, x1, x2` / `sdiv` | x0 = x1 ÷ x2, unsigned or signed, rounded towards zero. No immediate form. **Dividing by 0 gives 0 and no error.** |

There is no remainder instruction. Remainder of x9 ÷ x10:

```
    udiv    x11, x9, x10        ; x11 = x9 / x10
    msub    x12, x11, x10, x9   ; x12 = x9 - x11 * x10
```

### Bits

| Instruction | Effect |
|---|---|
| `and`, `orr`, `eor` | AND, OR, exclusive OR: `and x0, x1, x2` or `and x0, x1, #0xFF` |
| `mvn x0, x1` | Every bit flipped |
| `lsl x0, x1, #3` / `lsl x0, x1, x2` | Shift left, by a constant or a register |
| `lsr`, `asr` | Shift right: zeros shifted in, or copies of the sign bit |

### Comparing and jumping

`cmp x0, x1` computes x0 − x1, keeps only the flags, and a conditional branch reads them:

| After `cmp a, b`, jump when | Unsigned | Signed |
|---|---|---|
| a = b | `b.eq` | `b.eq` |
| a ≠ b | `b.ne` | `b.ne` |
| a < b | `b.lo` | `b.lt` |
| a ≤ b | `b.ls` | `b.le` |
| a > b | `b.hi` | `b.gt` |
| a ≥ b | `b.hs` | `b.ge` |

| Instruction | Effect |
|---|---|
| `b label` | Jump always |
| `cbz x0, label` / `cbnz x0, label` | Jump when x0 is 0 / is not 0, without a `cmp` and without changing the flags |
| `tbz x0, #5, label` / `tbnz` | Jump when bit 5 of x0 is 0 / is 1 |
| `tst x0, #1` | Flags of x0 AND 1; then `b.eq` jumps when the bit is clear |
| `b.cs` / `b.cc` | Jump when carry is set / clear (used after a system call) |
| `br x0` | Jump to the address in x0 (`blr x0` calls it) |
| `csel x0, x1, x2, eq` | x0 = x1 when the condition holds, else x2. No jump. |
| `cset x0, lt` | x0 = 1 when the condition holds, else 0 |

A trick used in the worked example: to test whether a byte is a digit, subtract `'0'` and compare unsigned with 9. Anything below `'0'` wraps around to a huge number, so one `b.hi` rejects both sides.

### Memory

| Instruction | Effect |
|---|---|
| `ldr x0, [x1]` | x0 = the 8 bytes at address x1 |
| `ldr w0, [x1]` | 4 bytes; the upper half of x0 becomes 0 |
| `ldrb w0, [x1]` / `ldrh w0, [x1]` | 1 byte / 2 bytes, the rest of x0 becomes 0 |
| `ldrsb x0, [x1]` / `ldrsh` / `ldrsw` | 1 / 2 / 4 bytes as a signed number, sign-extended to 64 bits |
| `str x0, [x1]`, `str w0, [x1]`, `strb w0, [x1]`, `strh w0, [x1]` | Store 8, 4, 1, 2 bytes |
| `ldp x0, x1, [x2]` / `stp` | Two registers at once, at x2 and x2 + 8 |

The address in the brackets can take these forms:

| Form | Address used | Afterwards |
|---|---|---|
| `[x1]` | x1 | |
| `[x1, #16]` | x1 + 16 | |
| `[x1, x2]` | x1 + x2 | |
| `[x1, x2, lsl #3]` | x1 + x2 × 8: entry x2 of a table of 8-byte words | |
| `[x1, #16]!` | x1 + 16 | x1 = x1 + 16 (before the access) |
| `[x1], #16` | x1 | x1 = x1 + 16 (after the access) |

`ldrb w9, [x22], #1` therefore reads a byte and steps to the next one: the usual way to walk through text.

Numbers are stored low byte first. A text file is bytes: read it with `ldrb`.

## 5. Data

```
.data                           ; memory that starts with given contents
table:   .quad  100, 200        ; two 8-byte words
small:   .long  7               ; 4 bytes (.short 2 bytes, .byte 1 byte)
text:    .ascii "hi\n"          ; bytes, no terminating zero (.asciz adds one)
.equ text_length, . - text      ; a constant: this address minus text's

.bss                            ; memory that starts as zeros, costs no file space
counter: .space 8
buffer:  .space 0x10000         ; 64 KiB

.text                           ; back to code
.align 2
```

An instruction is 4 bytes, so it cannot hold a 64-bit address. A label's address is made in two instructions, and this pair is needed for every label in `.data` or `.bss`:

```
    adrp    x12, counter@PAGE           ; the 4 KiB page the label is in
    add     x12, x12, counter@PAGEOFF   ; plus its place in the page
    ldr     x13, [x12]                  ; counter's value
    add     x13, x13, #1
    str     x13, [x12]                  ; counter = counter + 1
```

`.equ NAME, value` gives a number a name, as `pointer` did in `.vcbasm`; use it as `#NAME`.

More memory than a fixed `.space`: system call `mmap` (next section).

## 6. System calls

The number goes in `x16`, the arguments in `x0`, `x1`, …, then `svc #0x80`. The `0x80` itself means nothing: macOS ignores the number after `svc` (`svc #0` works the same, tried 2026-12-01). It is a convention inherited from the Intel instruction `int 0x80`. The result comes back in `x0`. **When the call fails, the carry flag is set and `x0` holds an error number**, so `b.cs` after the `svc` catches it. A call may change `x0`, `x1`, `x16` and `x17`; it leaves `x19`–`x28` alone.

| Call | `x16` | Arguments | Result in `x0` |
|---|---|---|---|
| `exit` | 1 | x0 = status (0 to 255) | does not return |
| `read` | 3 | x0 = file, x1 = address, x2 = most bytes to read | bytes read; 0 at the end of the file |
| `write` | 4 | x0 = file, x1 = address, x2 = number of bytes | bytes written |
| `open` | 5 | x0 = address of the name (ending in a zero byte), x1 = 0 to read | the file's number |
| `close` | 6 | x0 = file | 0 |
| `mmap` | 197 | x0 = 0, x1 = bytes, x2 = 3, x3 = 0x1002, x4 = −1, x5 = 0 | address of that much new, zeroed memory |

- Files 0, 1 and 2 are always open: standard input, standard output, standard error.
- `read` may return fewer bytes than asked for. Read until it returns 0.
- The `mmap` row is the one form a puzzle needs (readable and writable memory that is no file's); other argument values do other things.

**The command line.** At `_main`, `x0` is the number of words on the command line (the program's name included) and `x1` points at a table of their addresses, 8 bytes each. Each word ends in a zero byte, which is what `open` wants. The file name given by `make` is `ldr x0, [x1, #8]`.

## 7. macOS specifics

- **The leading underscore.** The start label is `_main`, not `main`.
- **`.align 2`** before code that follows data.
- **`x18` is reserved.**
- **`sp` is a multiple of 16**, always.
- **`@PAGE` / `@PAGEOFF`** is the macOS spelling. Linux texts write `adrp x0, label` and `add x0, x0, :lo12:label`. Linux system calls also differ: other numbers, the number in `x8`, and `svc #0`.
- **A program cannot be fully static.** The kernel starts every program through the loader `/usr/lib/dyld`, and the linker refuses a program that does not list `libSystem.dylib` (`ld: dynamic executables or dylibs must link with libSystem.dylib`); a program linked with `-static` is killed at launch. So the binary names `libSystem`, and the rule here is that the code never calls into it. `make` checks that. Two consequences: **end with the `exit` system call, never with `ret` from `_main`** (that returns into `libSystem`), and the system call numbers are not an official interface: these few have been the same for decades, but a future macOS may change them.
- **The linker needs the macOS 26.5 SDK** on this machine; the Makefile sets it. By hand: `export SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`.

## 8. Debugging with lldb

```
make build day=1 part=1
cd days/day1
lldb ../../build/day1-part1 -- input.txt
```

| Engine habit | lldb |
|---|---|
| The Breakpoint; `--break-addr` | `b part1.s:91` stops before the instruction on line 91. `b main` stops at the start (lldb drops the leading underscore of `_main`). |
| Run | `run`. After a stop, `c` continues. |
| One tick at a time | `si` runs one instruction. `ni` does too, but runs a whole `bl` call as one step. `finish` runs to the end of the current subroutine. |
| `--watch` a word | `register read x20 x21` in hex; `register read -f d x20` in decimal; `register read` for all. |
| `--dump-vmem` | `x/8gx $x1`: 8 words of 8 bytes in hex at the address in x1. `x/16cb $x22`: 16 bytes as characters. `x/s $x0`: a text up to its zero byte. |
| `--verbose` (every change to a word) | `watchpoint set expression -l c -w write -s 8 -- $x12` stops whenever the 8 bytes at the address in x12 are written. Memory only: a register cannot be watched, step instead. |
| A word at a label | A label's name is not accepted as an address. Name it once: `expr -l c -- char *$b = (char*)&buffer`, then `x/16cb $b`. Or `image lookup -s buffer` prints its address. |
| | `expr -l c -- $x23 - $x22` calculates with registers (the `-l c` is needed in an assembly program). |
| | `breakpoint list`, `breakpoint delete 1`, `kill`, `q`. |

Use `b file:line` for a place inside the program. `b some_label` also works but stops one instruction after the label.

When a program dies with `bus error` or `segmentation fault`, run it in lldb: it stops at the failing instruction, and `register read` shows the address that was used.

## 9. Coming from the VCB CPU

| The VCB CPU | ARM64 |
|---|---|
| Two registers, A and B | 31, so variables can live in registers for a whole program |
| 16-bit memory words, 32-bit registers | 8-bit bytes, 64-bit registers, loads of 1, 2, 4 or 8 bytes |
| `lia`/`lib` take 12 bits and clear the upper half | `mov` takes most small constants; `ldr x0, =…` any |
| No multiply, divide or right shift | `mul`, `udiv`, `lsr`, each one instruction |
| Flags after every `sum`/`sub`; `jmp eq` compares A and B directly | Flags only after `cmp`/`tst`; `cbz` for a test against 0 |
| `call` pushes the return address | `bl` puts it in `x30`; you store it when you call further |
| Stack grows upwards from `0xE000`, `psh`/`pop` | Grows downwards, `stp`/`ldp` in steps of 16 bytes |
| Input as words in the program, answer read from memory at the Breakpoint | Input read from a file, answer written as text: the parsing and printing are now part of the program |
| About 240 ticks per instruction | A few thousand million instructions per second |
