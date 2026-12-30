import {createServer} from 'node:http';
import {DEFAULT_ASSUMPTIONS} from '../core/assumptions';
import {createApiHandler} from './api';

const DEFAULT_PORT = 8787;

function portFromEnv(value: string | undefined): number {
  const port = Number(value ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(
      `PORT must be a whole number from 0 to 65535, got ${value}.`,
    );
  }
  return port;
}

const port = portFromEnv(process.env.PORT);
const handler = createApiHandler({assumptions: DEFAULT_ASSUMPTIONS});
createServer((req, res) => void handler(req, res)).listen(port, () => {
  console.log(`AI capacity planner API on http://localhost:${port}`);
});
