export type MachineGuide = { task: string; steps: string; from_notes: boolean; checked: boolean };
export type MachineDetails = {
  model: string;
  about: string;
  other_names: string[];
  problems: string[];
  questions: string[];
  guides: MachineGuide[];
};
/** A machine nobody has described yet has no detail fields at all. */
export type Machine = { asset_id: string; name: string; location: string; details?: Partial<MachineDetails> };
export type MachineField = "asset_id" | "name" | "location" | "model" | "about";
export type MachineLayout = { hasHeadings: boolean; columns: Record<MachineField, number> };
export type MachineRow = Machine & { known: boolean };
export type MachineProblem = { line: number; id: string; reason: string };
export function parseTable(text: string): string[][];
export function parseWorkbook(buffer: ArrayBuffer): Promise<string[][]>;
export function readMachineFile(file: File): Promise<string[][]>;
export function guessColumns(rows: string[][]): MachineLayout;
export function readMachines(
  rows: string[][],
  layout: MachineLayout,
  existing?: Machine[],
): { machines: MachineRow[]; problems: MachineProblem[] };
export function machinesToCsv(machines: Machine[]): string;
