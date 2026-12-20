# Credits

| File | Source | License |
|---|---|---|
| `sfx/kick`, `snare`, `crash`, `glass-1`–`3`, `glass-break`, `bell`, `metal-hit`, `thud`, `knock` (`.ogg`) | [Impact Sounds](https://kenney.nl/assets/impact-sounds) by Kenney (impactSoft_heavy_000, impactWood_medium_000, impactPlate_medium_000, impactGlass_light_000–002, impactGlass_heavy_001, impactBell_heavy_002, impactMetal_heavy_001, impactPunch_heavy_000, impactWood_light_000) | CC0 |
| `sfx/shaker`, `chip-1`, `chip-2`, `chips-stack`, `chips-handle`, `card` (`.ogg`) | [Casino Audio](https://kenney.nl/assets/casino-audio) by Kenney (dice-shake-1, chip-lay-1, chip-lay-2, chips-stack-2, chips-handle-1, card-place-1) | CC0 |
| `sfx/swish-1`, `swish-2` (`.ogg`) | [RPG Audio](https://kenney.nl/assets/rpg-audio) by Kenney (cloth2, cloth4) | CC0 |
| `fonts/chakra-petch-600.woff2`, `fonts/chakra-petch-700.woff2` | Chakra Petch by Cadson Demak, via @fontsource/chakra-petch | SIL Open Font License 1.1 |

The sound files were changed from Kenney's originals: the silence before each hit trimmed, mixed to mono at 48 kHz, peak-normalised to −1 dBFS, the tail faded, and encoded as Opus at 64 kb/s.

Everything else (ship, gates, asteroids, backdrop, cover and hero) is drawn in code in `art.js`; the music's instruments (plucked strings, vibraphone, pads) are modelled in code in `voices.js`.
