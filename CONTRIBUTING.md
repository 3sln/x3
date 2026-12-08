# Contributing

## Try it on a phone

Touch behaviour can only be judged on a real phone. Run the deck on your network and open it there:

```sh
bun run dev -- --host
# Network: http://192.168.1.20:5173/
```

Use the address it prints on the phone (same Wi-Fi). Test on real **Android Chrome** and real **iOS Safari**; a desktop browser's touch emulation is not the same thing.

### Nook swipe zone

Open the [nook lab](http://localhost:5173/?c=%2Fnook-lab.md) (the card is `deck/nook-lab.md`) and the [nook touch demo](http://localhost:5173/?c=%2Fnook.md) on the phone, on the page itself and not in an emulator. The lab draws the zone (a dotted ring around the handle), where each press started, what the nook decided (`claim`, `void`, `scroll`, `tap`) and whether the page's scroll was held. Use the lab's **Swipe zone** checkbox and radius slider to compare with the handle-only behaviour.

For each browser, check all of these:

1. **Tap beside the handle.** Tap a control that sits inside the ring but not on the handle (a tab bar button). The control runs; the nook does not open.
2. **Tap the handle.** The visible quarter circle opens the menu. A tap on the ring just outside it does not.
3. **Swipe across from the ring.** Start in the ring but off the handle and swipe sideways toward the middle. The quick items appear under your finger, and letting go on one runs it.
4. **Swipe along the edge, and diagonally.** Up the edge from the ring gives the groups; diagonally toward the middle gives the menu on release.
5. **The page behind does not scroll or bounce** during a claimed swipe (the lab's readout says `page scroll HELD`). Watch for the whole page rubber-banding on iOS and for pull-to-refresh on Android when swiping down from near the top edge.
6. **Scrolling still works.** Start in the ring over the lab's list and swipe outward or the other way: the list scrolls, the nook does nothing (`void`), and the scroll starts without a visible hitch or a skipped first few pixels.
7. **Slow starts.** Begin a swipe very slowly, then speed up in each direction (across, up, down, outward). A swipe the nook does not claim must still scroll.
8. **Edge gestures.** Swipe in from the screen edge at the handle's corner. The system's own back gesture (Android gesture navigation, the iOS left-edge swipe) must still work, and the nook must not fight it.
9. **Landscape.** Rotate, check the ring follows the handle, and that nothing under the ring is blocked on a notched phone.
10. **Hold on the handle.** Hold until the ring fills and let go (options); hold and drag (move the nook). Both are unchanged.
11. **Outside the ring.** Swipes that start farther than the radius do nothing to the nook.
12. **With a dialog open or the nook off,** swipes from the ring scroll the page as usual.

Report what you saw per browser, and anything that felt late or lost.
