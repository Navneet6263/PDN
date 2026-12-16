// Standard Indian women's sizing as body measurements, in inches. Garment
// measurements run a little larger to allow ease; between two sizes, the
// larger one gives a more relaxed fit.
export type SizeRow = {
  size: string;
  bust: number;
  waist: number;
  hip: number;
};

export const apparelChart: SizeRow[] = [
  { size: "XS", bust: 32, waist: 26, hip: 35 },
  { size: "S", bust: 34, waist: 28, hip: 37 },
  { size: "M", bust: 36, waist: 30, hip: 39 },
  { size: "L", bust: 38, waist: 32, hip: 41 },
  { size: "XL", bust: 40, waist: 34, hip: 43 },
  { size: "XXL", bust: 42, waist: 36, hip: 45 },
];

export const measurePoints = [
  ["bust", "Bust", "Around the fullest part of your bust, tape level."],
  ["waist", "Waist", "Around your natural waist, the narrowest part."],
  ["hip", "Hip", "Around the fullest part of your hips, feet together."],
] as const;

export type Unit = "in" | "cm";
export const measure = (inches: number, unit: Unit) =>
  unit === "in" ? `${inches}″` : `${Math.round(inches * 2.54)} cm`;

// The chart rows for the sizes a product is sold in; null for free-size,
// one-size or anything not on the chart.
export function sizeChartFor(sizes: string[]) {
  const rows = apparelChart.filter((r) => sizes.includes(r.size));
  return rows.length ? rows : null;
}

export const fitSummary = (row: SizeRow) =>
  `Fits bust ${row.bust}″ · waist ${row.waist}″ · hip ${row.hip}″`;
