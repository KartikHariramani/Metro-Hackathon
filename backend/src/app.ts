import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { isSupabaseConfigured } from './config/supabase';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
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

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/health', (_req, res) => {
  res.json({
    success: true,
    message: 'UdyogMitra Supabase API healthy',
    data: {
      service: 'udyogmitra-backend',
      database: 'supabase-postgresql',
      supabaseConfigured: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
    },
  });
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
app.use('/api/v1/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
