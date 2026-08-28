// Cross-platform wrapper for `vinext`: sets WRANGLER_LOG_PATH before delegating,
// since `VAR=value cmd` prefixes are not valid in cmd.exe.
import { spawnSync } from 'node:child_process';

process.env.WRANGLER_LOG_PATH ??= '.wrangler/wrangler.log';

const result = spawnSync('vinext', process.argv.slice(2), {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
