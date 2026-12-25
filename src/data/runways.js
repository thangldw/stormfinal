// Length, width, true heading and elevation: OurAirports runways.csv (2026-12-23).
// Magnetic headings: true heading plus approximate westerly variation (8 W Tokyo, 2 W Hanoi, 1 W Da Nang).
// 35R: OurAirports length and heading, threshold where OpenStreetMap draws it.
export const RUNWAYS = {
  HND34L: { id: "HND34L", airport: "HND", name: "Haneda", number: "34", side: "L", length: 3000, width: 60, headingTrue: 330, headingMag: 338, elevationFt: 18, departureTurn: 45 },
  HAN11R: { id: "HAN11R", airport: "HAN", name: "Nội Bài", number: "11", side: "R", length: 3800, width: 45, headingTrue: 107, headingMag: 109, elevationFt: 38, departureTurn: 45 },
  DAD35R: { id: "DAD35R", airport: "DAD", name: "Đà Nẵng", number: "35", side: "R", length: 3500, width: 45, headingTrue: 352, headingMag: 353, elevationFt: 30, departureTurn: -45 },
};
// departureTurn: heading change after takeoff in degrees, right positive. A simple training turn, not a published departure.
/** Where the 3 degree glide path meets the ground: 50 ft over the threshold. */
export const AIM_X = 291;
