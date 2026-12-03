export const BOARD_SIZE = 320;
export const COIN_RADIUS = 8;
export const STRIKER_RADIUS = 12;
export const POCKET_RADIUS = 19;

export type CoinColor = "white" | "black" | "queen";
export type Coin = {
  id: number;
  color: CoinColor;
  x: number;
  y: number;
  pocketed: boolean;
};
export type Striker = { x: number; y: number };
export type CarromState = {
  coins: Coin[];
  striker: Striker;
  scores: { white: number; black: number };
  currentTurn: "white" | "black";
  status: "playing" | "finished";
  winner?: "white" | "black";
};

export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

export const getPocketPositions = () => [
  { x: 17, y: 17 }, { x: 303, y: 17 },
  { x: 17, y: 303 }, { x: 303, y: 303 },
];

export function createInitialState(): CarromState {
  const coins: Coin[] = [{ id: 1, color: "queen", x: 160, y: 160, pocketed: false }];
  let id = 2;
  // Two alternating rings around the queen: 9 white + 9 black.
  const positions: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    positions.push([160 + Math.cos(a) * 19, 160 + Math.sin(a) * 19]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    positions.push([160 + Math.cos(a) * 37, 160 + Math.sin(a) * 37]);
  }
  positions.forEach(([x, y], i) => {
    coins.push({
      id: id++,
      color: i % 2 === 0 ? "white" : "black",
      x, y, pocketed: false,
    });
  });
  return {
    coins,
    striker: { x: 160, y: 285 },
    scores: { white: 0, black: 0 },
    currentTurn: "white",
    status: "playing",
  };
}
