# Round Earth Lab

Test flat-Earth claims with realistic simulations, and check your own long-distance photos. Made for [Tinkerbin](https://tinkerbin.co.uk). Every view can be split down the middle, so both predictions are seen under the same conditions.

1. **Horizon:** climb from a hill to the Space Station and measure how far the horizon falls below eye level.
2. **Ship:** zoom in up to 125 times on a container ship past the horizon, with real air refraction.
3. **Sunbeams:** fly a drone round beams that seem to fan out, with a distant Sun or a nearby one.
4. **Shadows:** read a one-metre rod's noon shadow in six cities and try to make a flat Earth fit them all.
5. **Midnight Sun:** follow the Sun for 24 hours from Antarctica, London and three other places.

**Check a claim** lists twelve things people say, such as "water always finds its level". Each opens a simulation already set up to test it. Six of those are only reached this way: the photo checker, a canal seen through a telescope, a gyroscope left running for a day, southern flights, star trails and level flight.

**The photo checker** works out how much of a distant object each Earth should hide. Add your own photo, mark the top, a second known height and the waterline, and it measures what is really hidden. Photos are opened by the browser and never uploaded.

Try it at **https://tinker-bin.github.io/round-earth-lab/**

There are no questions, goals or scores. Each experiment has a table of measurements, a graph and a note on what it does and doesn't show.

```bash
npm install
npm run dev
npm test        # checks the physics against published figures
npm run build
```

Vite, TypeScript and WebGL 2 with no runtime libraries. Views are only redrawn when something changes, and detail drops on slow graphics chips.

- `src/physics.ts` has every formula, with tests in `test/`.
- `src/claims.ts` has the claims and how each one sets up its simulation.
- `src/labs/` has one file for each experiment.

MIT licence. The interface uses components from beUI by Saurabh Chauhan (MIT, see `src/beui/LICENSE`) and motion recipes from transitions.dev by Jakub Antalik. Earth images: NASA Blue Marble and Black Marble, from the MIT-licensed three-globe package. Star catalogue: d3-celestial, BSD licence. Typeface: Archivo, SIL Open Font License.
