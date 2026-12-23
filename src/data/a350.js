import { DEG, KT } from "../sim/units.js";

// Sourced: EASA TCDS A.151 (01.07.2026) for weights; JCAB TADS for the Trent XWB-97 rating.
// Everything marked "game value" is tuned against tests/sim.test.mjs, not published by Airbus.
export const A350 = {
  name: "A350-1000",
  maxTakeoffMass: 322000,
  maxLandingMass: 236000,
  ratedThrust: 431500, // N per engine
  wingArea: 464, // m2, unverified
  span: 64.75, // m, unverified
  // Game values from here on.
  flapNames: ["0", "1", "2", "3", "FULL"],
  clMax: [1.35, 1.7, 1.98, 2.15, 2.28],
  cl0: [0.1, 0.3, 0.63, 0.68, 0.83],
  clAlpha: 5.5, // per rad
  cd0: 0.018,
  cdFlaps: [0, 0.008, 0.015, 0.035, 0.06],
  cdGear: 0.02,
  cdSpoiler: 0.07,
  inducedK: 0.044,
  vfe: [340, 255, 212, 195, 186].map((v) => v * KT),
  vle: 250 * KT,
  wingHeight: 6,
  halfTrack: 5.3,
  wheelbase: 32.5,
  engineArm: 10.5,
  yawInertia: 5e7,
  strutTravel: 0.55,
  tailStrikePitch: 10.5 * DEG,
  eye: { forward: 30, up: 6.6 },
};
