import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { loadUserById, verifySessionToken } from './server/auth.ts';
import { db, initializeDatabase } from './server/db.ts';
import { adminRouter } from './server/routes/admin.ts';
import { authRouter } from './server/routes/auth.ts';
import { productsRouter } from './server/routes/products.ts';
import { socialRouter } from './server/routes/social.ts';
import { seedInitialData } from './server/seed.ts';

async function startServer() {
  initializeDatabase();
  seedInitialData();

  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, Boolean(origin) || true),
      credentials: true,
    },
  });

  app.set('io', io);
  app.set('trust proxy', 1);

  // Socket.IO authentication & room management
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      next(new Error('Unauthorized socket connection'));
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      next(new Error('Invalid session token'));
      return;
    }
    const user = loadUserById(payload.uid);
    if (!user || user.accountStatus === 'suspended') {
      next(new Error('Account inactive or suspended'));
      return;
    }
    (socket as any).user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = (socket as any).user;
    socket.join(`user:${user.id}`);

    socket.on('conversation:join', (conversationId: string) => {
      if (typeof conversationId !== 'string') return;
      const conv = db
        .prepare(`SELECT id FROM conversations WHERE id = ? AND (buyerId = ? OR sellerId = ?)`)
        .get(conversationId, user.id, user.id);
      if (conv) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on('conversation:leave', (conversationId: string) => {
      if (typeof conversationId === 'string') {
        socket.leave(`conv:${conversationId}`);
      }
    });
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve uploaded product images safely
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir, { fallthrough: false }));

  // REST API routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'UIT CampusMart' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', productsRouter);
  app.use('/api', socialRouter);
  app.use('/api/admin', adminRouter);

  // Frontend middleware / static dist
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Global error fallback
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error' });
  });

  const PORT = Number(process.env.PORT || 3000);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UIT CampusMart server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UIT CampusMart server:', err);
  process.exit(1);
});
