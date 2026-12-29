; Coloured stripes: two loops, one in the other.
        LOAD #SCREEN
        STORE pointer
        LOAD #0
        STORE y

row:    LOAD #0
        STORE x

pixel:  LOAD x
        ADD y
        AND mask            ; keeps the last 4 bits: a colour from 0 to 15
        STORE [pointer]

        LOAD pointer
        ADD one
        STORE pointer

        LOAD x
        ADD one
        STORE x
        SUB size
        JNEG pixel          ; x is still smaller than 32

        LOAD y
        ADD one
        STORE y
        SUB size
        JNEG row

        HALT

pointer: 0
x:       0
y:       0
one:     1
size:    32
mask:    0b1111
