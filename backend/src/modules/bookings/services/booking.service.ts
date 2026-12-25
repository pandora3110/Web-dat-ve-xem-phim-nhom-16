// src/modules/bookings/services/booking.service.ts
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { SeatLockService } from './seat-lock.service';
import { BookingGateway } from '../../../gateways/booking.gateway';
import { BookingQueryDto } from '../dto/booking.dto';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seatLockService: SeatLockService,
    @Inject(forwardRef(() => BookingGateway))
    private readonly bookingGateway: BookingGateway,
  ) {}

  // Lấy danh sách booking
  async findAll(query: BookingQueryDto) {
    const where: any = {};
    if (query.userId) where.userId = BigInt(query.userId);
    if (query.showtimeId) where.showtimeId = BigInt(query.showtimeId);
    if (query.status) where.status = query.status;

    const bookings = await this.prisma.booking.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        showtime: {
          include: {
            movie: { select: { id: true, title: true, posterUrl: true } },
            room: {
              select: {
                id: true,
                name: true,
                theater: { select: { id: true, name: true, location: true } },
              },
            },
          },
        },
        seats: {
          include: { seat: { select: { id: true, seatNumber: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return bookings.map((b) => this.serialize(b));
  }

  // Lấy 1 booking
  async findOne(id: number) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: BigInt(id) },
      include: {
        user: { select: { id: true, name: true, email: true } },
        showtime: {
          include: {
            movie: { select: { id: true, title: true, posterUrl: true } },
            room: {
              select: {
                id: true,
                name: true,
                theater: { select: { id: true, name: true, location: true } },
              },
            },
          },
        },
        seats: {
          include: { seat: { select: { id: true, seatNumber: true } } },
        },
        payment: true,
      },
    });

    if (!booking) throw new NotFoundException(`Booking #${id} không tồn tại`);

    return this.serialize(booking);
  }

  // Lấy booking theo userId
  async findByUser(userId: number) {
    return this.findAll({ userId });
  }

  // Lấy ghế theo showtime
async getSeats(showtimeId: number) {
  await this.expirePendingBookings(showtimeId);
  const showtime = await this.prisma.showtime.findUnique({
    where: { id: BigInt(showtimeId) },
    include: {
      room: {
        include: { seats: true }, // bỏ orderBy, sort thủ công bên dưới
      },
      bookings: {
        where: {
          OR: [
            { status: 'CONFIRMED' },
            { status: 'PENDING', expiresAt: { gt: new Date() } },
          ],
        },
        include: { seats: { select: { seatId: true } } },
      },
    },
  });

  if (!showtime) return [];

  const confirmedSeatIds = new Set(showtime.bookings
    .filter((booking) => booking.status === 'CONFIRMED')
    .flatMap((b) => b.seats.map((s) => s.seatId.toString())));
  const pendingSeatIds = new Set(showtime.bookings
    .filter((booking) => booking.status === 'PENDING')
    .flatMap((b) => b.seats.map((s) => s.seatId.toString())));

  return showtime.room.seats
    .sort((a, b) => {
      const rowA = a.seatNumber.match(/[A-Z]+/)?.[0] ?? '';
      const rowB = b.seatNumber.match(/[A-Z]+/)?.[0] ?? '';
      const numA = parseInt(a.seatNumber.match(/\d+/)?.[0] ?? '0');
      const numB = parseInt(b.seatNumber.match(/\d+/)?.[0] ?? '0');
      return rowA !== rowB ? rowA.localeCompare(rowB) : numA - numB;
    })
    .map((s) => ({
      id: s.seatNumber,
      seatNumber: s.seatNumber,
      status: confirmedSeatIds.has(s.id.toString()) ? 'booked'
        : pendingSeatIds.has(s.id.toString()) ? 'locked' : 'available',
    }));
}

  // Kiểm tra ghế thuộc phòng và chưa được đặt trước khi giữ trên Redis.
  async getSeatSelectionError(showtimeId: number, seatNumber: string): Promise<string | null> {
    if (!Number.isSafeInteger(showtimeId) || typeof seatNumber !== 'string') {
      return 'Suất chiếu hoặc ghế không hợp lệ';
    }
    const showtime = await this.prisma.showtime.findUnique({
      where: { id: BigInt(showtimeId) },
      select: { roomId: true },
    });
    if (!showtime) return 'Suất chiếu không tồn tại';
    const seat = await this.prisma.seat.findUnique({
      where: { roomId_seatNumber: { roomId: showtime.roomId, seatNumber } },
      select: { id: true },
    });
    if (!seat) return 'Ghế không tồn tại trong phòng';
    await this.expirePendingBookings(showtimeId);
    const booked = await this.prisma.bookingSeat.findFirst({
      where: {
        seatId: seat.id,
        booking: {
          showtimeId: BigInt(showtimeId),
          OR: [
            { status: 'CONFIRMED' },
            { status: 'PENDING', expiresAt: { gt: new Date() } },
          ],
        },
      },
      select: { id: true },
    });
    return booked ? 'Ghế đã được đặt' : null;
  }

  // Xác nhận đặt vé
  async confirmBooking(userId: number, showtimeId: number, seatLabels: string[]) {
    await this.expirePendingBookings(showtimeId);
    if (!Array.isArray(seatLabels) || !seatLabels.length || new Set(seatLabels).size !== seatLabels.length) {
      throw new BadRequestException('Danh sách ghế không hợp lệ');
    }
    // 1. Kiểm tra Redis
    for (const seatId of seatLabels) {
      const owner = await this.seatLockService.isSeatLocked(showtimeId, seatId);
      if (!owner) throw new BadRequestException(`Ghế ${seatId} chưa được giữ`);
      if (owner !== String(userId)) throw new BadRequestException(`Ghế ${seatId} không thuộc về bạn`);
    }

    // 2. Lấy showtime
    const showtime = await this.prisma.showtime.findUnique({
      where: { id: BigInt(showtimeId) },
    });
    if (!showtime) throw new BadRequestException('Showtime không tồn tại');

    // 3. Lấy seat ids từ seatNumber
    const seats = await this.prisma.seat.findMany({
      where: {
        roomId: showtime.roomId,
        seatNumber: { in: seatLabels },
      },
    });
    if (seats.length !== seatLabels.length) {
      throw new BadRequestException('Một số ghế không tồn tại trong phòng');
    }

    // 4. Kiểm tra ghế chưa bị booked
    const alreadyBooked = await this.prisma.bookingSeat.findFirst({
      where: {
        seatId: { in: seats.map((s) => s.id) },
          booking: {
            showtimeId: BigInt(showtimeId),
            OR: [
              { status: 'CONFIRMED' },
              { status: 'PENDING', expiresAt: { gt: new Date() } },
            ],
          },
      },
    });
    if (alreadyBooked) throw new BadRequestException('Một số ghế đã được đặt');

    // 5. Tạo booking + BookingSeat
    const booking = await this.prisma.booking.create({
      data: {
        userId: BigInt(userId),
        showtimeId: BigInt(showtimeId),
        totalPrice: showtime.price * seatLabels.length,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        seats: {
          create: seats.map((s) => ({ seatId: s.id })),
        },
      },
    });

    return {
      bookingId: booking.id.toString(),
      totalPrice: booking.totalPrice,
    };
  }

  async expirePendingBookings(showtimeId?: number) {
    const now = new Date();
    const expired = await this.prisma.booking.findMany({
      where: {
        status: 'PENDING', expiresAt: { lte: now },
        ...(showtimeId ? { showtimeId: BigInt(showtimeId) } : {}),
      },
      include: { seats: { include: { seat: { select: { seatNumber: true } } } } },
    });
    for (const booking of expired) {
      const updated = await this.prisma.booking.updateMany({
        where: { id: booking.id, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      if (!updated.count) continue;
      await this.prisma.payment.updateMany({
        where: { bookingId: booking.id, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      for (const item of booking.seats) {
        await this.seatLockService.unlockSeat(Number(booking.showtimeId), item.seat.seatNumber, Number(booking.userId));
        this.bookingGateway.server?.to(`showtime_${booking.showtimeId}`)
          .emit('seat_unlocked', { seatId: item.seat.seatNumber });
      }
    }
    return expired.length;
  }

  // Hủy booking
  async cancel(id: number, userId: number) {
    const booking = await this.findOne(id);

    if (booking.userId !== String(userId)) {
      throw new BadRequestException('Bạn không có quyền hủy booking này');
    }

    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking đã bị hủy');
    }
    if (booking.status !== 'PENDING') {
      throw new BadRequestException('Vé đã thanh toán; cần hoàn tiền trước khi hủy');
    }

    const updated = await this.prisma.booking.update({
      where: { id: BigInt(id) },
      data: { status: 'CANCELLED' },
    });
    await this.prisma.payment.updateMany({ where: { bookingId: BigInt(id), status: 'PENDING' }, data: { status: 'FAILED' } });
    for (const seat of booking.seats ?? []) {
      await this.seatLockService.unlockSeat(Number(booking.showtimeId), seat.seatNumber, userId);
      this.bookingGateway.server?.to(`showtime_${booking.showtimeId}`).emit('seat_unlocked', { seatId: seat.seatNumber });
    }

    return { ...updated, id: updated.id.toString(), message: 'Đã hủy booking' };
  }

  private serialize(b: any) {
    return {
      id: b.id.toString(),
      totalPrice: b.totalPrice,
      status: b.status,
      createdAt: b.createdAt,
      userId: b.userId.toString(),
      showtimeId: b.showtimeId.toString(),
      user: b.user ? { ...b.user, id: b.user.id.toString() } : undefined,
      showtime: b.showtime
        ? {
            id: b.showtime.id.toString(),
            startTime: b.showtime.startTime,
            price: b.showtime.price,
            movie: b.showtime.movie
              ? { ...b.showtime.movie, id: b.showtime.movie.id.toString() }
              : undefined,
            room: b.showtime.room
              ? {
                  id: b.showtime.room.id.toString(),
                  name: b.showtime.room.name,
                  theater: b.showtime.room.theater
                    ? { ...b.showtime.room.theater, id: b.showtime.room.theater.id.toString() }
                    : undefined,
                }
              : undefined,
          }
        : undefined,
      seats: b.seats
        ? b.seats.map((s: any) => ({
            id: s.seat.id.toString(),
            seatNumber: s.seat.seatNumber,
          }))
        : [],
      payment: b.payment ?? null,
    };
  }
}
