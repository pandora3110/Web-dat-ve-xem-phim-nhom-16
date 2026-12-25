// src/modules/showtimes/services/showtime.service.ts
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CreateShowtimeDto, UpdateShowtimeDto, ShowtimeQueryDto } from '../dto/showtime.dto';

@Injectable()
export class ShowtimeService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ShowtimeQueryDto) {
    const where: any = {};

    if (query.movieId) where.movieId = BigInt(query.movieId);
    if (query.roomId) where.roomId = BigInt(query.roomId);
    if (query.date) {
      const start = new Date(query.date);
      const end = new Date(query.date);
      end.setDate(end.getDate() + 1);
      where.startTime = { gte: start, lt: end };
    }

    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { movie: { title: { contains: search } } },
        { room: { name: { contains: search } } },
        { room: { theater: { name: { contains: search } } } },
        ...( /^\d+$/.test(search) ? [{ id: BigInt(search) }] : []),
      ];
    }

    const paginated = query.page !== undefined || query.limit !== undefined;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

    const [showtimes, total] = await Promise.all([
      this.prisma.showtime.findMany({
        where,
        ...(paginated ? { skip: (page - 1) * limit, take: limit } : {}),
        include: {
          movie: { select: { id: true, title: true, duration: true, posterUrl: true } },
          room: {
            select: {
              id: true,
              name: true,
              theater: { select: { id: true, name: true, location: true } },
            },
          },
        },
        orderBy: { startTime: 'asc' },
      }),
      paginated ? this.prisma.showtime.count({ where }) : Promise.resolve(0),
    ]);

    const data = showtimes.map((s) => this.serialize(s));
    return paginated ? { data, total, page, limit, totalPages: Math.ceil(total / limit) } : data;
  }

  async findOne(id: number) {
    const showtime = await this.prisma.showtime.findUnique({
      where: { id: BigInt(id) },
      include: {
        movie: { select: { id: true, title: true, duration: true, posterUrl: true } },
        room: {
          include: {
            theater: { select: { id: true, name: true, location: true } },
            seats: {
              select: { id: true, seatNumber: true },
              orderBy: { seatNumber: 'asc' },
            },
          },
        },
        bookings: {
          where: { status: 'CONFIRMED' },
          include: {
            seats: { select: { seatId: true } },
          },
        },
      },
    });

    if (!showtime) throw new NotFoundException(`Suất chiếu #${id} không tồn tại`);

    // Lấy danh sách seatId đã được đặt
    const bookedSeatIds = showtime.bookings
      .flatMap((b) => b.seats.map((s) => s.seatId.toString()));

    return {
      ...this.serialize(showtime),
      seats: showtime.room.seats.map((s) => ({
        id: s.id.toString(),
        seatNumber: s.seatNumber,
        status: bookedSeatIds.includes(s.id.toString()) ? 'booked' : 'available',
      })),
    };
  }

  async create(dto: CreateShowtimeDto) {
    // Kiểm tra phòng có bị trùng giờ không
    const conflict = await this.prisma.showtime.findFirst({
      where: {
        roomId: BigInt(dto.roomId),
        startTime: { gte: new Date(dto.startTime) },
      },
      orderBy: { startTime: 'asc' },
    });

    if (conflict) {
      const conflictEnd = new Date(conflict.startTime);
      // Lấy duration phim để check overlap
      const movie = await this.prisma.movie.findUnique({
        where: { id: conflict.movieId },
        select: { duration: true },
      });
      if (movie) {
        conflictEnd.setMinutes(conflictEnd.getMinutes() + movie.duration);
        if (new Date(dto.startTime) < conflictEnd) {
          throw new BadRequestException('Phòng đã có suất chiếu trong khung giờ này');
        }
      }
    }

    const showtime = await this.prisma.showtime.create({
      data: {
        movieId: BigInt(dto.movieId),
        roomId: BigInt(dto.roomId),
        startTime: new Date(dto.startTime),
        price: dto.price,
      },
    });

    return { ...showtime, id: showtime.id.toString(), movieId: showtime.movieId.toString(), roomId: showtime.roomId.toString() };
  }

  async update(id: number, dto: UpdateShowtimeDto) {
    await this.findOne(id);

    const showtime = await this.prisma.showtime.update({
      where: { id: BigInt(id) },
      data: {
        ...(dto.startTime !== undefined && { startTime: new Date(dto.startTime) }),
        ...(dto.price !== undefined && { price: dto.price }),
      },
    });

    return { ...showtime, id: showtime.id.toString(), movieId: showtime.movieId.toString(), roomId: showtime.roomId.toString() };
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.prisma.showtime.delete({ where: { id: BigInt(id) } });
    return { message: `Đã xóa suất chiếu #${id}` };
  }

  // Lấy ghế của showtime kèm trạng thái booked
  async getSeats(id: number) {
    const showtime = await this.prisma.showtime.findUnique({
      where: { id: BigInt(id) },
      include: {
        room: {
          include: {
            seats: { orderBy: { seatNumber: 'asc' } },
          },
        },
        bookings: {
          // A pending booking holds its seats until payment finishes or expires.
          // Include active pending bookings so other customers see those seats as locked.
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

    if (!showtime) throw new NotFoundException(`Suất chiếu #${id} không tồn tại`);

    const confirmedSeatIds = new Set(showtime.bookings
      .filter((booking) => booking.status === 'CONFIRMED')
      .flatMap((booking) => booking.seats.map((seat) => seat.seatId.toString())));
    const pendingSeatIds = new Set(showtime.bookings
      .filter((booking) => booking.status === 'PENDING')
      .flatMap((booking) => booking.seats.map((seat) => seat.seatId.toString())));

    return showtime.room.seats.map((s) => ({
      id: s.id.toString(),
      seatNumber: s.seatNumber,
      status: confirmedSeatIds.has(s.id.toString()) ? 'booked'
        : pendingSeatIds.has(s.id.toString()) ? 'locked' : 'available',
    }));
  }

  private serialize(s: any) {
    return {
      id: s.id.toString(),
      startTime: s.startTime,
      price: s.price,
      movieId: s.movieId.toString(),
      roomId: s.roomId.toString(),
      movie: s.movie
        ? { ...s.movie, id: s.movie.id.toString() }
        : undefined,
      room: s.room
        ? {
            id: s.room.id.toString(),
            name: s.room.name,
            theater: s.room.theater
              ? { ...s.room.theater, id: s.room.theater.id.toString() }
              : undefined,
          }
        : undefined,
    };
  }
}
