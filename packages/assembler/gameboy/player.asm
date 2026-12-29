; The mini PC on a Game Boy: runs the 16 commands of src/machine.js, one after the other.
; scripts/gameboy.mjs assembles this with RGBDS; src/gameboy.js puts a program into it.
;
; The 4096 cells are exactly the 8 KB of working memory: cell n is at $C000 + 2n, low byte first.
; Everything else, also the stack of this player, is in the 127 bytes from $FF80 on.
; While a program runs, BC is the accumulator and DE the address of the next command.

DEF rP1   EQU $FF00             ; keys
DEF rDIV  EQU $FF04             ; counts all the time
DEF rIF   EQU $FF0F
DEF rLCDC EQU $FF40             ; display on or off, and where the tiles are
DEF rSTAT EQU $FF41
DEF rSCY  EQU $FF42
DEF rSCX  EQU $FF43
DEF rLY   EQU $FF44
DEF rLYC  EQU $FF45
DEF rBGP  EQU $FF47
DEF rIE   EQU $FFFF

DEF CELLS   EQU $C000
DEF SCREEN  EQU CELLS + 2 * 2048
DEF DEVICES EQU CELLS + 2 * 3072 ; KEY, RANDOM, TIME, INPUT, PRINT, CHAR
DEF LOWEST_RETURN EQU CELLS + 2 * 3078
DEF PROGRAM  EQU $4000          ; how many cells, then the cells
DEF MESSAGES EQU $5800          ; three times 20 characters
DEF MAP      EQU $9800
DEF SPACE_TILE EQU 128          ; the letters are the tiles 128 to 223

; The picture has 16 x 16 tiles, all different. The upper half uses the tiles 0 to 127 at $8000 and the lower half
; those at $9000; the tiles from 128 on, for the text, are the same in both.
DEF UPPER EQU %10010001
DEF LOWER EQU %10000001

SECTION "Variables", HRAM[$FF80]
hJump:    ds 3                  ; jp to the command, its high byte is changed
hReturns: ds 2                  ; the last return address of the program, or $E000
hTime:    ds 3                  ; milliseconds; the first byte are 256ths
hRandom:  ds 2
hHeld:    ds 1                  ; one bit for each key
hCurrent: ds 1                  ; the last key that is still held
hTapped:  ds 1                  ; pressed since the program has looked
hColumn:  ds 1                  ; where the next character goes; 20: into a new line
hRow:     ds 1

SECTION "VBlank", ROM0[$40]
    jp VBlank
SECTION "Stat", ROM0[$48]
    jp Middle

SECTION "Header", ROM0[$100]
    di
    jp Start
    ds $150 - @, 0

SECTION "Player", ROM0[$150]
Start:
    di
    ld sp, $FFFE
    ldh a, [rLCDC]
    add a
    jr nc, .isOff
.wait:                          ; the display may only be turned off after its last line
    ldh a, [rLY]
    cp 144
    jr nz, .wait
.isOff:
    xor a
    ldh [rLCDC], a
    ldh [rSCX], a
    ldh [rSCY], a
    ldh [rIF], a
    ld hl, hReturns
    ld c, hRow + 1 - hReturns
.clearVariables:
    ld [hl+], a
    dec c
    jr nz, .clearVariables
    ldh [hJump + 1], a
    ld a, $C3                   ; jp
    ldh [hJump], a
    ld a, $E0
    ldh [hReturns + 1], a
    ldh a, [rDIV]
    ldh [hRandom], a

    ld hl, $8000                ; the picture is black, all else empty
    ld bc, $0800
    ld a, $FF
    call Fill
    ld bc, $0800
    xor a
    call Fill
    ld bc, $0800
    ld a, $FF
    call Fill

    ld de, Font                 ; one bit a dot becomes two
    ld hl, $8800
    ld bc, Font.end - Font
.letters:
    ld a, [de]
    inc de
    ld [hl+], a
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .letters

    ld hl, MAP
    ld bc, $0400
    ld a, SPACE_TILE
    call Fill
    ld hl, MAP + 2
    xor a                       ; tiles 0 to 127, twice
    ld b, 16
.row:
    ld c, 16
.tile:
    ld [hl+], a
    inc a
    and $7F
    dec c
    jr nz, .tile
    ld de, 16
    add hl, de
    dec b
    jr nz, .row

    ld hl, CELLS
    ld bc, $2000
    xor a
    call Fill
    ld hl, PROGRAM
    ld a, [hl+]
    ld c, a
    ld a, [hl+]
    ld b, a
    ld de, CELLS
.copy:
    ld a, b
    or c
    jr z, .copied
    ld a, [hl+]
    ld [de], a
    inc de
    ld a, [hl+]
    ld [de], a
    inc de
    dec bc
    jr .copy
.copied:

    ld a, %11100100             ; from white to black
    ldh [rBGP], a
    ld a, 63
    ldh [rLYC], a
    ld a, %01000000             ; an interrupt at that line
    ldh [rSTAT], a
    ld a, %00000011
    ldh [rIE], a
    ld a, UPPER
    ldh [rLCDC], a
    xor a
    ldh [rIF], a
    ld bc, 0
    ld de, CELLS
    ei
.firstPicture:                  ; the first one after the display is turned on has other timings, and is not shown
    halt
    nop
    ldh a, [hTime]
    or a
    jr z, .firstPicture
    ; goes on in Next

; Fetches and decodes a command, and goes to where it is executed. HL is then its last 12 bits.
Next:
    ld a, d
    cp $E0
    jr nc, NoCell
    ld a, [de]
    inc de
    ld l, a
    ld a, [de]
    inc de
    ld h, a
    swap a
    and $0F
    add HIGH(Commands)
    ldh [hJump + 2], a
    ld a, h
    and $0F
    ld h, a
    jp hJump

NoCell:
    ld hl, MESSAGES
    jr Fault
TooDeep:
    ld hl, MESSAGES + 20
    jr Fault
NoCall:
    ld hl, MESSAGES + 40
Fault:
    ldh a, [hColumn]
    or a
    ld a, 20
    jr z, .write
    ldh [hColumn], a            ; a line of its own
.write:
    ld b, a
.next:
    ld a, [hl+]
    call WriteCharacter
    dec b
    jr nz, .next
; The end: START begins again.
Over:
    halt
    nop
    ldh a, [hTapped]
    and %10000000
    jr z, Over
.wait:
    halt
    nop
    ldh a, [hHeld]
    or a
    jr nz, .wait
    jp Start

; Fills BC bytes from HL on with A.
Fill:
    ld d, a
.next:
    ld a, d
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .next
    ret

; HL: from the number of a cell to its address.
MACRO to_address
    add hl, hl
    ld a, h
    or HIGH(CELLS)
    ld h, a
ENDM

; HL: from the address of a cell that holds an address to the address of that one.
MACRO follow
    to_address
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, h
    cp $10
    jp nc, NoCell
    to_address
ENDM

; Brings the cell at HL up to date if it is a device.
MACRO look
    ld a, h
    cp HIGH(DEVICES)
    call z, ReadDevice
ENDM

ReadDevice:
    ld a, l
    cp 6
    ret nc
    push bc
    push hl
    ld c, 0
    cp 2
    jr c, .key
    cp 4
    jr c, .random
    di                          ; TIME: both bytes of the same moment
    ldh a, [hTime + 1]
    ld b, a
    ldh a, [hTime + 2]
    ld c, a
    ei
    jr .store
.key:
    di
    ldh a, [hCurrent]
    or a
    jr nz, .isHeld
    ldh a, [hTapped]
.isHeld:
    ld b, a
    xor a
    ldh [hTapped], a
    ei
    ld a, b
    or a
    jr z, .store
    ld hl, KeyCodes - 1
.search:
    inc hl
    rrca
    jr nc, .search
    ld b, [hl]
    jr .store
.random:                        ; xorshift with 7, 9 and 8, and the time of the key presses
    ldh a, [hRandom]
    ld l, a
    ldh a, [rDIV]
    xor l
    ld l, a
    ldh a, [hRandom + 1]
    ld h, a
    or l
    jr nz, .isSome
    inc l
.isSome:
    ld a, h
    rra
    ld a, l
    rra
    xor h
    ld h, a
    ld a, l
    rra
    ld a, h
    rra
    xor l
    ld l, a
    xor h
    ld h, a
    ldh [hRandom + 1], a
    ld c, a
    ld a, l
    ldh [hRandom], a
    ld b, a
.store:                         ; B is the low byte here
    pop hl
    ld a, b
    ld [hl+], a
    ld [hl], c
    dec hl
    pop bc
    ret

; In the order of the bits: right, left, up, down, A, B, SELECT, START
KeyCodes:
    db 39, 37, 38, 40, 32, 'B', 'S', 13

; Puts the accumulator into the cell at HL, and shows it if it is a pixel or something to print.
MACRO put
    ld a, c
    ld [hl+], a
    ld [hl], b
    dec hl
    ld a, h
    cp HIGH(SCREEN)
    jp c, Next
    cp HIGH(DEVICES) + 1
    jp nc, Next
    call Show
    jp Next
ENDM

Show:
    cp HIGH(DEVICES)
    jr nz, DrawPixel
    ld a, l
    cp 8
    jp z, WriteNumber
    cp 10
    ret nz
    ld a, c
    jp WriteCharacter

; HL is SCREEN + 2 * (32 * y + x). A pixel is 4 x 4 dots, a quarter of a tile.
DrawPixel:
    push bc
    push de
    ld a, c
    and $0F
    ld e, a
    ld d, HIGH(Shades)
    ld a, [de]                  ; 0 to 3: its two bits become C and B, 0 or $FF
    srl a
    ld d, a
    sbc a
    ld c, a
    ld a, d
    srl a
    sbc a
    ld b, a
    ld e, $0F                   ; what stays of the tile: its right half
    bit 1, l
    jr z, .isLeft
    ld e, $F0
.isLeft:
    ld a, e
    cpl
    ld d, a
    and c
    ld c, a
    ld a, d
    and b
    ld b, a
    ld d, l
    ld a, h                     ; the row of tiles is the high byte of the address
    and 7
    ld h, a
    ld a, l
    rlca
    ld a, h
    rla
    add $80
    cp $88
    jr c, .isUpper
    add 8
.isUpper:
    ld h, a
    ld a, l
    add a
    add a
    and $F0
    bit 6, d
    jr z, .isTop
    or 8
.isTop:
    ld l, a
    ld d, 4
.line:
    ldh a, [rSTAT]              ; the display must not be reading: from here there are at least 20 cycles
    and 2
    jr nz, .line
    ld a, [hl]
    and e
    or c
    ld [hl+], a
    ld a, [hl]
    and e
    or b
    ld [hl+], a
    dec d
    jr nz, .line
    pop de
    pop bc
    ret

; Writes the accumulator as a number, and begins a new line.
WriteNumber:
    push bc
    push de
    ld h, b
    ld l, c
    bit 7, h
    jr z, .isPositive
    ld a, '-'
    call WriteCharacter
    xor a
    sub l
    ld l, a
    sbc a
    sub h
    ld h, a
.isPositive:
    ld e, 0                     ; no digit yet
    ld bc, -10000
    call .digit
    ld bc, -1000
    call .digit
    ld bc, -100
    call .digit
    ld bc, -10
    call .digit
    ld a, l
    add '0'
    call WriteCharacter
    ld a, 10
    call WriteCharacter
    pop de
    pop bc
    ret
.digit:                         ; how often does -BC fit into HL?
    ld d, '0' - 1
.subtract:
    inc d
    add hl, bc
    jr c, .subtract
    ld a, l
    sub c
    ld l, a
    ld a, h
    sbc b
    ld h, a
    ld a, d
    cp '0'
    jr nz, .write
    ld a, e
    or a
    ret z                       ; no zeros in front
    ld a, d
.write:
    ld e, 1
    jp WriteCharacter

; Writes the character A into the two lines below the picture. Keeps BC, DE and HL.
WriteCharacter:
    push hl
    push de
    push bc
    ld c, a
    ldh a, [hColumn]
    cp 20
    call z, .newLine
    ld a, c
    cp 10
    jr nz, .isCharacter
    ld a, 20                    ; the new line comes with the next character
    ldh [hColumn], a
    jr .done
.isCharacter:
    sub 32
    cp 96
    jr c, .isKnown
    ld a, '?' - 32
.isKnown:
    add SPACE_TILE
    ld c, a
    ldh a, [hRow]
    or a
    ld hl, MAP + 16 * 32
    jr z, .isFirst
    ld hl, MAP + 17 * 32
.isFirst:
    ldh a, [hColumn]
    add l
    ld l, a
    call WriteTile
    ld hl, hColumn
    inc [hl]
.done:
    pop bc
    pop de
    pop hl
    ret
.newLine:
    xor a
    ldh [hColumn], a
    ldh a, [hRow]
    or a
    jr nz, .scroll
    inc a
    ldh [hRow], a
    ret
.scroll:
    push bc
    ld hl, MAP + 17 * 32
    ld de, MAP + 16 * 32
    ld b, 20
.next:
    ldh a, [rSTAT]
    and 2
    jr nz, .next
    ld a, [hl]
    ld [de], a
    ld c, SPACE_TILE
    call WriteTile
    inc hl
    inc de
    dec b
    jr nz, .next
    pop bc
    ret

; Puts C into the video memory at HL when the display does not read it.
WriteTile:
    ldh a, [rSTAT]
    and 2
    jr nz, WriteTile
    ld [hl], c
    ret

; After every picture: 16.74 thousandths of a second have passed.
VBlank:
    push af
    push bc
    ld a, UPPER
    ldh [rLCDC], a
    ldh a, [hTime]
    add 190
    ldh [hTime], a
    ldh a, [hTime + 1]
    adc 16
    ldh [hTime + 1], a
    ldh a, [hTime + 2]
    adc 0
    ldh [hTime + 2], a

    ld a, %00100000             ; the arrow keys
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]
    cpl
    and $0F
    ld b, a
    ld a, %00010000             ; the buttons
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]
    ldh a, [rP1]
    ldh a, [rP1]
    cpl
    and $0F
    swap a
    or b
    ld b, a
    ld a, %00110000
    ldh [rP1], a
    ldh a, [hHeld]
    cpl
    and b                       ; those that were not held before
    jr z, .nothingNew
    ld c, a
    cpl
    inc a
    and c                       ; only one of them
    ldh [hCurrent], a
    ldh [hTapped], a
.nothingNew:
    ld a, b
    ldh [hHeld], a
    ldh a, [hCurrent]
    and b
    jr nz, .isHeld
    ld a, b                     ; another one that is still held, or none
    cpl
    inc a
    and b
    ldh [hCurrent], a
.isHeld:
    pop bc
    pop af
    reti

; Line 63: the lower half of the picture has other tiles.
Middle:
    push af
.wait:
    ldh a, [rSTAT]
    and 3
    jr nz, .wait
    ld a, LOWER
    ldh [rLCDC], a
    pop af
    reti

SECTION "Shades", ROM0[$0E00]
Shades: ; 0 is white. Only BLACK is black: everything else can be seen on it.
    ;  BLACK WHITE RED GREEN BLUE YELLOW CYAN MAGENTA ORANGE BROWN PINK GRAY PURPLE LIME SKY NAVY
    db 3,    0,    1,  0,    2,   0,     1,   1,      1,     2,    0,   2,   2,     0,   1,  2

; Every command begins at a page of its own, in the order of its number.
DEF NUMBER = 0
MACRO command
    SECTION "Command {d:NUMBER}", ROM0[$1000 + NUMBER * $100]
    DEF NUMBER += 1
ENDM

    command                     ; HALT
Commands:
    jp Over

    command                     ; LOAD n
    to_address
    look
    ld a, [hl+]
    ld c, a
    ld b, [hl]
    jp Next

    command                     ; ADD n
    to_address
    look
    ld a, [hl+]
    add c
    ld c, a
    ld a, [hl]
    adc b
    ld b, a
    jp Next

    command                     ; SUB n
    to_address
    look
    ld a, c
    sub [hl]
    ld c, a
    inc hl
    ld a, b
    sbc [hl]
    ld b, a
    jp Next

    command                     ; STORE n
    to_address
    put

    command                     ; JUMP n
Jump:
    to_address
    ld d, h
    ld e, l
    jp Next

    command                     ; JZERO n
    ld a, b
    or c
    jp z, Jump
    jp Next

    command                     ; JNEG n
    bit 7, b
    jp nz, Jump
    jp Next

    command                     ; LOAD #n
    ld b, h
    ld c, l
    jp Next

    command                     ; LOAD [n]
    follow
    look
    ld a, [hl+]
    ld c, a
    ld b, [hl]
    jp Next

    command                     ; STORE [n]
    follow
    put

    command                     ; CALL n
CallSubprogram:
    push hl
    ld hl, hReturns
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, h
    cp HIGH(LOWEST_RETURN)
    jr nz, .hasSpace
    ld a, l
    cp LOW(LOWEST_RETURN) + 1
    jp c, TooDeep
.hasSpace:
    ld a, d                     ; the number of the next cell
    sub HIGH(CELLS)
    srl a
    ld d, a
    ld a, e
    rra
    dec hl
    ld [hl], d
    dec hl
    ld [hl], a
    ld a, l
    ldh [hReturns], a
    ld a, h
    ldh [hReturns + 1], a
    pop hl
    jp Jump

    command                     ; RET
    ld hl, hReturns
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, h
    cp $E0
    jp nc, NoCall
    ld a, [hl+]
    ld e, a
    ld a, [hl+]
    ld d, a
    ld a, l
    ldh [hReturns], a
    ld a, h
    ldh [hReturns + 1], a
    ld h, d
    ld l, e
    ld a, h
    cp $10
    jp nc, NoCell
    jp Jump

    command                     ; AND n
    to_address
    look
    ld a, [hl+]
    and c
    ld c, a
    ld a, [hl]
    and b
    ld b, a
    jp Next

    command                     ; SHL n
ShiftLeft:
    call HowOften
    jp z, Next
.next:
    sla c
    rl b
    dec a
    jr nz, .next
    jp Next

    command                     ; SHR n
ShiftRight:
    call HowOften
    jp z, Next
.next:
    srl b
    rr c
    dec a
    jr nz, .next
    jp Next

; A: how many bits to shift, at most 16
HowOften:
    ld a, h
    or a
    jr nz, .all
    ld a, l
    cp 16
    jr nc, .all
    or a
    ret
.all:
    ld a, 16
    or a
    ret

SECTION "Font", ROM0[$2000]
Font: ; made by scripts/gameboy.mjs from packages/ide/src/pixel-font.js
    INCBIN "font.bin"
.end:
