#import "sheet.typ": sheet, task, lines, tip

#show: sheet.with(title: "Binary numbers", subject: "Computer science")

#tip[Every digit is worth twice as much as the one to its right: 8, 4, 2, 1.]

#task(points: 4)[
  Write as a decimal number.

  #grid(columns: (1fr, 1fr), row-gutter: 12pt,
    [a) $1011_2 =$], [b) $0110_2 =$],
    [c) $1111_2 =$], [d) $10000_2 =$],
  )
]

#task(points: 3)[
  Fill in the table.

  #table(
    columns: (auto,) + (1fr,) * 4,
    align: center,
    table.header[*Decimal*][*8*][*4*][*2*][*1*],
    ..for n in (5, 9, 14) { ([#n], [], [], [], []) },
  )
]

#task(points: 2)[
  Why does a computer use only two digits? Explain in your own words.
  #lines(4)
]
