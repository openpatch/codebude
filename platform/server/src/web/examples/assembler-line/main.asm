; A red line at the top of the screen.
; Move the slider for the speed to the left and watch it grow.
        LOAD #SCREEN
        STORE pointer       ; the address of the next pixel

loop:   LOAD #RED
        STORE [pointer]     ; into the cell whose address is in pointer
        LOAD pointer
        ADD one
        STORE pointer
        SUB end             ; 0 when the row is full
        JZERO done
        JUMP loop

done:   HALT

pointer: 0
one:     1
end:     SCREEN+32          ; a row has 32 pixels
