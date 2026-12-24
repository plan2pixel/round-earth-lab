# Round Earth Lab

Six realistic simulations that test a round Earth against a flat one, made for [Tinkerbin](https://tinkerbin.co.uk). Every view can be split down the middle, so both predictions are seen under the same conditions.

1. **Horizon:** climb from a hill to the Space Station and measure how far the horizon falls below eye level.
2. **Ship:** zoom in up to 125 times on a container ship past the horizon, with real air refraction.
3. **Sunbeams:** fly a drone round beams that seem to fan out, with a distant Sun or a nearby one.
4. **Shadows:** read a one-metre rod's noon shadow in six cities and try to make a flat Earth fit them all.
5. **Eclipse:** measure the Earth from its shadow in the lunar eclipse of 14 March 2025.
6. **Midnight Sun:** follow the Sun for 24 hours from Antarctica, London and three other places.

There are no questions, goals or scores. Each experiment has a table of measurements, a graph and a note on what it does and doesn't show.

```bash
npm install
npm run dev
npm test        # checks the physics against published figures
npm run build
```

Vite, TypeScript and WebGL 2 with no runtime libraries. Views are only redrawn when something changes, and detail drops on slow graphics chips.

- `src/physics.ts` has every formula, with tests in `test/`.
- `src/labs/` has one file for each experiment.

MIT licence. Earth images: NASA Blue Marble and Black Marble, from the MIT-licensed three-globe package. Moon: Clementine 750 nm mosaic, NASA/USGS, public domain. Typeface: Archivo, SIL Open Font License.
