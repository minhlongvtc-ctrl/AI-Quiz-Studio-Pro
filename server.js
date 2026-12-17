const { startServer } = require('./server/index');

startServer().catch((err) => {
  console.error('[Startup Fatal] Không thể khởi động máy chủ PostgreSQL:', err?.message || err);
  process.exit(1);
});
