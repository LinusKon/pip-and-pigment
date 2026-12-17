# Pip & Pigment

[![Pip the axolotl runs along a ribbon of yellow paint toward a giant spiral.](public/cover.jpg)](https://linuskon.github.io/pip-and-pigment/)

**[Play in your browser](https://linuskon.github.io/pip-and-pigment/)** · Desktop and mobile · WebGL 2

Pip is an axolotl with a shell blaster and a very long way to go. Run through 14 worlds of wet paint, follow the crystals and get out of the way when the giant hand comes down.

The scenery loops every 2,080 metres. The obstacles keep coming and Pip gets faster. Distance sets your record. Your three best distances stay in your browser.

## How to play

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← / → or A / D | Drag left or right |
| Jump | Space, ↑ or W | Tap, swipe up or press the jump button |
| Blast | E | Tap the blaster |
| Pause | P or Esc | Tap pause |
| Restart | R | Tap restart |

Jump over red ridges. Blast the purple puffs and flying gliders. Gold shields block paint, so dodge them instead.

## How the paint works

I built Pip & Pigment with Astra 6.3, Three.js, GLSL and Web Audio. The game loads no 3D models, texture files or sound samples. The illustration above is the link preview.

- **Footprints.** Each boot presses a hollow into the road and pushes up a rim of paint. The shader uses the slope of that rim to bend the reflection. Start in [`pressure.js`](src/pressure.js) and [`wake.js`](src/wake.js).
- **Moving colour.** Neighbouring swirls turn in opposite directions. Even before Pip starts running, you can watch the colours fold into each other. See [`pass.js`](src/pass.js) and [`currents.js`](src/currents.js).
- **The sprint.** Pip's stride follows distance travelled. The landing pose blends back into the next step instead of restarting the run cycle. See [`gait.js`](src/gait.js) and [`duo.js`](src/duo.js).
- **Sound.** The crystals share a scale with the electric piano in the 78 BPM lo-fi beat. Web Audio synthesizes the instruments, wet footfalls and blaster shots. The speaker button mutes both music and effects. See [`music.js`](src/music.js) and [`sound.js`](src/sound.js).

## Run locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/LinusKon/pip-and-pigment.git
cd pip-and-pigment
npm ci
npm run dev
```

Open the local URL printed by Vite. To explore the course without playing, append `?studio=280` to that URL. You'll start inside The Vortex and can drag the slider through all 14 worlds. Studio mode is only available on the development server.

Run `npm test` to check the game rules and `npm run build` to create the static site in `dist/`.

## Credits

Huge thanks to [Gökay Aydoğan](https://github.com/gokayfem) for [GLSL Studies](https://github.com/gokayfem/glsl-studies). His studies of combed marbling and soap films inspired the swirling pigments and the shifting colours on the paint ribbons.

## License

The [MIT License](LICENSE) covers the entire game, including the source code, shaders, music, sound effects, artwork, cover and logo.

[Three.js](https://threejs.org/) is also MIT-licensed. See the [third-party notices](public/third-party-licenses.txt).
