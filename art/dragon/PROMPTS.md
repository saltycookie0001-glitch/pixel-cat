# Baby dragon sprite sheet prompts (Gemini)

## How to use
1. Open gemini.google.com. Start a NEW chat for each sheet.
2. Attach the reference files listed for the sheet. Use the full Windows path in the file picker. Always attach the dragon design first, then the cat sheet.
3. Paste the whole prompt from the code block. Send it.
4. Check the result with the "check" line and the reject list. Reject if: the dragon changes size or colour between cells, the outline turns dark brown, a prop or text is drawn (except "z z z" in sheet 1 cell 3), cells touch or overlap, a wing, spike or tail tip enters a neighbouring cell, wings are open when the cell says folded, fewer than 8 separate figures, or the background is not flat.
5. If the result is bad, add the reason to the prompt and try again. Try 3 times at most. After 3 tries, keep the best sheet and tell the engineer what is wrong. If wings overlap neighbours, add: "Make each dragon smaller and leave twice as much empty space between cells."
6. Download the image. Save it as PNG (never JPEG) with the exact file name in `C:\Users\User\Desktop\Pixel Cat\art\dragon\`.
7. After the first good sheet (sheet-base.png), also attach it as a reference for every later sheet. Attach it as the third file. The new sheet must show the same dragon.

Do the sheets in order. Sheet 1 makes the dragon usable. Sheet 2 and sheet 3 make walking smooth. The cat sheets are used only for the POSES and the cell layout. Colours, outline and body come from the dragon design.

## Sheet 1: base
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png`
- Used for: the 8 base poses (sit, walk, sleep, stretch, groom, pounce, scared, play). The app cannot show the dragon without this sheet.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\source-sheet.jpeg`

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Sitting upright, facing the viewer (front view), paws together on the ground, tail curled round the feet, wings folded, calm smile.
2: Walking to the right (side view), mid-step, head up, wings folded on the back, tail low with a small curve.
3: Sleeping curled up in a loaf shape, head resting on paws on the left, eyes closed, body to the right, wings folded over the back, tail wrapped round. Small "z z z" letters are allowed here only, as in the reference.
4: Stretching: front paws far forward on the ground, chest low, rump up, facing left, eyes closed, mouth open in a yawn, wings folded.
5: Sitting and grooming: front view, one paw raised to the mouth, licking it, eyes closed, wings folded.
6: Pounce: leaping to the right in mid-air, body stretched, front paws reaching forward, hind legs back, mouth open, wings still folded, tail straight out behind.
7: Scared: facing left, back arched, legs stiff, spikes raised, tail up, eyes wide with small pupils, mouth small and open, wings tight to the body.
8: Playing: sitting upright, one paw raised high, other paw held at the chest, happy open mouth, facing the viewer, wings folded. Do NOT draw the yarn ball.
```

- Check: 8 separate figures; same dragon size in all cells; wings folded in all cells; peach outline everywhere; no yarn ball; facing directions as listed; no wing or tail touches the next cell.

## Sheet 2: parts
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-parts.png`
- Used for: the cut-out rig parts for smooth walking. Layout is a 2:1 sheet (1408x704) with thin grid lines.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-parts.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. This is a CUT-OUT PART SHEET for a puppet rig, exactly like the cat part reference: 8 cells in a 4x2 grid with thin dark blue-grey grid lines between the cells, and every part sits well inside its cell with empty space round it. Plain flat background colour #B9CCDB in every cell. No ground shadow, no text, no extra objects, no props. Landscape 2:1 (1408x704).  All parts face RIGHT, in side view, and are drawn at the same pixel scale. Where a part joins the body, end it with a flat, round, outline-free blob (like the reference).
1: head only (dark purple scales, purple-tipped head spikes, lime-green eye, small nostril, small closed smile), side view facing right, the neck cut flat.
2: body only: dark torso with lighter purple belly, small back spikes, and BOTH WINGS FOLDED and attached to the back (starry purple membrane, peach outline), with round flat blobs at the shoulder and hip joints, no head, no legs, no tail.
3: tail only: a long thin tail with a row of purple spikes and a pointed tip, with a round flat blob at the root. Keep it straight and slightly curved, not curled.
4: near front leg only: dark purple, with a round flat blob at the top (shoulder), stubby paw with tiny pale claws at the bottom.
5: far front leg only: same as 4 but slightly darker.
6: near hind leg only: dark purple, with a round flat blob at the top (hip), thigh, and foot with tiny pale claws.
7: far hind leg only: same as 6 but slightly darker.
8: the whole assembled baby dragon, standing, side view facing right, wings folded on the body, built from parts 1-7 (reference for size and joints).
Every part has the same size and colour as in cell 8. Keep the peach outline on the parts, but end each joint with a flat, round, outline-free blob (like the cat reference). Leave extra empty space round the body part so the folded wings stay inside cell 2.
```

- Check: 7 separate parts plus 1 assembled dragon; part 2 includes the folded wings; parts match the assembled dragon in size and colour; joint ends are flat round blobs with no outline; no overlap between cells.

## Sheet 3: walk-depth
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-walk-depth.png`
- Used for: walking away from the viewer and towards the viewer.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-walk-depth.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = back view (folded wings and back spikes visible, tail behind). Row 2 = front view (face visible, green eyes, lighter belly). Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Back view, walking away. Left hind leg forward. Wings folded, tail trailing low behind.
2: Back view, walking away. Right hind leg forward.
3: Back view, walking away, mid-stride, legs apart, body slightly turned left.
4: Back view, walking away, legs together, standing, passing step.
5: Front view, walking towards the viewer. Left front paw forward. Wings folded at the sides.
6: Front view, walking towards the viewer. Right front paw forward.
7: Front view, walking towards the viewer, mid-stride.
8: Front view, walking towards the viewer, passing step, paws together.
```

- Check: Row 1 shows the back of the dragon in all 4 cells; row 2 shows the face in all 4 cells; legs alternate; wings stay folded.

## Sheet 4: turn-jump
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-turn-jump.png`
- Used for: turning round (row 1) and jumping (row 2).
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-turn-jump.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Standing, side view facing RIGHT, head turned slightly to the front, wings folded.
2: Standing, three-quarter view, facing right and the viewer.
3: Standing, front view, facing the viewer.
4: Standing, three-quarter view, facing LEFT and the viewer.
5: Jump step 1: crouching low, facing RIGHT, ready to jump, wings folded.
6: Jump step 2: take-off, body stretched up and forward to the right, front paws reaching, mouth open, wings still folded.
7: Jump step 3: mid-air, body flat and stretched, facing right, all four legs tucked or stretched, wings still folded (no flying).
8: Jump step 4: landing, front paws down, hind legs still in the air behind, facing right, wings folded.
```

- Check: Row 1 turns right to left in order; row 2 always faces right; same size in all cells; wings never open.

## Sheet 5: eat
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-eat.png`
- Used for: the eating animation. No bowl, no food.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-eat.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Standing, side view facing RIGHT, head level, sniffing, wings folded.
2: Head lowered to the ground, nose down, facing right.
3: Head down, mouth open, about to bite.
4: Head down, eyes closed, chewing, cheeks full.
5: Standing, head up a little, mouth open, facing right.
6: Standing, head up, licking its lips with a small tongue out, facing right.
7: Head down, lapping with the tongue out, facing right.
8: Sitting, three-quarter view facing right, eyes closed, big happy smile, content, wings folded.
```

- Check: Cells 1-7 stand on four legs facing right; cell 8 sits; no bowl and no food are drawn.

## Sheet 6: climb
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-climb.png`
- Used for: climbing up a wall. The wall is NOT drawn, except the thin ledge line in cell 6.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-climb.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Climbing up, body upright and tilted, facing RIGHT and up, both front paws reaching up, hind legs bent, wings folded flat on the back.
2: Climbing up, other legs forward (alternate step of cell 1), same size.
3: Climbing up, body stretched long, front paws high, hind legs pushing.
4: Climbing up, mid-step, front paw high, hind legs bent.
5: Reaching: body upright, head tilted back, eyes closed, front paws up on the top edge.
6: Pulling over a ledge: front paws on a thin vertical brown line (the ledge edge), head over the top, facing right.
7: Jumping down: leaping to the right, body stretched flat, front paws reaching down, wings folded.
8: Landing: crouched low on all four legs, facing right, wings folded.
```

- Check: Cells 1-5 are upright; no wall or tree is drawn; wings stay folded; the same dragon size in all cells.

## Sheet 7: views
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-views.png`
- Used for: only cell 5 (back sit) is used by the app. The other cells must still exist so the cutter finds 8 figures.
- Attach (in this order): `C:\Users\User\Desktop\Pixel Cat\Dragon's design.jpeg`, `C:\Users\User\Desktop\Pixel Cat\art\sheet-views.png`, `C:\Users\User\Desktop\Pixel Cat\art\dragon\sheet-base.png` (the last one is your first good dragon sheet)

```text
Same character design as the first reference image (the dragon design sheet), drawn as pixel art like the cat reference: a chibi BABY DRAGON with near-black purple scales (#2A1A33 to #3B2545) with faint scale pattern, a lighter muted purple belly and throat (#6B4A7A), big round head with a few small purple-tipped spikes on the head and neck, big round lime-green eyes (#9ACD1E) with a dark pupil and a small white-green highlight, small nostrils, small mouth, stubby rounded paws with tiny pale claws, a row of small purple spikes (#A15BD0) down the back, and a long thin tail with a row of purple spikes and a small pointed tip. The two WINGS have dark purple bones and starry purple membranes (#5B2A86 to #A15BD0, with tiny light sparkles), and they are FOLDED close against the back and sides of the body whenever the dragon walks, stands, sits, eats or climbs, unless the cell says otherwise. A thin peach-cream outline (#F6D5BF) goes round the WHOLE figure, wings included, as in the design sheet. Do NOT use a dark brown outline. Chibi baby proportions: big head, short legs, about the same body size as a baby panda; wings small when folded. Same pixel size (about 3 screen pixels per art pixel, same chunky pixel grid as the cat reference), same outline weight, same pixel-art shading style as the references. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, a LARGE clear empty gap between the cells and between the two rows, so that no wing, spike or tail tip reaches into a neighbouring cell. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the cat reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The dragon has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same dragon size and baseline in all cells.
1: Back view, walking away, left hind leg forward, folded wings and back spikes visible.
2: Back view, walking away, right hind leg forward.
3: Front view, walking towards the viewer, left paw forward.
4: Front view, walking towards the viewer, right paw forward.
5: Sitting, seen from BEHIND (back view), folded wings and the back spikes visible, tail on the ground at the lower right.
6: Walking to the right, three-quarter view, head turned to the viewer.
7: Walking to the left, three-quarter view, head turned to the viewer.
8: Standing, three-quarter front view, looking at the viewer, tail up.
```

- Check: 8 figures; cell 5 is a back view of a sitting dragon.

## Notes
- The sleep cell (sheet 1, cell 3) may show "z z z". That is fine.
- Wings are folded in every cell. Open wings are not needed for the app. The design sheet has a flying view; ignore it.
- The cat sheets sheet-walk8.png, sheet-run-sit.png and sheet-jump-turn.png are not used. Do not make dragon versions of them.
- Cutter note for the engineer: this dragon has LIME-GREEN eyes like the cat, so the green-eye detection in the cutter can work. The peach outline will not match the cat's dark outline; use the dragon palette (not the cat palette) for colour snapping.
