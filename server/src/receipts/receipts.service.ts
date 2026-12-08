import { ReportsService } from './../reports/reports.service';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { InjectModel } from '@nestjs/sequelize';
import { Receipt } from './entities/receipt.entity';
import sequelize from 'sequelize';

@Injectable()
export class ReceiptsService {
  constructor(
    @InjectModel(Receipt) private receiptRepository: typeof Receipt,
    private ReportsService: ReportsService,
  ) {}

  async createReceipt(createReceiptDto: CreateReceiptDto) {
    const receipt = await this.receiptRepository.create(createReceiptDto);
    await this.ReportsService.updateReportStatus(createReceiptDto.reportId, 4);
    return receipt;
  }

  async getReceiptById(user, id: number) {
    const receipt = await this.receiptRepository.findByPk(id, {
      attributes: [
        'reportId',
        'cert',
        [sequelize.fn('DATE', sequelize.col('createdAt')), 'createdAt'],
      ],
    });
    if (!receipt) {
      throw new HttpException('Квитанция не найдена', HttpStatus.NOT_FOUND);
    }
    const { reportId, cert, createdAt } = receipt;
    // Квитанцию видит компания-владелец документа и сотрудники биржи
    await this.ReportsService.getReportForUser(user, reportId);
    const { company, type, content } = await this.ReportsService.getReportById(
      reportId,
    );
    return {
      receipt: { reportId, cert, createdAt },
      report: { company, type, content },
    };
  }
}
