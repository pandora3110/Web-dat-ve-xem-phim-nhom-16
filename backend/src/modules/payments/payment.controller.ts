import { BadRequestException, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { PaymentService } from './payment.service';

@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('vnpay/create/:bookingId')
  createPayment(@Param('bookingId', ParseIntPipe) bookingId: number, @Req() req: any) {
    const userId = Number(req.user?.id);
    if (!Number.isSafeInteger(userId) || userId < 1) throw new BadRequestException('Tài khoản không hợp lệ');
    const forwarded = req.headers['x-forwarded-for'];
    const ip = Array.isArray(forwarded)
      ? String(forwarded[0] ?? '').trim()
      : String(forwarded ?? '').split(',')[0]?.trim() ?? '';
    return this.paymentService.createVnpayUrl(bookingId, userId, ip || req.socket?.remoteAddress || '127.0.0.1');
  }

  // VNPay browser redirect: verify signature and return persisted status only.
  @Public()
  @Get('vnpay/return')
  verifyReturn(@Query() query: Record<string, string>) {
    return this.paymentService.verifyVnpayReturn(query);
  }

  // VNPay server-to-server notification: this is the authoritative status update.
  @Public()
  @Get('vnpay/ipn')
  handleIpn(@Query() query: Record<string, string>) {
    return this.paymentService.handleVnpayIpn(query);
  }
}
