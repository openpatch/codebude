#set page(paper: "a4", margin: 2.5cm, numbering: "1")
#set text(lang: "en", size: 11pt)
#set par(justify: true)
#set heading(numbering: "1.1")
#show link: set text(fill: rgb("#007864"))

#align(center)[
  #text(size: 22pt, weight: "bold")[How long does a pendulum swing?]

  A report for physics
]

#outline()

= Question

A weight on a string swings to and fro. Does the time for one swing, the
_period_ $T$, depend on the length $l$ of the string? @setup shows what we
built.

#figure(
  image("pictures/pendulum.svg", width: 40%),
  caption: [A weight on a string],
) <setup>

= What we measured

We measured ten swings each time and divided by ten.

#figure(
  table(
    columns: 3,
    align: (left, right, right),
    table.header[*Length*][*Ten swings*][*Period*],
    [25 cm], [10.1 s], [1.01 s],
    [50 cm], [14.2 s], [1.42 s],
    [100 cm], [20.1 s], [2.01 s],
  ),
  caption: [Four times the length, twice the period],
) <values>

= Result

The values in @values fit the formula

$ T = 2 pi sqrt(l / g) $

with $g = 9.81 "m"/"s"^2$. For $l = 1 "m"$ this gives
#calc.round(2 * calc.pi * calc.sqrt(1 / 9.81), digits: 2) s.
How heavy the weight is does _not_ matter:

- The string was the same.
- A second weight took just as long.
