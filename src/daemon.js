import { config } from './config.js';
import { createLogger } from './logger.js';

const log = createLogger('daemon');

async function runOnce() {
    const { spawn } = await import('node:child_process');
    const child = spawn(process.execPath, ['src/sync.js'], {
        cwd: config.projectRoot,
        stdio: 'inherit'
    });
    await new Promise((resolve) => child.on('exit', resolve));
}

async function main() {
    const intervalMs = config.behavior.updateIntervalMinutes * 60 * 1000;
    log.info(`Daemon started; syncing every ${config.behavior.updateIntervalMinutes} minutes.`);

    for (;;) {
        try {
            await runOnce();
        } catch (error) {
            log.error(error.stack || error.message);
        }
        log.info(`Next run in ${config.behavior.updateIntervalMinutes} minutes.`);
        await new Promise((r) => setTimeout(r, intervalMs));
    }
}

main().catch((error) => {
    log.error(error.stack || error.message);
    process.exit(1);
});
