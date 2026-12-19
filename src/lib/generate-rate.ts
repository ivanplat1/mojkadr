/** Result page asks generate again on this interval while a job is queued. */
export const GENERATE_POLL_MS = 1_200;

export const GENERATE_RATE_WINDOW_MS = 10 * 60 * 1000;

/** Immediate poll plus one call every GENERATE_POLL_MS for the whole window. */
export const GENERATE_POLLS_PER_WINDOW = Math.ceil(GENERATE_RATE_WINDOW_MS / GENERATE_POLL_MS) + 1;

/**
 * Two result tabs can wait through the window, with a small reserve for refresh.
 * The old cap of 40 was below a single six-frame wait.
 */
export const GENERATE_RATE_LIMIT = GENERATE_POLLS_PER_WINDOW * 2 + 50;

/** Several visitors can wait at once. Job creation stays on its own tighter cap. */
export const GENERATE_GLOBAL_RATE_LIMIT = GENERATE_RATE_LIMIT * 8;
