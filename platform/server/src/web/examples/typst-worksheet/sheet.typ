// What all worksheets have in common.
#let green = rgb("#007864")
#let number = counter("task")

#let sheet(title: "", subject: "", body) = {
  set page(paper: "a4", margin: (x: 2cm, y: 2.2cm))
  set text(size: 12pt)
  grid(columns: (1fr, auto), subject, [Name: #box(width: 5cm, line(length: 100%))])
  line(length: 100%, stroke: 1pt + green)
  text(size: 20pt, weight: "bold", fill: green, title)
  body
}

#let task(points: 1, body) = {
  number.step()
  v(6pt)
  grid(
    columns: (1fr, auto),
    [*Task #context number.display()*],
    text(fill: gray.darken(30%))[\_\_ / #points],
  )
  body
}

#let lines(count) = for i in range(count) {
  v(18pt)
  line(length: 100%, stroke: 0.5pt + gray)
}

#let tip(body) = block(
  width: 100%, inset: 10pt, radius: 4pt,
  fill: green.lighten(88%), body,
)
