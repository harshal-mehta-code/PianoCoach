# PianoCoach

A piano coach for complete beginners. It runs in the browser on an iPhone or iPad, listens to a real
keyboard through the microphone, and decides what to practice next.

- **Today**: one Start button. Each day's plan mixes a new lesson with whatever is weak or due for review.
- **Lessons**: hand position and fingering, scales, chords, rhythm, ear training, light reading, and songs
  that grow from melody only to both hands.
- **Adapts**: waits for the right notes first, then adds tempo. It loops the bars that went wrong, slows
  down or speeds up, and brings shaky skills back sooner.
- **Private**: no account and no server. Progress and recordings stay on the device, and microphone sound
  is analyzed there and never uploaded.

## Run it

```sh
npm install
npm run dev      # local server
npm test         # music, coaching and listening tests
npm run build    # type-check and build to dist/
```

The microphone needs HTTPS or localhost.

## Change it

Ask Claude Code for the change you want. Changes merged to `main` go live automatically at
https://pianocoach-orpin.vercel.app. `CLAUDE.md` has the steps and the rules for keeping saved progress safe.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/audio` | Microphone capture, note detection, piano playback, recording |
| `src/music` | Theory, song notation, the built-in songs, MIDI file import |
| `src/coach` | Curriculum, daily plan, adaptive rules, saved progress |
| `src/ui` | Screens and lesson steps |
| `scripts/bench-detector.ts` | Measures note detection on recorded piano samples |

## Limits

- It hears which key was played, not which finger played it.
- Detection is best for single notes and simple chords, with a plain piano sound and no backing rhythm.
- Detection has been measured on simulated microphone audio, not yet on many real rooms and keyboards.

## Credits

Piano sounds: Salamander Grand Piano by Alexander Holm, CC BY 3.0. Fonts: Gabarito and Figtree, SIL OFL. Clef shapes: Bravura, SIL OFL.
