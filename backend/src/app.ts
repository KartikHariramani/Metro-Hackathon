import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { env } from './config/env';
import { isSupabaseConfigured } from './config/supabase';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requireAuth } from './middleware/auth';
import { uploadsStaticPath } from './middleware/upload';
import authRoutes from './routes/v1/auth.routes';
import usersRoutes from './routes/v1/users.routes';
import organisationsRoutes from './routes/v1/organisations.routes';
import inventoryRoutes from './routes/v1/inventory.routes';
import partsRoutes from './routes/v1/parts.routes';
import partRequestsRoutes from './routes/v1/partRequests.routes';
import quotationsRoutes from './routes/v1/quotations.routes';
import ordersRoutes from './routes/v1/orders.routes';
import driversRoutes from './routes/v1/drivers.routes';
import driverRoutesRoutes from './routes/v1/driverRoutes.routes';
import deliveriesRoutes from './routes/v1/deliveries.routes';
import notificationsRoutes from './routes/v1/notifications.routes';
import adminRoutes from './routes/v1/admin.routes';
import sosRoutes from './routes/v1/sos.routes';
import registerScansRoutes from './routes/v1/registerScans.routes';
import borrowLoansRoutes from './routes/v1/borrowLoans.routes';
import corridorRelayRoutes from './routes/v1/corridorRelay.routes';
import referralsRoutes from './routes/v1/referrals.routes';
import disputesRoutes from './routes/v1/disputes.routes';
import reviewsRoutes from './routes/v1/reviews.routes';

const app = express();

const allowedOrigins = env.CLIENT_ORIGIN.split(',').map((s) => s.trim());
if (env.NODE_ENV !== 'production') {
  for (const devOrigin of ['http://localhost:5173', 'http://localhost:5174']) {
    if (!allowedOrigins.includes(devOrigin)) allowedOrigins.push(devOrigin);
  }
}

app.use(helmet());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.use(uploadsStaticPath, requireAuth, express.static(path.join(process.cwd(), 'uploads')));

const healthPayload = () => ({
  success: true,
  message: 'UdyogMitra Supabase API healthy',
  data: {
    status: 'healthy',
    service: 'udyogmitra-backend',
    environment: env.NODE_ENV,
    database: 'supabase-postgresql',
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  },
});

app.get('/health', (_req, res) => {
  res.json(healthPayload());
});

app.get('/api/v1/health', (_req, res) => {
  res.json(healthPayload());
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/organisations', organisationsRoutes);
app.use('/api/v1/supplier/listings', inventoryRoutes);
app.use('/api/v1/parts', partsRoutes);
app.use('/api/v1/part-requests', partRequestsRoutes);
app.use('/api/v1', quotationsRoutes);
app.use('/api/v1/orders', ordersRoutes);
app.use('/api/v1/drivers', driversRoutes);
app.use('/api/v1/driver-routes', driverRoutesRoutes);
app.use('/api/v1/deliveries', deliveriesRoutes);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1/sos', sosRoutes);
app.use('/api/v1/register-scans', registerScansRoutes);
app.use('/api/v1/borrow', borrowLoansRoutes);
app.use('/api/v1/corridor', corridorRelayRoutes);
app.use('/api/v1/referrals', referralsRoutes);
app.use('/api/v1/disputes', disputesRoutes);
app.use('/api/v1/reviews', reviewsRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
