; What do the tickets for all of you cost?
        LOAD INPUT          ; waits for a number in the console
        STORE people

loop:   LOAD people         ; is there still somebody without a ticket?
        JZERO done
        SUB one
        STORE people
        LOAD total
        ADD price
        STORE total
        JUMP loop

done:   LOAD total
        STORE PRINT         ; shows the number in the console
        HALT

price:  5
one:    1
people: 0
total:  0
