export function connectionCloseMessage(event: { code?: number; reason?: string }, stage?: string): string;
export function mediaErrorMessage(error: unknown, stage: string): string;
