import dotenv from 'dotenv';
dotenv.config({ path: './.env' });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

(async () => {
  try {
    console.log('DATABASE_URL:', process.env.DATABASE_URL ? '[REDACTED]' : 'not set');
    console.log('Attempting prisma.$connect()...');
    await prisma.$connect();
    console.log('Prisma connected');
    const count = await prisma.position.count();
    console.log('Positions count:', count);
  } catch (err) {
    console.error('Prisma connection error:');
    console.error(err);
    process.exitCode = 1;
  } finally {
    try {
      await prisma.$disconnect();
    } catch {}
  }
})();
