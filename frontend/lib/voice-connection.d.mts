export type CallProblem =
  | "mic_blocked"
  | "mic_missing"
  | "mic_busy"
  | "insecure"
  | "offline"
  | "busy"
  | "not_ready"
  | "time_limit"
  | "visitor_limit"
  | "daily_limit"
  | "caller"
  | "dropped"
  | "retry";
export function cleanPhone(value: string): string | null;
export function mediaProblem(error: unknown): CallProblem;
export function callProblem(code?: string): CallProblem;
