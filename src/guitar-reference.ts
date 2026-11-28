// Front-view dimensions in millimetres, referenced to the soundhole centre.
// Francisco Ortega's dimensioned drawings of the 1933 Santos Hernández flamenco guitar.
export const soundholeRadius = 43;
export const rosetteOuterRadius = 64;
export const rosetteInnerRadius = 45;
export const bridgeWidth = 183;
export const bridgeDepth = 27;
export const saddleY = -177;
export const scaleLength = 650;
export const nutY = saddleY + scaleLength;
export const neckEndY = 30;
export const neckEndWidth = 66;
export const nutWidth = 50.3;
export const saddleStringSpread = 58.4;
export const nutStringSpread = 41;

// Half-outline read from the soundboard plan, with the labelled bout and waist widths.
export const bodyProfile: [halfWidth: number, y: number][] = [
  [0, 148], [40, 147.7], [55, 146], [63, 144], [84, 137.5],
  [103, 125.5], [118, 109.5], [130, 89.5], [137, 53], [132.5, 17],
  [126.5, 0], [117.5, -32], [120.5, -52], [128, -71], [152, -103],
  [163, -123], [172, -143], [178, -163], [181.5, -183], [181.5, -204],
  [180.5, -224], [176, -244], [168, -264], [155, -284], [135, -304],
  [102, -324], [76, -331], [45, -335], [0, -337],
];

export const opening = 0.56;
export const millimetre = opening / soundholeRadius;
