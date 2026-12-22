// Starts a sync every SYNC_INTERVAL_MINUTES.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from './config.js';
import { createLogger } from './logger.js';

const log = createLogger('daemon');
const minutes = config.behavior.updateIntervalMinutes;

for (;;) {
    try {
        await once(spawn(process.execPath, ['src/sync.js'], { cwd: config.projectRoot, stdio: 'inherit' }), 'exit');
    } catch (error) {
        log.error(error.message);
    }
    log.info(`Next run in ${minutes} minutes.`);
    await sleep(minutes * 60 * 1000);
}
