// Length, width, true heading and elevation: OurAirports runways.csv (2026-12-23).
// Magnetic headings: true heading plus approximate westerly variation (8 W Tokyo, 2 W Hanoi).
export const RUNWAYS = {
  HND34L: { id: "HND34L", airport: "HND", name: "Haneda", number: "34", side: "L", length: 3000, width: 60, headingTrue: 330, headingMag: 338, elevationFt: 18 },
  HAN11R: { id: "HAN11R", airport: "HAN", name: "Nội Bài", number: "11", side: "R", length: 3800, width: 45, headingTrue: 107, headingMag: 109, elevationFt: 38 },
};
/** Where the 3 degree glide path meets the ground: 50 ft over the threshold. */
export const AIM_X = 291;
