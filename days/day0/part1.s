// The worked example: add up the numbers in a file.
//
// The file named on the command line holds decimal numbers, one per line.
// The program prints their sum. For the file "12\n7\n100" it prints 119.
//
// The idea: the file is read in pieces of 64 KiB and looked at one byte at
// a time. A digit extends the number being read (NUM = NUM * 10 + digit).
// Any other byte ends the number: it is added to SUM and NUM starts again
// at 0. A byte that is not a digit while no number is being read adds 0,
// which is harmless, so there is no "am I inside a number" flag. Because
// NUM and SUM live in registers across the pieces, a number that is cut in
// two by the end of a piece still comes out right, and the file can be of
// any size.
//
// Limits: the numbers are not negative (a '-' is skipped like any other
// byte, so "-5" counts as 5), and the sum must fit in 64 bits (it wraps
// around silently above 18446744073709551615).
//
// Exit status: 0 on success, 1 when the file name is missing or the file
// cannot be opened or read (with a message on standard error).
//
// Registers (x19 to x28 are the ones a system call leaves alone):
//   x19  FD    the open file
//   x20  SUM   the sum so far
//   x21  NUM   the number being read, 0 between numbers
//   x22  POS   address of the next byte to look at in BUFFER
//   x23  END   address just past the last byte that was read
//   x24  TEN   the constant 10 (multiply and divide take no immediate)
//
// The whole program:
//   if no file name was given: fail
//   FD = open(file name)
//   SUM = 0; NUM = 0
//   loop:
//     n = read(FD, BUFFER, 64 KiB)
//     if n == 0: break
//     for each of the n bytes:
//       if it is a digit: NUM = NUM * 10 + digit
//       else:             SUM = SUM + NUM; NUM = 0
//   SUM = SUM + NUM                    (the file may not end in a newline)
//   write SUM as decimal digits and a newline
//   exit(0)

.equ SYS_EXIT,  1
.equ SYS_READ,  3
.equ SYS_WRITE, 4
.equ SYS_OPEN,  5
.equ BUFFER_SIZE, 0x10000               // 64 KiB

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
    mov     x24, #10                    // TEN

//   n = read(FD, BUFFER, 64 KiB)
//   if n == 0: the file has ended
//   POS = BUFFER; END = BUFFER + n
read_piece:
    mov     x0, x19                     // FD
    adrp    x1, buffer@PAGE             // the address of BUFFER, in two steps
    add     x1, x1, buffer@PAGEOFF
    mov     x2, #BUFFER_SIZE
    mov     x16, #SYS_READ
    svc     #0x80                       // x0 = n, the number of bytes read
    b.cs    fail
    cbz     x0, end_of_file             // n == 0: nothing left
    adrp    x22, buffer@PAGE            // POS = BUFFER (x1 may not survive the call)
    add     x22, x22, buffer@PAGEOFF
    add     x23, x22, x0                // END = BUFFER + n

//   for each byte from POS up to END:
//     if it is a digit: NUM = NUM * 10 + digit
//     else:             SUM = SUM + NUM; NUM = 0
next_byte:
    ldrb    w9, [x22], #1               // the byte at POS; POS = POS + 1
    sub     w9, w9, #'0'                // '0'..'9' become 0..9
    cmp     w9, #9                      // anything else is now above 9 (unsigned)
    b.hi    not_a_digit
    madd    x21, x21, x24, x9           // NUM = NUM * 10 + digit
    b       byte_done
not_a_digit:
    add     x20, x20, x21               // SUM = SUM + NUM
    mov     x21, #0                     // NUM = 0
byte_done:
    cmp     x22, x23                    // POS < END: more bytes in this piece
    b.lo    next_byte
    b       read_piece

//   SUM = SUM + NUM
//   write SUM as decimal digits and a newline
//
// The digits come out last digit first (SUM % 10, then SUM / 10, ...), so
// they are stored backwards from the end of 32 bytes taken from the stack.
// x1 is the address of the first character written so far.
end_of_file:
    add     x20, x20, x21               // the last number, if no newline followed it
    sub     sp, sp, #32                 // 32 bytes of stack (20 digits and a newline fit)
    add     x1, sp, #31                 // the last of them
    mov     w9, #'\n'
    strb    w9, [x1]                    // holds the newline
next_digit:
    udiv    x10, x20, x24               // x10 = SUM / 10
    msub    x11, x10, x24, x20          // x11 = SUM - x10 * 10 = SUM % 10
    add     w11, w11, #'0'              // 0..9 become '0'..'9'
    strb    w11, [x1, #-1]!             // one byte back, store the digit there
    mov     x20, x10                    // SUM = SUM / 10
    cbnz    x20, next_digit             // until nothing is left (0 still prints "0")

    mov     x0, #1                      // write(standard output,
    add     x2, sp, #32                 //       x1 = first character,
    sub     x2, x2, x1                  //       x2 = end - first character)
    mov     x16, #SYS_WRITE
    svc     #0x80

    mov     x0, #0                      // exit(0)
    mov     x16, #SYS_EXIT
    svc     #0x80

//   write the message to standard error; exit(1)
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

.data
message:
    .ascii  "usage: part1 <file>   (or the file cannot be read)\n"
.equ message_length, . - message

.bss
buffer:
    .space  BUFFER_SIZE                 // zeroed memory that takes no room in the file
