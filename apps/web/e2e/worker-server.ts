import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('../../..', import.meta.url));
const workerEntry = fileURLToPath(new URL('../../worker/src/worker.ts', import.meta.url));
const healthPort = Number(process.env.MORPHISM_E2E_WORKER_HEALTH_PORT ?? 4500);

let workerReady = false;
let stopping = false;

const worker = spawn(process.execPath, ['--import', 'tsx', workerEntry], {
  cwd: repositoryRoot,
  env: process.env,
  stdio: ['ignore', 'pipe', 'pipe'],
});

worker.stdout.on('data', (chunk: Buffer) => {
  const output = chunk.toString();
  process.stdout.write(output);
  if (output.includes('Morphism worker ready')) workerReady = true;
});
worker.stderr.on('data', (chunk: Buffer) => process.stderr.write(chunk));

const healthServer = createServer((request, response) => {
  if (request.url === '/health' && workerReady && worker.exitCode === null) {
    response.writeHead(200, { 'content-type': 'text/plain' });
    response.end('ready');
    return;
  }
  response.writeHead(request.url === '/health' ? 503 : 404, { 'content-type': 'text/plain' });
  response.end(workerReady ? 'not found' : 'starting');
});

healthServer.listen(healthPort, '127.0.0.1');

function stop(exitCode: number) {
  if (stopping) return;
  stopping = true;
  healthServer.close(() => {
    if (worker.exitCode === null) worker.kill('SIGTERM');
    process.exit(exitCode);
  });
}

worker.once('exit', (code) => {
  if (!stopping) stop(code ?? 1);
});
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
