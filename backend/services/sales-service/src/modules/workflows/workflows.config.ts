export const workflowsEnabled = () => process.env.WORKFLOWS_ENABLED === 'true';

const intFromEnv = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

export const outboxPollMs = () => intFromEnv('OUTBOX_POLL_MS', 5_000);
export const deadlinePollMs = () => intFromEnv('DEADLINE_POLL_MS', 30_000);
export const LEASE_MS = 60_000;
export const BATCH_SIZE = 20;
export const REQUEST_TIMEOUT_MS = 10_000;
