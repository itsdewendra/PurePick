import { spawn } from 'node:child_process';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

/**
 * Starts a workspace npm script with inherited stdio.
 * @param {string} workspaceName - Workspace directory name (`client` or `server`).
 * @param {string} scriptName - npm script name to run.
 * @returns {import('node:child_process').ChildProcess} Spawned child process handle.
 */
function startWorkspaceProcess(workspaceName, scriptName) {
  return spawn(npmCommand, ['--prefix', workspaceName, 'run', scriptName], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

const serverProcess = startWorkspaceProcess('server', 'dev');
const clientProcess = startWorkspaceProcess('client', 'dev');

const childProcesses = [serverProcess, clientProcess];
let isShuttingDown = false;

/**
 * Gracefully terminates both workspace processes on exit or signal.
 * @param {number} exitCode - Process exit code to propagate.
 */
function shutdownAllProcesses(exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  for (const childProcess of childProcesses) {
    if (!childProcess.killed) {
      childProcess.kill('SIGTERM');
    }
  }
  process.exit(exitCode);
}

for (const childProcess of childProcesses) {
  childProcess.on('exit', (code) => {
    if (!isShuttingDown) {
      shutdownAllProcesses(code ?? 0);
    }
  });
}

process.on('SIGINT', () => shutdownAllProcesses(0));
process.on('SIGTERM', () => shutdownAllProcesses(0));
