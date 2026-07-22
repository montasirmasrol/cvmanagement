import { prisma } from './src/config/prisma.js';

(async () => {
  try {
    console.log('Attempting prisma.$connect()...');
    await prisma.$connect();
    console.log('Connected');
    const count = await prisma.position.count();
    console.log('Positions count:', count);
  } catch (err) {
    console.error('Prisma test error:');
    console.error(err);
    process.exitCode = 1;
  } finally {
    try {
      await prisma.$disconnect();
    } catch {}
  }
})();
