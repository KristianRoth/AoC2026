.equ SYS_EXIT,  1
.equ SYS_READ,  3
.equ SYS_WRITE, 4
.equ SYS_OPEN,  5
.equ BUFFER_SIZE, 0x10000               // 64 KiB
.equ NUM_BUFFER_SIZE, 0x20
.equ DIGITS,    10

.macro address_of reg mem
    adrp    \reg, \mem@PAGE
    add     \reg, \reg, \mem@PAGEOFF
.endm

.macro print_mem mem_start mem_length
    mov     x0, #1
    adrp    x1, \mem_start@PAGE
    add     x1, x1, \mem_start@PAGEOFF
    mov     x2, \mem_length
    mov     x16, #SYS_WRITE
    svc     #0x80
.endm

.macro push a, b
    stp     \a, \b, [sp, #-16]!
.endm

.macro pop a, b
    ldp     \a, \b, [sp], #16
.endm

.macro exit
    mov     x0, #0                      // exit(0)
    mov     x16, #SYS_EXIT
    svc     #0x80
.endm

.text
.global _main
.align 2

// At the start x0 is the number of words on the command line (the program's
// name counts) and x1 points at a table of their addresses, 8 bytes each.
//
//   if no file name was given: fail
//   FD = open(file name); SUM = 0; NUM = 0
_main:
    cmp     x0, #2                      // fewer than 2 words: no file name
    b.lt    fail
    ldr     x0, [x1, #8]                // the second word: the file name
    mov     x1, #0                      // open it for reading only
    mov     x16, #SYS_OPEN
    svc     #0x80
    b.cs    fail                        // carry set: the kernel refused

    mov     x19, x0                     // FD = what open returned
    mov     x20, #0                     // SUM = 0
    mov     x21, #0                     // NUM = 0
    mov     x16, #SYS_READ
    mov     x0, x19
    adrp    x1, buffer@PAGE
    add     x1, x1, buffer@PAGEOFF
    mov     x2, #BUFFER_SIZE
    svc     #0x80

    address_of x1, buffer
    mov     x2, #'\n'
    bl      parse_num_ending_in
    bl      print
    mov     x2, #'\n'
    bl      parse_num_ending_in
    bl      print
    mov     x2, #'\n'
    bl      parse_num_ending_in
    bl      print
    exit


// x0 return Parsed number
// x1 Address of mem => Address after Ending byte
// x2 Ending byte
//
// Take adress at x1 and search a byte in x2 and parse until it as num and store it in x0
// x0 = parse_in(x1.split(x2)[0])
parse_num_ending_in:
    push    x30, x30
    mov     x19, x1
    bl      find_byte
    sub     x2, x1, x19                 // x2 = [First \n] - [start of num]
    sub     x2, x2, #1                  // x2--
    mov     x1, x19                     // x1 = Start of num
    bl      parse_num
    add     x1, x1, x2
    add     x1, x1, #1
    pop     x30, x29
    ret

// x0 return Parsed number
// x1 Address of mem
// x2 Length of number
//
// Take the number at adress in x1 length of x2 and store it in x0
// x0 = parse_int([x1])
parse_num:
    mov     x0, #0                      // NUM = 0
    mov     x11, #1                     // TEN**n
    mov     x12, #10                    // TEN
    add     x9, x1, x2                  // x9 = adress + length
parse_num_loop:
    ldrb    w10, [x9, #-1]!             // w10 = nth digit of num, decrement x9
    sub     w10, w10, #'0'              // ASCII to bin conversion
    mul     x10, x10, x11               // x10 = x10 + TEN**n
    add     x0, x0, x10                 // NUM = NUM + x10
    mul     x11, x11, x12               // TEN**n++
    cmp     x1, x9                      // x1 - x9
    b.lo    parse_num_loop              // jump if x1 <= x9
    ret


// x1 start of memory => Address of first byte matching x2
//
// advances x1 until it reads byte in x2
find_byte:
    ldrb    w9, [x1], #1
    cmp     x9, x2
    b.ne    find_byte
    ret

// write the message to standard error; exit(1)
fail:
    mov     x0, #2                      // 2 is standard error
    adrp    x1, message@PAGE
    add     x1, x1, message@PAGEOFF
    mov     x2, #message_length
    mov     x16, #SYS_WRITE
    svc     #0x80
    mov     x0, #1                      // exit(1)
    mov     x16, #SYS_EXIT
    svc     #0x80


// Print x0 as a decimal number. x0: <x0 as decimal number>
// Does not destroy any register
print:
    push    x0, x1
    push    x2, x9
    push    x10, x11
    push    x12, x13
    push    x14, x16
    adrp    x1, num_buffer@PAGE
    add     x1, x1, num_buffer@PAGEOFF
    mov     x2, x1
    mov     x16, #SYS_WRITE
    mov     w9, #'x'
    strb    w9, [x2], #1
    mov     w9, #'0'
    strb    w9, [x2], #1
    mov     w9, #':'
    strb    w9, [x2], #1
    mov     w9, #' '
    strb    w9, [x2], #1


    mov     x10, #10
    sub     x13, x2, #1
    add     x2, x2, DIGITS - 1


divloop:
    udiv    x11, x0, x10                // x11 quotient
    msub    x12, x11, x10, x0           // x12 reminder
    mov     x0, x11

    add     x14, x11, x12
    cbz     x14, divloopblank
    add     x9, x12, #'0'               // store reminder to buffer
    b       divloopcontinue
divloopblank:
    mov     w9, #' '
divloopcontinue:
    strb    w9, [x2], #-1               // --

    cmp     x13, x2
    b.ne    divloop
    add     x2, x2, DIGITS + 1


    mov     w9, #'\n'
    strb    w9, [x2], #1
    mov     x0, #1
    sub     x2, x2, x1
    svc     #0x80
    pop     x14, x16
    pop     x12, x13
    pop     x10, x11
    pop     x2, x9
    pop     x0, x1
    ret

.data
message:
    .ascii  "My own Error\n"
message_length = . - message


.bss
buffer:
    .space  BUFFER_SIZE
num_buffer:
    .space  NUM_BUFFER_SIZE
