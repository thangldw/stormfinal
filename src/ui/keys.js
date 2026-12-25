// What to press for each prompt, by device. On touch screens the matching button lights up instead.
export const KEY = {
  gearDown: "G", flaps3: "F", flapsFull: "F", armSpoiler: "B", followBars: "← ↑ ↓ →", slow: "S", fast: "W", flareIdle: "↑ + S", flareHold: "↑", idle: "S", reverse: "R", brake: "Space", keepCentre: "← →",
  goAround: "T", sentAround: "T", holdHeading: "↑ ↓", goAroundPitch: "↑", setThrust: "W", rotate: "↑", holdPitch: "↑", gearUp: "G", flapsUp: "V", climbThrust: "S", reject: "S + Space + R", engineOutGround: "← →", windshear: "T", escape: "↑", turnRight: "→", turnLeft: "←", legRight: "→", legLeft: "←", climbPattern: "↑", holdDownwind: "↑ ↓", holdBase: "↑ ↓", rollOut: "← →",
};
export const PAD = {
  gearDown: "Y", flaps3: "D-pad →", flapsFull: "D-pad →", armSpoiler: "X", followBars: "L", slow: "LT", fast: "RT", flareIdle: "L + LT", flareHold: "L", idle: "LT", reverse: "A", brake: "B", keepCentre: "L",
  goAround: "R3", sentAround: "R3", holdHeading: "L", goAroundPitch: "L", setThrust: "RT", rotate: "L", holdPitch: "L", gearUp: "Y", flapsUp: "D-pad ←", climbThrust: "LT", reject: "LT + B + A", engineOutGround: "L", windshear: "R3", escape: "L", turnRight: "L", legRight: "L", legLeft: "L", climbPattern: "L", holdDownwind: "L", holdBase: "L", turnLeft: "L", rollOut: "L",
};
export const TOUCH = {
  gearDown: ["gear"], flaps3: ["flapsDown"], flapsFull: ["flapsDown"], armSpoiler: ["spoiler"], followBars: ["stick"], slow: ["lever"], fast: ["lever"], flareIdle: ["stick", "lever"], flareHold: ["stick"], idle: ["lever"], reverse: ["reverse"], brake: ["brake"], keepCentre: ["stick"],
  goAround: ["toga"], sentAround: ["toga"], holdHeading: ["stick"], goAroundPitch: ["stick"], setThrust: ["lever"], rotate: ["stick"], holdPitch: ["stick"], gearUp: ["gear"], flapsUp: ["flapsUp"], climbThrust: ["lever"], reject: ["lever", "brake", "reverse"], engineOutGround: ["stick"], windshear: ["toga"], escape: ["stick"], turnRight: ["stick"], legRight: ["stick"], legLeft: ["stick"], climbPattern: ["stick"], holdDownwind: ["stick"], holdBase: ["stick"], turnLeft: ["stick"], rollOut: ["stick"],
};
