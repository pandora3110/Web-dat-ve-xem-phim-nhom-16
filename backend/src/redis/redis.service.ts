import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;

  onModuleInit() {
    this.client = new Redis({
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: Number(process.env.REDIS_PORT ?? 6380),
    });
    this.client.on('error', error => this.logger.error(error.message));
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }

  // ✅ set thường
  async set(key: string, value: any, ttl: number) {
    return this.client.set(key, value, 'EX', ttl);
  }

  // ✅ set NX (dùng cho lock)
  async setNX(key: string, value: any, ttl: number) {
    return this.client.set(key, value, 'EX', ttl, 'NX');
  }

  async get(key: string) {
    return this.client.get(key);
  }

  async del(key: string) {
    return this.client.del(key);
  }

  async keys(pattern: string) {
    return this.client.keys(pattern);
  }
}
