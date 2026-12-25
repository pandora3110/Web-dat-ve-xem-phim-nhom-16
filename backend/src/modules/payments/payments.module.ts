import { Module } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { GatewayModule } from '../../gateways/gateway.module';
import { BookingsModule } from '../bookings/bookings.module';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';

@Module({
  imports: [BookingsModule, GatewayModule],
  controllers: [PaymentController],
  providers: [PaymentService, PrismaService],
})
export class PaymentsModule {}
