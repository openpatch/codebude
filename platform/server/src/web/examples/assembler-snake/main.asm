; Snake: steer with the arrow keys and eat the red apples.
; The screen itself knows where the snake is: a pixel that is not black is in the way.
        CALL border
        LOAD head
        STORE [first]
        LOAD #GREEN
        STORE [head]
        CALL apple

game:   LOAD TIME           ; wait for the next step
        SUB next
        JNEG game
        LOAD TIME
        ADD pause
        STORE next

        LOAD KEY
        STORE key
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
        JUMP move

goLeft: LOAD minusOne
        JUMP turn
goRight: LOAD one
        JUMP turn
goUp:   LOAD minusRow
        JUMP turn
goDown: LOAD row
turn:   STORE wanted
        ADD step            ; 0 if that would be backwards
        JZERO move
        LOAD wanted
        STORE step

move:   LOAD head
        ADD step
        STORE head
        LOAD [head]         ; what is there?
        JZERO free
        SUB red
        JZERO eat
        JUMP over

eat:    LOAD score          ; the snake grows: its end stays
        ADD one
        STORE score
        CALL apple
        JUMP draw

free:   LOAD [last]         ; the end of the snake disappears
        STORE old
        LOAD #BLACK
        STORE [old]
        LOAD last
        CALL following
        STORE last

draw:   LOAD #GREEN
        STORE [head]
        LOAD first
        CALL following
        STORE first
        LOAD head
        STORE [first]
        JUMP game

over:   LOAD score
        STORE PRINT
        HALT

; Subprogram: the cell of the trail after the one in the accumulator; the first one follows the last one
following: ADD one
        STORE old
        SUB trailEnd
        JZERO again
        LOAD old
        RET
again:  LOAD trailStart
        RET

; Subprogram: an apple on a black pixel
apple:  LOAD RANDOM
        AND mask            ; 0 to 1023
        ADD screen
        STORE spot
        LOAD [spot]
        JZERO put
        JUMP apple
put:    LOAD #RED
        STORE [spot]
        RET

; Subprogram: a gray wall around the screen
border: LOAD #GRAY
        STORE [top]
        STORE [bottom]
        STORE [side]
        STORE [otherSide]
        LOAD top
        ADD one
        STORE top
        LOAD bottom
        ADD one
        STORE bottom
        LOAD side
        ADD row
        STORE side
        LOAD otherSide
        ADD row
        STORE otherSide
        LOAD count
        SUB one
        STORE count
        JZERO built
        JUMP border
built:  RET

head:      SCREEN+520       ; the address of the pixel
step:      1                ; what is added to it: 1, -1, 32 or -32
wanted:    0
score:     0
key:       0
next:      0
pause:     120
spot:      0
old:       0
one:       1
minusOne:  -1
row:       32
minusRow:  -32
red:       RED
mask:      1023
screen:    SCREEN
left:      LEFT
right:     RIGHT
up:        UP
down:      DOWN
top:       SCREEN
bottom:    SCREEN+992
side:      SCREEN
otherSide: SCREEN+31
count:     32
first:     trail            ; where the trail begins and ends
last:      trail
trailStart: trail
trailEnd:  trail+900
trail:     0                ; the addresses of all pixels of the snake, in 900 cells
