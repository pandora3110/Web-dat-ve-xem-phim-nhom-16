import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual, randomBytes } from 'crypto';
import { BookingStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { BookingService } from '../bookings/services/booking.service';
import { SeatLockService } from '../bookings/services/seat-lock.service';
import { BookingGateway } from '../../gateways/booking.gateway';

type VnpayParams = Record<string, string>;

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingService,
    private readonly seatLocks: SeatLockService,
    private readonly gateway: BookingGateway,
  ) {}

  private config() {
    const tmnCode = process.env.VNP_TMN_CODE;
    const secret = process.env.VNP_HASH_SECRET;
    const url = process.env.VNP_URL;
    const returnUrl = process.env.VNP_RETURN_URL;
    if (!tmnCode || !secret || !url || !returnUrl) {
      throw new ServiceUnavailableException('Chưa cấu hình đầy đủ VNPay (VNP_TMN_CODE, VNP_HASH_SECRET, VNP_URL, VNP_RETURN_URL)');
    }
    return { tmnCode, secret, url, returnUrl };
  }

  private canonical(params: VnpayParams) {
    return Object.keys(params).filter(key => params[key] !== '' && params[key] !== undefined)
      .sort()
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(params[key] ?? '').replace(/%20/g, '+')}`)
      .join('&');
  }

  private validSignature(query: Record<string, unknown>) {
    const params: VnpayParams = {};
    for (const [key, value] of Object.entries(query)) {
      if (key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') continue;
      if (typeof value !== 'string') return null;
      params[key] = value;
    }
    const hash = query.vnp_SecureHash;
    if (typeof hash !== 'string' || !/^[a-f\d]{128}$/i.test(hash)) return null;
    const { secret } = this.config();
    const expected = createHmac('sha512', secret).update(this.canonical(params), 'utf8').digest();
    const received = Buffer.from(hash, 'hex');
    return expected.length === received.length && timingSafeEqual(expected, received) ? params : null;
  }

  private vnDate(date: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).reduce<Record<string, string>>((out, part) => {
      if (part.type !== 'literal') out[part.type] = part.value;
      return out;
    }, {});
    return `${parts.year}${parts.month}${parts.day}${parts.hour}${parts.minute}${parts.second}`;
  }

  async createVnpayUrl(bookingId: number, userId: number, ipAddress: string) {
    if (!Number.isSafeInteger(bookingId) || bookingId < 1) throw new BadRequestException('Mã đơn không hợp lệ');
    let booking: any = await (this.prisma as any).booking.findUnique({
      where: { id: BigInt(bookingId) },
      include: { payment: true },
    });
    if (booking) {
      await this.bookings.expirePendingBookings(Number(booking.showtimeId));
      booking = await (this.prisma as any).booking.findUnique({
        where: { id: BigInt(bookingId) },
        include: { payment: true },
      });
    }
    if (!booking || booking.userId !== BigInt(userId)) throw new BadRequestException('Không tìm thấy đơn đặt vé');
    if (booking.status !== BookingStatus.PENDING || !booking.expiresAt || booking.expiresAt <= new Date()) {
      throw new BadRequestException('Đơn đã hết hạn hoặc không còn chờ thanh toán');
    }

    const { tmnCode, secret, url, returnUrl } = this.config();
    const now = new Date();
    const transactionRef = booking.payment?.status === PaymentStatus.PENDING && booking.payment.transactionRef
      ? booking.payment.transactionRef
      : `${booking.id}_${now.getTime()}_${randomBytes(4).toString('hex')}`;
    const amount = Math.round(Number(booking.totalPrice) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new BadRequestException('Tổng tiền đơn không hợp lệ');

    if (booking.payment?.status !== PaymentStatus.PENDING || !booking.payment.transactionRef) await this.prisma.payment.upsert({
      where: { bookingId: booking.id },
      update: { amount: booking.totalPrice, status: PaymentStatus.PENDING, method: 'VNPAY', transactionRef, transactionNo: null, paidAt: null },
      create: { bookingId: booking.id, amount: booking.totalPrice, status: PaymentStatus.PENDING, method: 'VNPAY', transactionRef },
    });

    const params: VnpayParams = {
      vnp_Version: '2.1.0', vnp_Command: 'pay', vnp_TmnCode: tmnCode,
      vnp_Locale: 'vn', vnp_CurrCode: 'VND', vnp_TxnRef: transactionRef,
      vnp_OrderInfo: `Thanh toan ve xem phim #${booking.id}`,
      vnp_OrderType: 'other', vnp_Amount: String(amount), vnp_ReturnUrl: returnUrl,
      vnp_IpAddr: ipAddress.replace(/^::ffff:/, '').slice(0, 45),
      vnp_CreateDate: this.vnDate(now), vnp_ExpireDate: this.vnDate(booking.expiresAt),
    };
    const signData = this.canonical(params);
    const signature = createHmac('sha512', secret).update(signData, 'utf8').digest('hex');
    return { paymentUrl: `${url}?${signData}&vnp_SecureHash=${signature}`, expiresAt: booking.expiresAt };
  }

  async verifyVnpayReturn(query: Record<string, unknown>) {
    const params = this.validSignature(query);
    if (!params) return { success: false, message: 'Chữ ký giao dịch không hợp lệ' };
    const transactionRef = params.vnp_TxnRef;
    if (!transactionRef) return { success: false, message: 'Thiếu mã giao dịch' };
    const payment: any = await (this.prisma as any).payment.findUnique({
      where: { transactionRef },
      include: { booking: true },
    });
    if (!payment || Number(params.vnp_Amount) !== Math.round(payment.amount * 100)) {
      return { success: false, message: 'Không tìm thấy hoặc số tiền giao dịch không khớp' };
    }
    if (params.vnp_ResponseCode !== '00' || params.vnp_TransactionStatus !== '00') {
      if (payment.status === PaymentStatus.PENDING) {
        await this.cancelPendingPayment(payment.bookingId, payment.id, params.vnp_TransactionNo ?? null);
      }
      return { success: false, paid: false, cancelled: true, bookingId: payment.bookingId.toString(), message: `Thanh toán chưa thành công (mã ${params.vnp_ResponseCode ?? 'không rõ'})` };
    }
    if (payment.status === PaymentStatus.SUCCESS && payment.booking.status === BookingStatus.CONFIRMED) {
      return { success: true, paid: true, bookingId: payment.bookingId.toString(), message: 'Thanh toán thành công' };
    }
    if (payment.status === PaymentStatus.SUCCESS && payment.booking.status !== BookingStatus.CONFIRMED) {
      return { success: false, paid: true, bookingId: payment.bookingId.toString(), message: 'VNPay đã ghi nhận tiền nhưng đơn không còn ghế để xác nhận. Vui lòng liên hệ quản trị viên để được hoàn tiền.' };
    }
    if (payment.status === PaymentStatus.FAILED || payment.booking.status === BookingStatus.CANCELLED) {
      return { success: false, paid: false, cancelled: true, bookingId: payment.bookingId.toString(), message: 'Thanh toán thất bại hoặc đơn đã hết hạn' };
    }
    return { success: false, pending: true, bookingId: payment.bookingId.toString(), message: 'Đang chờ VNPay xác nhận giao dịch' };
  }

  async handleVnpayIpn(query: Record<string, unknown>) {
    const params = this.validSignature(query);
    if (!params) return { RspCode: '97', Message: 'Invalid signature' };
    const transactionRef = params.vnp_TxnRef;
    if (!transactionRef) return { RspCode: '01', Message: 'Order not found' };
    const payment: any = await (this.prisma as any).payment.findUnique({
      where: { transactionRef },
      include: { booking: { include: { seats: { include: { seat: true } } } } },
    });
    if (!payment) return { RspCode: '01', Message: 'Order not found' };
    if (Number(params.vnp_Amount) !== Math.round(payment.amount * 100)) return { RspCode: '04', Message: 'Invalid amount' };
    if (payment.status === PaymentStatus.SUCCESS) return { RspCode: '00', Message: 'Confirm Success' };

    const success = params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';
    if (success) {
      await this.bookings.expirePendingBookings(Number(payment.booking.showtimeId));
      const current = await this.prisma.booking.findUnique({ where: { id: payment.bookingId } });
      const conflict = await this.prisma.bookingSeat.findFirst({
        where: {
          seatId: { in: payment.booking.seats.map((item: any) => item.seatId) },
          bookingId: { not: payment.bookingId },
          booking: { showtimeId: payment.booking.showtimeId, status: BookingStatus.CONFIRMED },
        },
      });
      if (current?.status === BookingStatus.PENDING && !conflict) {
        await this.prisma.$transaction([
          this.prisma.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.SUCCESS, transactionNo: params.vnp_TransactionNo ?? null, paidAt: new Date() },
          }),
          this.prisma.booking.update({ where: { id: payment.bookingId }, data: { status: BookingStatus.CONFIRMED } }),
        ]);
        for (const item of payment.booking.seats) {
          await this.seatLocks.unlockSeat(Number(payment.booking.showtimeId), item.seat.seatNumber, Number(payment.booking.userId));
        }
        this.gateway.server?.to(`showtime_${payment.booking.showtimeId}`).emit('seat_booked', {
          seatIds: payment.booking.seats.map((item: any) => item.seat.seatNumber), userId: Number(payment.booking.userId),
        });
        return { RspCode: '00', Message: 'Confirm Success' };
      }
      // VNPay captured money after this reservation expired and seats were resold.
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.SUCCESS, transactionNo: params.vnp_TransactionNo ?? null, paidAt: new Date() },
      });
      return { RspCode: '00', Message: 'Payment received; manual refund required' };
    }

    await this.cancelPendingPayment(payment.bookingId, payment.id, params.vnp_TransactionNo ?? null);
    return { RspCode: '00', Message: 'Confirm Success' };
  }

  private async cancelPendingPayment(bookingId: bigint, paymentId: bigint, transactionNo: string | null) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { seats: { include: { seat: { select: { seatNumber: true } } } } },
    });
    await this.prisma.$transaction([
      this.prisma.payment.updateMany({ where: { id: paymentId, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED, transactionNo } }),
      this.prisma.booking.updateMany({ where: { id: bookingId, status: BookingStatus.PENDING }, data: { status: BookingStatus.CANCELLED } }),
    ]);
    if (!booking) return;
    for (const item of booking.seats) {
      await this.seatLocks.unlockSeat(Number(booking.showtimeId), item.seat.seatNumber, Number(booking.userId));
      this.gateway.server?.to(`showtime_${booking.showtimeId}`).emit('seat_unlocked', { seatId: item.seat.seatNumber });
    }
  }
}
