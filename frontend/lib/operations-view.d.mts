import type { IncidentCase, Operations } from "@/components/operations-overview";
export function caseLabel(status: string): string;
export function filterCases(cases: IncidentCase[], query: string, filter: string): IncidentCase[];
export function median(values: (number | null | undefined)[]): number | null;
export function buildShiftHandover(handover: Operations["handover"]): string;
