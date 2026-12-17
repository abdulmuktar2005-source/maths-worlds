# Tally Park: how it works

A 3D maths game for ages 6–7 on one strand of **Cambridge Primary Mathematics, Stage 2
(Grade 2)**: **Statistics and Probability**. Every question uses real numbers, and the child types
the answer on a number pad.

| Objective | Where it is practised |
|-----------|-----------------------|
| Record, organise and represent data in lists and tables (tally charts) | Level 1: tap each object to add a tally mark |
| Block graphs | Level 2: read values, compare, and build a graph from a table |
| Pictograms (one picture = one child) | Level 2: read values and totals |
| Answer questions from data: how many, how many more or fewer, altogether | Levels 1 and 2, number pad answers up to 20 |
| Chance words: will happen, might happen, will not happen | Level 3: spinners and a lucky-dip box, then a real spin or draw |

## The three levels (6 rounds each)

1. **Count & Tally.** Balls, cones, skateboards and crates are scattered on the grass. The
   child taps every object of the asked kind; each tap adds a tally mark (gates of five), and
   tapping the wrong kind says so. Then a number question: *How many cones?*, *How many balls and
   crates altogether?*, *How many more cones than balls?*, *How many fewer…?*
2. **Graph Garden.** A class vote on favourite play: trampoline, basketball, skateboard, spring
   horse. Rounds: read a block graph, find a difference, **build** a block graph with + and −
   to match a table, read a pictogram, total a pictogram, find "how many fewer".
3. **Chance Corner.** A numbered spinner (*Will it land on a number more than 3?*, *an even
   number?*, *a 7?*) or a lucky-dip box with counted coloured balls (*Will it be a blue ball?*).
   The child picks Will happen, Might happen or Will not happen. The game explains by counting
   ("2 of the 4 parts fit, so it might happen"), then really spins or draws. Two rounds start
   with a number question (*How many balls are in the box?*, *How many parts show a 3?*).

**Wrong answers:** the first miss says "Try again". After a second miss the game counts it out
loud with numbers popping over each object, block or smiley (1, 2, 3…), then shows the answer.

Stars: 3 for six right first time, 2 for four or five, 1 for finishing.

## Code map

| File | What it does |
|------|--------------|
| `src/rand.js` | Seeded random numbers, star rule |
| `src/tally.js` | Level 1 rounds, tally marks (fives), non-overlapping scatter |
| `src/graphs.js` | Level 2 rounds (vote data, questions), build checker |
| `src/chance.js` | Level 3 rounds, `judge(fav, total)`, honest outcomes |
| `src/park.js` | The park: grass, paths, fence, trees, bunting, clouds |
| `src/icons.js` | Tally-mark SVG, chance icons, level covers |
| `src/sound.js` | Music, effects, counting pops, spoken prompts |
| `src/main.js` | Scene, levels, number pad, graph, spinner, lucky dip |

`npm test` checks that every answer matches its data and stays within 20, that each chance
word comes up twice, and that a "will happen" draw always fits and a "will not happen" never
does. `window.tp` is a debug handle (`tp.start(n)`, `tp.answer()`).

## Ideas for teachers

- Before typing, ask the child to point at the tally gates and count in fives.
- After Graph Garden, run a real class vote and build the block graph with cubes.
- In Chance Corner, ask "What would make it *will happen*?" and change the spinner on paper.
