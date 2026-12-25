import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class RedisSubscriber implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisSubscriber.name);
  private readonly sub = new Redis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6380),
    lazyConnect: true,
  });

  onModuleInit() {
    this.sub.on('error', error => this.logger.error(error.message));
    this.sub.on('pmessage', (pattern, channel, message) => {
      this.logger.debug(`Expired key: ${message}`);
    });
    // Subscribe only after the initial INFO ready check has completed.
    // ioredis restores subscriptions on reconnect.
    this.sub.once('ready', () => {
      void this.sub.psubscribe('__keyevent@0__:expired')
        .catch(error => this.logger.error(`Subscribe failed: ${error.message}`));
    });
    void this.sub.connect().catch(error => this.logger.error(`Connect failed: ${error.message}`));
  }

  onModuleDestroy() {
    this.sub.disconnect();
  }
}
