---
title: Nook lab
summary: "A bench for the nook's fast paths: one quick item of each shape, every threshold as a knob, and a trace of what the gesture recogniser decided."
tags: [composition, nook, fields, lab]
slug: nook-lab
---

# Nook lab

Use the lab to try and tune how the [nook](./?c=%2Fnook.md) asks for a value: options in place of the strip, options that follow your finger, the hold-Alt row, a panel, or the menu's field. The phone below has one quick item of each shape, the knobs beside it (below it only when the pane is very narrow) change the thresholds while you try them, each showing its value, and the trace draws what the recogniser measured and decided. The phone and its readout stay in view while the knobs scroll. The phone is shown whole at a real size (390 by 844 to start); the width presets (320, 390, 430) and **Rotate** change it, and when the pane is smaller the phone scales down uniformly and says so (touch targets are then smaller than on a phone). **Open full size** shows it at 1:1 over the window (Escape closes). Each knob's slider is named by its label and reads its value with the unit. The readout keeps one height, so the phone never moves under your first touch.

<deck-demo id="x3ui-nook-lab" src="/demos/nook-lab.js" style="height: min(58rem, 92dvh); max-height: none"></deck-demo>

## Open it on a phone

Feel can only be judged on a real phone. Start the deck on your network and open the printed address there:

```sh
bun run dev -- --host
# ➜  Network: http://192.168.1.20:5173/
```

Then open `http://<that address>/?c=%2Fnook-lab.md` on the phone (same Wi-Fi). The knobs are next to the phone. Changes last until you leave the card; **Reset knobs** restores the defaults.

## The quick items

| Item | Shape | Release on it | Rest, then slide in | Hold Alt + digit |
|---|---|---|---|---|
| Speed | choice, 5 options | options replace the strip | options inward of the finger | options numbered 1–5 |
| Volume | range, 0–100 by 5 | − and + around a slider | value bubble; up is more | value; ← → (Shift ×10), let go of Alt to set |
| Sleep timer | three parameters | panel, Run at your thumb | "Let go to choose", then the panel | panel at the nook |
| Chapter | choice, 12 options | the menu asks | "Let go to choose", then the menu | the menu asks |
| Repeat | toggle | flips | flips on release | flips |
| Bookmark with a note | text | the menu asks | "Let go to choose", then the menu | the menu asks |

Phones show four to six quick items by width; on a narrow phone the last ones (Repeat, Bookmark) are in the menu instead.

## The knobs

Each knob is a key of `FAST` from `@3sln/ui/fields`, except the swipe cone, which is in `TH` from `@3sln/ui/nook/touch`. The values are read on every gesture, so an app tunes them by setting the object.

| Knob | `FAST` key | Default | What it changes |
|---|---|---|---|
| Rest before slide in | `dwell` | 150 ms | how long the finger rests on a slot before sliding up counts, so sweeping past never opens it |
| Slide in to start | `lift` | 60 px | how far inward of the strip's line the finger goes before the options appear |
| Strip cone | `TH.band` | 30° | how close to horizontal (quick items) or to vertical (groups) a swipe is for that strip; the angles between are the menu. The lab draws the cones from the press as dashed lines |
| Dead zone | `dead` | 14 px | travel from where the options appeared that still picks nothing; letting go there cancels |
| Travel per option | `travel` | 36 px | upward travel from one option to the next |
| Drag off sideways | `off` | 140 px | sideways travel that cancels |
| Options inward of finger | `gap` | 72 px | how far inward of the fingertip the nearest option sits |
| Offset from thumb | `offset` | 56 px | how far to the side, away from the thumb (the nook's side), the options sit |
| Arc layout, Arc radius | `layout`, `radius` | column, 128 px | stack the options in a column, or fan them on an arc |
| Callout inward of finger | `callout` | 76 px | where the magnified option or value sits |
| Range span | `span` | 240 px | travel across the whole range when it has few steps |
| Least px per step | `stepPx` | 5 px | the least travel per step for a range with many steps |
| Acceleration | `accel` | 1.15 | above 1, far travel moves a range faster |
| Tap: most options in the strip | `stripMax` | 5 | more options open the menu instead |
| Drag: most options | `dragMax` | 6 | more options open the menu on release |
| Alt: most options | `hintMax` | 9 | more options open the menu |

`FAST.big` (10) is what Shift multiplies a range step by in the hold-Alt row.

## Reading the trace

With **Gesture trace** on, the lab draws the finger's path in pink and, once options appear, where they appeared (a blue circle the size of the dead zone) and one blue line per option of travel. The readout under the phone prints each step: the phase (`pressed`, `strip`, `menu`), the mode (`drag` once options appear), the slot under the finger (1 is nearest your thumb, as in the nook's own strip), which presentation it expanded to and how the gesture ended (`run`, `open`, `commit`, `cancel`, `menu`); then the measured values against the threshold that decides them: distance moved against the direction-lock distance, the angle from horizontal against the cone, elapsed time against the hold time, the lift above the strip's line against the slide-up distance, and whether the slot has rested long enough to be armed; then the option or value targeted. The trace detail carries the same numbers (`dist`, `angle`, `ms`, `lift`); its `slot` counts from 0.

Any app can watch the same steps: set `frame.trace = true` and listen for `x3ui-nook-trace` on the frame.

## See also

[Fields](./?c=%2Ffields.md) (the resolver and the controls), [Commands](./?c=%2Fcommands.md) (parameters).
