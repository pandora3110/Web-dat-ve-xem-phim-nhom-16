import { Injectable, OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class RedisSubscriber implements OnModuleInit {
  private sub = new Redis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6380),
  });

  onModuleInit() {
    // subscribe event expire
    this.sub.psubscribe('__keyevent@0__:expired');

    this.sub.on('pmessage', (pattern, channel, message) => {
      console.log('EXPIRED:', message);
    });
  }
}
