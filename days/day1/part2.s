.equ SYS_EXIT,  1
.equ SYS_READ,  3
.equ SYS_WRITE, 4
.equ SYS_OPEN,  5
.equ BUFFER_SIZE, 0x1000000
.equ NUM_BUFFER_SIZE, 0x20
.equ COUNTS_SIZE, 0x1000
.equ DIGITS,    10

.macro adr_of reg mem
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
    mov     x0, #0                      ; exit(0)
    mov     x16, #SYS_EXIT
    svc     #0x80
.endm

.text
.global _main
.align 2

; At the start x0 is the number of words
; x1 points at a table of their addresses, 8 bytes each.
_main:
    cmp     x0, #2                      ; fewer than 2 words: no file name
    b.lt    fail
    ldr     x0, [x1, #8]                ; the second word: the file name
    mov     x1, #0                      ; open it for reading only
    mov     x16, #SYS_OPEN
    svc     #0x80
    b.cs    fail                        ; carry set: the kernel refused

    mov     x19, x0                     ; FD = what open returned
    mov     x20, #0                     ; SUM = 0
    mov     x21, #0                     ; NUM = 0
    mov     x16, #SYS_READ
    mov     x0, x19
    adr_of  x1, buffer
    mov     x2, #BUFFER_SIZE
    svc     #0x80

    mov     x20, #0                     ; MAX_NUM_1   = 0
    mov     x21, #0xFFFFFFFF            ; MAX_COUNT_1 = 0xFFFFFFFF
    mov     x22, #0                     ; MAX_NUM_2   = 0
    mov     x23, #0xFFFFFFFF            ; MAX_COUNT_2 = 0xFFFFFFFF
    mov     x24, #0                     ; MAX_NUM_3   = 0
    mov     x25, #0xFFFFFFFF            ; MAX_COUNT_3 = 0xFFFFFFFF

    adr_of  x1, buffer                  ; x1 = *buffer
buffer_loop:
    ldr     x9, [x1]                    ; x9 = buffer[n]
    cbz     x9, buffer_loop_end         ; if buffer at end break
    mov     x2, #'\n'                   ; set break char for parse_num_ending_in
    bl      parse_num_ending_in         ; x0 = parsein(buffer.split('\n')[0])
    push    x1, x29                     ; store buffer location to stack

    adr_of  x1, counts                  ; x1 = *counts
count_loop:
    ldp     x9, x10, [x1], #16          ; x9 = id, x10 = count
    cmp     x9, x0
    b.eq    found_count                 ; if id == id found
    cbz     x9, found_count             ; if not found add to end
    b       count_loop
found_count:
    add     x10, x10, #1                ; increment count
    stp     x0, x10, [x1, #-16]         ; store new count
    pop     x1, x29                     ; restore pointer to buffer
    b       buffer_loop
buffer_loop_end:

    adr_of  x1, counts                  ; x1 = *counts
max_loop:
    ldp     x9, x10, [x1], #16          ; x9 = id, x10 = count
    cbz     x9, max_loop_end            ; if counts done break

    cmp     x10, x21
    b.gt    second_smallest             ; if count > smallest jump next check
    mov     x24, x22                    ; move 2nd smallest to 3rd smallest
    mov     x25, x23
    mov     x22, x20                    ; move 1st smallest to 2nd smallest
    mov     x23, x21
    mov     x20, x9                     ; record new smallest
    mov     x21, x10
    b       max_loop
second_smallest:
    cmp     x10, x23
    b.gt    third_smallest              ; if count > 2nd smallest jump next check
    mov     x24, x22                    ; move 2nd smallest to 3rd smallest
    mov     x25, x23
    mov     x22, x9                     ; record new 2nd smallest
    mov     x23, x10
    b       max_loop
third_smallest:
    cmp     x10, x25
    b.gt    max_loop                    ; if count > 2nd smallest jump next id
    mov     x24, x9                     ; record new 3rd smallest
    mov     x25, x10
    b       max_loop
max_loop_end:

    mul     x0, x20, x22                ; x0 = 1st smallest * 2nd smallest
    mul     x0, x0, x24                 ; x0 = x0 * 3rd smallest
    bl      print                       ; print answer
    exit

; x0 return Parsed number
; x1 Address of mem => Address after Ending byte
; x2 Ending byte
;
; Take adress at x1 and search a byte in x2 and parse until it as num and store it in x0
; x0 = parse_in(x1.split(x2)[0])
parse_num_ending_in:
    push    x30, x30                    ; store PC
    mov     x19, x1                     ; store mem address
    bl      find_byte                   ; locate ending byte
    sub     x2, x1, x19                 ; x2 = [ending byte] - [start of num]
    sub     x2, x2, #1                  ; x2--, x2 = length of num
    mov     x1, x19                     ; x1 restore the start of num
    bl      parse_num                   ; parse the num mith x1, x2 correct
    add     x1, x1, x2                  ; move x1 to next num
    add     x1, x1, #1
    pop     x30, x29                    ; restore PC
    ret

; x0 return Parsed number
; x1 Address of mem
; x2 Length of number
;
; Take the number at adress in x1 length of x2 and store it in x0
; x0 = parse_int([x1])
parse_num:
    mov     x0, #0                      ; NUM = 0
    mov     x11, #1                     ; TEN**n
    mov     x12, #10                    ; TEN
    add     x9, x1, x2                  ; x9 = adress + length
parse_num_loop:
    ldrb    w10, [x9, #-1]!             ; w10 = nth digit of num, decrement x9
    sub     w10, w10, #'0'              ; ASCII to bin conversion
    mul     x10, x10, x11               ; x10 = x10 + TEN**n
    add     x0, x0, x10                 ; NUM = NUM + x10
    mul     x11, x11, x12               ; TEN**n++
    cmp     x1, x9                      ; x1 - x9
    b.lo    parse_num_loop              ; jump if x1 <= x9
    ret


; x1 start of memory => Address of first byte matching x2
;
; advances x1 until it reads byte in x2 or null byte
find_byte:
    ldrb    w9, [x1], #1                ; load char
    cbz     x9, null_found              ; if end of string break
    cmp     x9, x2                      ; if found break
    b.ne    find_byte                   ; loop
null_found:
    ret


; write the message to standard error; exit(1)
fail:
    mov     x0, #2                      ; 2 is standard error
    adrp    x1, message@PAGE
    add     x1, x1, message@PAGEOFF
    mov     x2, #message_length
    mov     x16, #SYS_WRITE
    svc     #0x80
    mov     x0, #1                      ; exit(1)
    mov     x16, #SYS_EXIT
    svc     #0x80


; Print x0 as a decimal number. x0: <x0 as decimal number>
; Does not destroy any register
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
    udiv    x11, x0, x10                ; x11 quotient
    msub    x12, x11, x10, x0           ; x12 reminder
    mov     x0, x11

    add     x14, x11, x12
    cbz     x14, divloopblank
    add     x9, x12, #'0'               ; store reminder to buffer
    b       divloopcontinue
divloopblank:
    mov     w9, #' '
divloopcontinue:
    strb    w9, [x2], #-1               ; --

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
counts:
    .space  COUNTS_SIZE*16
