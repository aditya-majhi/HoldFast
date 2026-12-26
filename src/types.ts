export type Overview = { destinations: any[]; counts: any; recent: any[]; incidents: any[]; retrySchedule: number[] };
export type Action = (ids: string[]) => Promise<void>;
