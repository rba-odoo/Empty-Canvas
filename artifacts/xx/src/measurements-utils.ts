export type MeasurementRow = {
  id: string;
  jobCode: string;
  floor: string;
  spaceName: string;
  typ: string;
  nos: string;
  length: string;
  width: string;
  height: string;
  remarks: string;
};

export type MeasurementsData = {
  headers: string[];
  rows: MeasurementRow[];
};

export function num(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function computeQty(r: MeasurementRow): {
  meterQty: number;
  meterUnit: string;
  footQty: number;
  footUnit: string;
} {
  const typ = num(r.typ) || 1;
  const nos = num(r.nos) || 1;
  const dims: number[] = [];
  if (num(r.length) > 0) dims.push(num(r.length));
  if (num(r.width) > 0) dims.push(num(r.width));
  if (num(r.height) > 0) dims.push(num(r.height));
  if (dims.length === 0) {
    const q = num(r.typ) * (num(r.nos) || 0) || num(r.nos) || num(r.typ) || 0;
    return { meterQty: q, meterUnit: "Nos", footQty: q, footUnit: "Nos" };
  }
  const product = dims.reduce((a, b) => a * b, 1);
  const meterQty = typ * nos * product;
  const meterUnit = dims.length === 1 ? "Rmt" : dims.length === 2 ? "Sqm" : "Cum";
  const conv = dims.length === 1 ? 3.28084 : dims.length === 2 ? 10.7639 : 35.3147;
  const footUnit = dims.length === 1 ? "Rft" : dims.length === 2 ? "Sft" : "Cft";
  return { meterQty, meterUnit, footQty: meterQty * conv, footUnit };
}

export function fmt(n: number): string {
  if (!n) return "";
  return n.toFixed(2);
}
