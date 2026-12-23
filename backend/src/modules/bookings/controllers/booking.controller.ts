import {
  Controller, Get, Post, Delete, Param, Body, Query, ForbiddenException
} from '@nestjs/common';
import { BookingService } from '../services/booking.service';
import { BookingQueryDto, ConfirmBookingDto } from '../dto/booking.dto';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { Req, UseGuards } from '@nestjs/common';

@Controller('bookings')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  // ✅ Chỉ ADMIN xem tất cả booking
  @Roles('ADMIN')
  @Get()
  findAll(@Query() query: BookingQueryDto) {
    return this.bookingService.findAll(query);
  }

@Get('user/:userId')
findByUser(@Req() req: any) {
  return this.bookingService.findByUser(Number(req.user.id));
}

@Get(':id')
async findOne(@Param('id') id: string, @Req() req: any) {
  const booking = await this.bookingService.findOne(Number(id));
  if (req.user.role !== 'ADMIN' && booking.userId !== req.user.id) {
    throw new ForbiddenException('Bạn không có quyền xem vé này');
  }
  return booking;
}

@Post('confirm')
confirm(@Body() dto: ConfirmBookingDto, @Req() req: any) {
  return this.bookingService.confirmBooking(Number(req.user.id), dto.showtimeId, dto.seatIds);
}

@Delete(':id/cancel')
cancel(@Param('id') id: string, @Req() req: any) {
  return this.bookingService.cancel(Number(id), Number(req.user.id));
}
  
}