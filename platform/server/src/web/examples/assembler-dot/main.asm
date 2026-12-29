; Move the dot with the arrow keys. Click the screen first.
        CALL place
        LOAD #YELLOW
        STORE [pointer]

wait:   LOAD TIME           ; a step every 60 thousandths of a second
        SUB next
        JNEG wait
        LOAD TIME
        ADD pause
        STORE next

        LOAD KEY
        JZERO wait          ; no key
        STORE key

        LOAD #BLACK         ; wipe out the old dot
        STORE [pointer]

        LOAD key
        SUB left
        JZERO goLeft
        LOAD key
        SUB right
        JZERO goRight
        LOAD key
        SUB up
        JZERO goUp
        LOAD key
        SUB down
        JZERO goDown

draw:   CALL place
        LOAD #YELLOW
        STORE [pointer]
        JUMP wait

goLeft: LOAD x
        SUB one
        JUMP setX
goRight: LOAD x
        ADD one
setX:   AND mask            ; 32 becomes 0, and -1 becomes 31
        STORE x
        JUMP draw

goUp:   LOAD y
        SUB one
        JUMP setY
goDown: LOAD y
        ADD one
setY:   AND mask
        STORE y
        JUMP draw

; Subprogram: pointer = SCREEN + 32 * y + x
place:  LOAD y
        SHL 5               ; 5 bits to the left: times 32
        ADD x
        ADD screen
        STORE pointer
        RET

x:       16
y:       16
pointer: 0
key:     0
next:    0
pause:   60
one:     1
mask:    0b11111
screen:  SCREEN
left:    LEFT
right:   RIGHT
up:      UP
down:    DOWN
