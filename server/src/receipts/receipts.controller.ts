import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ReceiptsService } from './receipts.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('receipt')
export class ReceiptsController {
  constructor(private receiptsService: ReceiptsService) {}

  @Get('/:id')
  getReceiptById(@Request() req, @Param('id', ParseIntPipe) id: number) {
    return this.receiptsService.getReceiptById(req.user, id);
  }
}
