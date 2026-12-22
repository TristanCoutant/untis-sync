const MAX_RETRIES = 5;
const LIMIT_REASONS = ['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded'];

// Tries again when Google says there were too many requests.
export async function withRetry(operation, label, log) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (!isRateLimit(error) || attempt >= MAX_RETRIES) throw error;
            const delay = Math.min(1000 * 2 ** attempt, 10000) + Math.floor(Math.random() * 300);
            log.warn(`Google: rate limited during ${label}; retrying in ${delay}ms`);
            await new Promise((r) => setTimeout(r, delay));
        }
    }
}

function isRateLimit(error) {
    if (error?.code !== 403 && error?.code !== 429) return false;
    if (error.errors?.length) return error.errors.some((e) => LIMIT_REASONS.includes(e.reason));
    return /rate limit|quota/i.test(error.message);
}
