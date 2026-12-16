import http from 'http';
import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { initSocketServer } from './sockets/socketServer';

const httpServer = http.createServer(app);
initSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  logger.info(`UdyogMitra backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
