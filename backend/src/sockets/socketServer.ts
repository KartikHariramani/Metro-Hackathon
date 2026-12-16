import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { supabaseAdmin } from '../config/supabase';
import { logger } from '../config/logger';

let ioInstance: SocketIOServer | null = null;

export function initSocketServer(httpServer: http.Server): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace('Bearer ', '') ?? '');
      if (!token) return next(new Error('Authentication required'));

      const { data: authData, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !authData?.user) return next(new Error('Invalid token'));

      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('id, role, organisation_id')
        .eq('id', authData.user.id)
        .single();

      if (!profile) return next(new Error('Profile not found'));
      socket.data.userId = profile.id;
      socket.data.organisationId = profile.organisation_id;
      next();
    } catch {
      next(new Error('Socket authentication error'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { userId, organisationId } = socket.data as {
      userId: string;
      organisationId: string | null;
    };
    socket.join(`user:${userId}`);
    if (organisationId) socket.join(`org:${organisationId}`);

    socket.on('order:join', (orderId: string) => {
      if (typeof orderId === 'string' && orderId.length > 0) socket.join(`order:${orderId}`);
    });

    socket.on('disconnect', () => {
      logger.debug(`Socket disconnected: ${userId}`);
    });
  });

  return ioInstance;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToOrg(orgId: string, event: string, payload: unknown): void {
  ioInstance?.to(`org:${orgId}`).emit(event, payload);
}

export function emitToOrder(orderId: string, event: string, payload: unknown): void {
  ioInstance?.to(`order:${orderId}`).emit(event, payload);
}
