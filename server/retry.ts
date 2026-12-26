export const demoRetrySchedule = [3, 6, 12] as const;
export const productionRetrySchedule = [30, 120, 300, 900, 1800, 3600] as const;

export function getRetrySchedule() {
  const configured = process.env.RETRY_SCHEDULE_SECONDS?.split(",").map(value => Number(value.trim())).filter(value => Number.isFinite(value) && value >= 0);
  if (configured?.length) return configured;
  return process.env.RETRY_PROFILE === "production" ? [...productionRetrySchedule] : [...demoRetrySchedule];
}

export function retryDelay(retryNumber: number, schedule: readonly number[]) {
  return schedule[Math.min(Math.max(retryNumber, 0), schedule.length - 1)];
}
