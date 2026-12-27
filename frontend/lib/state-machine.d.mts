export type EngineState = {
  id: string;
  label: string;
  color: string;
  owner: string;
  detail: string;
  input: string;
  output: string;
  invariant: string;
};
export type EngineTransition = {
  id: string;
  from: string;
  to: string;
  label: string;
  trigger: string;
  group: string;
};
export const ENGINE_STATES: EngineState[];
export const ENGINE_TRANSITIONS: EngineTransition[];
