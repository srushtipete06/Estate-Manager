import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}

  // Keep-alive pings hit this every few minutes; it must not query the
  // database, or a scale-to-zero database never sleeps and burns its quota.
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'estate-manager-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('db')
  async checkDb() {
    let db: 'connected' | 'error' = 'connected';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'error';
    }
    return {
      status: db === 'connected' ? 'ok' : 'degraded',
      service: 'estate-manager-api',
      db,
      timestamp: new Date().toISOString(),
    };
  }
}
