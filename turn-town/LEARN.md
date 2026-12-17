# Turn Town: how it works

A 3D maths game for ages 6–7 on one topic from **Cambridge Primary Mathematics, Stage 2
(Grade 2), Geometry**: angles as turns.

| Objective | Where it is practised |
|-----------|-----------------------|
| An angle is a description of a turn | Level 1: every turn draws a coloured slice (the angle) on the floor |
| Whole, half and quarter turns | Level 1 turn cards; Level 2 move cards |
| Clockwise and anticlockwise | Orange = clockwise, blue = anticlockwise, everywhere. The wall clock really ticks |
| Turns to give directions | Level 2: plan forward steps and turns to reach the chest |
| Right angles; smaller or bigger than a right angle | Level 3: the drone checks each angle with a paper right-angle checker |

## The three levels (6 rounds each)

1. **Turn Lab.** The hero stands on a turntable with a toy on each side. Rounds alternate
   between "Which turn faces the cat?" (pick a turn card) and "Quarter turn clockwise. What will
   you see?" (pick a toy, or tap it in the room). A chime rings for every quarter passed, so a
   half turn rings twice and a whole turn four times. A wrong turn plays out and then turns back,
   so the child sees why.
2. **Treasure Path.** Lay move cards in the program strip, press Go and watch the hero walk.
   Turns are relative to the way the hero faces (the orange floor arrow). Bumping into
   something or stopping short sends the hero back to start with the cards kept. After two
   misses a Hint button shows the shortest path as dots.
3. **Corner Check.** An angle appears on the whiteboard as a clock, two pencils, a pizza slice
   or two straws. The child answers Right angle, Smaller or Bigger. Then the drone lays the
   checker's corner on the angle and the second arm blinks: along the edge means a right angle,
   under the paper means smaller, sticking out means bigger. From round 4 the angles are tilted
   so a right angle is not always square to the screen.

Stars: 3 for six right first time, 2 for four or five, 1 for finishing. Best stars are saved
in `localStorage`.

## Code map

| File | What it does |
|------|--------------|
| `src/turns.js` | Directions 0–3, turning as "add quarters, mod 4", Level 1 round generator |
| `src/grid.js` | Puzzle maps, the card runner, breadth-first solver (hint + tests) |
| `src/corners.js` | Right / smaller / bigger, Level 3 rounds (each answer twice, closer to 90° later) |
| `src/room.js` | Playroom, wallpaper, window, ticking wall clock, turntable texture |
| `src/icons.js` | SVG card pictures: turn slices, move arrows, angle kinds |
| `src/sound.js` | Web Audio music and effects, quarter chimes, spoken prompts (`speechSynthesis`) |
| `src/main.js` | Scene, levels, cards, checker animation, confetti |

`npm test` checks the turn maths, that every puzzle is solvable within its card limit, and
that the corner rounds match their answers. `window.tt` is a debug handle (`tt.start(n)`,
`tt.answer()`).

## Ideas for teachers

- Ask the child to say the turn out loud before tapping.
- In Level 2, ask them to stand up and walk the program themselves first.
- Make a paper right-angle checker (fold a scrap of paper twice) and hunt for corners in the
  real classroom after Level 3.
