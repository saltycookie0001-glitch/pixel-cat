# Baby panda sprite sheet prompts (Gemini)

## How to use
1. Open gemini.google.com. Start a NEW chat for each sheet.
2. Attach the reference file or files listed for the sheet. Use the full Windows path in the file picker.
3. Paste the whole prompt from the code block. Send it.
4. Check the result with the "check" line and the reject list. Reject if: the panda changes size or colour between cells, a prop or text is drawn, cells touch or overlap, fewer than 8 separate figures, or the background is not flat.
5. If the result is bad, add the reason to the prompt and try again. Try 3 times at most. After 3 tries, keep the best sheet and tell the engineer what is wrong.
6. Download the image. Save it as PNG (never JPEG) with the exact file name in `C:\Users\User\Desktop\Pixel Cat\art\panda\`.
7. After the first good sheet (sheet-base.png), also attach it as a reference for every later sheet. Attach it as the second file. The new sheet must show the same panda.

Do the sheets in order. Sheet 1 makes the panda usable. Sheet 2 and sheet 3 make walking smooth.

## Sheet 1: base
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png`
- Used for: the 8 base poses (sit, walk, sleep, stretch, groom, pounce, scared, play). The app cannot show the panda without this sheet.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\source-sheet.jpeg`

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell.
1: Sitting upright, facing the viewer (front view), paws together on the ground, tail curled round the feet, calm smile.
2: Walking to the right (side view), mid-step, head up, tail small and up.
3: Sleeping curled up in a loaf shape, head resting on paws on the left, eyes closed, body to the right. Small "z z z" letters are allowed here only, as in the reference.
4: Stretching: front paws far forward on the ground, chest low, rump up, facing left, eyes closed, mouth open in a yawn.
5: Sitting and grooming: front view, one paw raised to the mouth, licking it, eyes closed.
6: Pounce: leaping to the right in mid-air, body stretched, front paws reaching forward, hind legs back, mouth open.
7: Scared: facing left, back arched high, legs stiff, tail up and puffed, eyes wide, mouth small and open.
8: Playing: sitting upright, one paw raised high, other paw held at the chest, happy open mouth, facing the viewer. Do NOT draw the yarn ball.
```

- Check: 8 separate figures; same panda size in all cells; no yarn ball; facing directions as listed.

## Sheet 2: parts
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-parts.png`
- Used for: the cut-out rig parts for smooth walking. Layout is a 2:1 sheet (1408x704) with thin grid lines.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-parts.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body and head, small round black ears, black oval eye patch, small dark eye, small black nose, black legs and paws, black shoulder band across the front of the chest, small stubby white tail. Chibi baby proportions. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. This is a CUT-OUT PART SHEET for a puppet rig, exactly like the reference: 8 cells in a 4x2 grid with thin dark blue-grey grid lines between the cells. Landscape 2:1 (1408x704). Plain flat background colour #B9CCDB in every cell. No ground shadow, no text, no extra objects. All parts face RIGHT, in side view, and are drawn at the same pixel scale. Where a part joins the body, end it with a flat, round, outline-free blob (like the reference).
1: head only (white, black ear, black eye patch, dark eye, small smile), side view facing right, the neck cut flat.
2: torso only (white belly and back, black shoulder band at the right/front end), with round flat blobs at the shoulder and hip joints, no head, no legs, no tail.
3: tail only: a short stubby white tail with a round flat blob at the root. Keep it small and thick, like a panda tail.
4: near front leg only: black, with a round flat blob at the top (shoulder), paw at the bottom.
5: far front leg only: same as 4 but slightly darker black-grey.
6: near hind leg only: black, with a round flat blob at the top (hip), thigh, and foot.
7: far hind leg only: same as 6 but slightly darker black-grey.
8: the whole assembled baby panda, standing, side view facing right, built from parts 1-7 (reference for size and joints).
Every part has the same size and colour as in cell 8.
```

- Check: 7 separate parts plus 1 assembled panda; parts match the assembled panda in size and colour; joint ends are flat round blobs with no outline; no overlap between cells.

## Sheet 3: walk-depth
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-walk-depth.png`
- Used for: walking away from the viewer and towards the viewer.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-walk-depth.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell. Row 1 = back view. Row 2 = front view (face visible, black eye patches, black shoulder band). Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same panda size and baseline in all cells.
1: Back view, walking away. Left hind leg forward. Tail stub small and white.
2: Back view, walking away. Right hind leg forward.
3: Back view, walking away, mid-stride, legs apart, body slightly turned left.
4: Back view, walking away, legs together, standing, passing step.
5: Front view, walking towards the viewer. Left front paw forward.
6: Front view, walking towards the viewer. Right front paw forward.
7: Front view, walking towards the viewer, mid-stride.
8: Front view, walking towards the viewer, passing step, paws together.
```

- Check: Row 1 shows the back of the panda in all 4 cells; row 2 shows the face in all 4 cells; legs alternate.

## Sheet 4: turn-jump
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-turn-jump.png`
- Used for: turning round (row 1) and jumping (row 2).
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-turn-jump.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same panda size and baseline in all cells.
1: Standing, side view facing RIGHT, head turned slightly to the front.
2: Standing, three-quarter view, facing right and the viewer.
3: Standing, front view, facing the viewer.
4: Standing, three-quarter view, facing LEFT and the viewer.
5: Jump step 1: crouching low, facing RIGHT, ready to jump.
6: Jump step 2: take-off, body stretched up and forward to the right, front paws reaching, mouth open.
7: Jump step 3: mid-air, body flat and stretched, facing right, all four legs tucked or stretched.
8: Jump step 4: landing, front paws down, hind legs still in the air behind, facing right.
```

- Check: Row 1 turns right to left in order; row 2 always faces right; same size in all cells.

## Sheet 5: eat
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-eat.png`
- Used for: the eating animation. No bowl, no food.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-eat.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same panda size and baseline in all cells.
1: Standing, side view facing RIGHT, head level, sniffing.
2: Head lowered to the ground, nose down, facing right.
3: Head down, mouth open, about to bite.
4: Head down, eyes closed, chewing, cheeks full.
5: Standing, head up a little, mouth open, facing right.
6: Standing, head up, licking its lips with the tongue out, facing right.
7: Head down, lapping with the tongue out, facing right.
8: Sitting, three-quarter view facing right, eyes closed, big happy smile, content.
```

- Check: Cells 1-7 stand on four legs facing right; cell 8 sits; no bowl and no food are drawn.

## Sheet 6: climb
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-climb.png`
- Used for: climbing up a wall. The wall is NOT drawn, except the thin ledge line in cell 6.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-climb.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same panda size and baseline in all cells.
1: Climbing up, body upright and tilted, facing RIGHT and up, both front paws reaching up, hind legs bent.
2: Climbing up, other legs forward (alternate step of cell 1), same size.
3: Climbing up, body stretched long, front paws high, hind legs pushing.
4: Climbing up, mid-step, front paw high, hind legs bent.
5: Reaching: body upright, head tilted back, eyes closed, front paws up on the top edge.
6: Pulling over a ledge: front paws on a thin vertical brown line (the ledge edge), head over the top, facing right.
7: Jumping down: leaping to the right, body stretched flat, front paws reaching down.
8: Landing: crouched low on all four legs, facing right.
```

- Check: Cells 1-5 are upright; no wall or tree is drawn; the same panda size in all cells.

## Sheet 7: views
- Save as: `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-views.png`
- Used for: only cell 5 (back sit) is used by the app. The other cells must still exist so the cutter finds 8 figures.
- Attach: `C:\Users\User\Desktop\Pixel Cat\art\sheet-views.png` and `C:\Users\User\Desktop\Pixel Cat\art\panda\sheet-base.png` (your first good panda sheet)

```text
Same character design as the reference sheet, but the cat is replaced by a BABY GIANT PANDA CUB: round chubby white body, big round white head, small round black ears, black oval eye patches, small dark eyes, small black nose, black legs and paws, black shoulder band across the front of the chest and over the front legs, small stubby white tail. Chibi baby proportions: big head, short legs. Same pixel size, same outline weight (dark brown-black outline), same pixel-art shading style as the reference. Exactly 8 poses in a 4x2 grid (4 columns, 2 rows), even spacing, clear empty gap between the cells and between the two rows. No grid lines. Plain flat background colour #B9CCDB, the same blue-grey as the reference. No ground shadow, no text, no extra objects, no props. Landscape 4:3 (1152x864). Full body in every cell. The panda has the same size, same colours and same baseline in every cell. Row 1 = cells 1-4 left to right. Row 2 = cells 5-8 left to right. Same panda size and baseline in all cells.
1: Back view, walking away, left hind leg forward.
2: Back view, walking away, right hind leg forward.
3: Front view, walking towards the viewer, left paw forward.
4: Front view, walking towards the viewer, right paw forward.
5: Sitting, seen from BEHIND (back view), small white tail stub on the ground at the lower right.
6: Walking to the right, three-quarter view, head turned to the viewer.
7: Walking to the left, three-quarter view, head turned to the viewer.
8: Standing, three-quarter front view, looking at the viewer, tail up.
```

- Check: 8 figures; cell 5 is a back view of a sitting panda.

## Already done
The bamboo grove is already made. It needs no prompt.

## Not needed
The files art\sheet-walk8.png, art\sheet-run-sit.png and art\sheet-jump-turn.png are not used by any tool or by the app. Do not make panda versions of them.
