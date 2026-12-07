import app from './app.js';
import { pool } from './db/pool.js';
import { startPaymentExpiryJob } from './services/paymentExpiryService.js';

const port = Number(process.env.PORT || 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port');
}

const server = app.listen(port, () => {
  console.log(`API listening on port ${port}`);
  startPaymentExpiryJob();
});

function shutDown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
