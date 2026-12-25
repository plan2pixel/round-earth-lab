import type { State } from "./labs/types";

export interface Claim { topic: string; says: string; test: string; answer: string; lab: string; set?: State }

// "says" is the claim in the words people use. "answer" says what the simulation measures, not what to think.
export const CLAIMS: Claim[] = [
  { topic: "Seeing far", says: "Zoom in and the ship comes back", test: "Zoom in 125 times on a ship 22 km out", lab: "ship",
    answer: "Zooming makes the ship bigger, but the hull stays missing. It's behind the water, so no lens brings it back. A boat that hasn't reached the horizon yet does come back, so try moving it closer." },
  { topic: "Seeing far", says: "You can see Chicago from 60 miles away", test: "Work out how much of the skyline should be hidden", lab: "check", set: { ex: 0, d: 91000, eye: 5, top: 442, look: 0, dusk: 1 },
    answer: "It has been photographed, but in ordinary air the whole skyline is hidden from there. The famous photo was taken on an evening when cool air over the lake bent the light. Turn up the bending to see the towers rise." },
  { topic: "Seeing far", says: "Eight inches per mile squared doesn't match what we see", test: "Compare the rule with a tower filmed from 48 km", lab: "check", set: { ex: 1 },
    answer: "The rule is the wrong one. It gives the drop from a level line at your feet and leaves out how high your eye is. Allow for that and a globe hides more than half of this tower, which is what was filmed." },
  { topic: "Seeing far", says: "The horizon always rises to eye level", test: "Measure it from an airliner with a level", lab: "horizon", set: { h: 11 },
    answer: "It looks that way because the drop is small. From an airliner it's 3.4° below eye level, about seven times the width of the Moon. A level or a theodolite app shows it." },
  { topic: "Seeing far", says: "Photos from space fake the curve", test: "See the curve through a lens of known size", lab: "horizon", set: { h: 420 },
    answer: "A wide lens does exaggerate it, so check the lens. Through a normal 50 mm lens at 420 km, the curve is about 3% of the picture's width. Switch to 24 mm and it nearly doubles, with the same Earth." },
  { topic: "Water and motion", says: "Water always finds its level", test: "Line up three markers along six miles of canal", lab: "canal",
    answer: "It does, and level follows the Earth. Three markers at the same height above still water don't line up: the middle one stands too high. It was measured on this canal in 1901." },
  { topic: "Water and motion", says: "We'd feel the Earth spinning", test: "Watch a free gyroscope for 24 hours", lab: "spin",
    answer: "One turn a day is too gentle to feel, but a good gyroscope picks it up. It drifts 15° an hour. A flat-Earth group bought one to prove there was no spin, and measured exactly that." },
  { topic: "Water and motion", says: "Planes would have to keep dipping their nose", test: "Hold altitude, then fly dead straight", lab: "plane",
    answer: "They do, by about a seventh of a degree each minute, and it happens by itself as the plane holds its height. Fly dead straight instead and you climb 1.8 km in ten minutes." },
  { topic: "Water and motion", says: "Southern flights prove the map is flat", test: "Race two planes from Sydney to Santiago", lab: "flights",
    answer: "They're the hardest routes for a flat map. Sydney to Santiago is timetabled at 12 hours 30 minutes. That fits a globe, but on the flat map the plane would have to average over 2,000 km/h." },
  { topic: "Sun and stars", says: "Sunbeams spread out, so the Sun is close", test: "Fly a drone up above the clouds and look again", lab: "beams",
    answer: "They only seem to spread, the way railway tracks do. Fly the drone up and look from the side: the beams are parallel, as they would be from a Sun very far away." },
  { topic: "Sun and stars", says: "The Sun doesn't set, it just moves too far away to see", test: "Follow London's Sun for 24 hours on both maps", lab: "sun", set: { place: 3, day: 355, utc: 21, vlat: 37, vlon: 0 },
    answer: "On the flat map the Sun never gets near the horizon, so it couldn't set. In London it would still be 16° up at midnight in December." },
  { topic: "Sun and stars", says: "All the stars circle Polaris", test: "Look south from Sydney with the shutter open", lab: "stars",
    answer: "Only in the north. From Sydney, Polaris is never above the horizon and the stars circle a different point, due south. A flat sky turning about the North Pole has no second centre." },
];
