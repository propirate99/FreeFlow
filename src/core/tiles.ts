export const tileOf = (lat: number, lng: number): readonly [number, number] => [
  Math.floor(lat * 100),
  Math.floor(lng * 100),
];

export const tileKey = (x: number, y: number): string => `${x}_${y}`;

/**
 * Returns the user's ~1.1 km tile plus its 8 surrounding neighbour tile keys.
 */
export const neighbourKeys = (lat: number, lng: number): string[] => {
  const [x, y] = tileOf(lat, lng);
  const out: string[] = [];
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      out.push(tileKey(x + dx, y + dy));
    }
  }
  return out;
};

/**
 * Round coordinates to 3 decimals (~100 m) for DPDP location privacy.
 */
export const coarse = (v: number): number => Math.round(v * 1000) / 1000;
