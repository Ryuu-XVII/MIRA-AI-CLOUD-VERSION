export const stageFloor = 0;
export const pelvisClearance = 0.22;
export const desktopSeatDrop = 0.34;

const bench = {
  x: -0.44,
  z: -0.52,
  width: 0.76,
  depth: 0.49,
  height: 0.74,
};

// Use the same top and rim for rendering, approach, and foot placement.
export const sandboxBench = {
  ...bench,
  front: bench.z + bench.depth / 2,
  sitZ: bench.z + bench.depth * 0.22,
};

const cushionThickness = 0.095;
export const sandboxBenchParts = [
  {
    center: [bench.x, bench.height - cushionThickness / 2, bench.z],
    size: [bench.width, cushionThickness, bench.depth],
  },
  ...[-1, 1].flatMap((side) => {
    const x = bench.x + side * (bench.width / 2 - 0.071);
    const height = bench.height - cushionThickness;
    return [
      { center: [x, height / 2, bench.z - bench.depth / 2 + 0.085], size: [0.087, height, 0.13] },
      { center: [x, 0.025, bench.z], size: [0.11, 0.05, bench.depth] },
    ];
  }),
];
