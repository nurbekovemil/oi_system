import { ReceiptsService } from './../receipts/receipts.service';
import {
  REPORT_STATUS,
  ReportsService,
} from './../reports/reports.service';
import { isStaff } from 'src/auth/access';
import { CompaniesService } from './../companies/companies.service';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { UsersService } from 'src/users/users.service';
import { InjectModel } from '@nestjs/sequelize';
import { Eds } from './entities/ed.entity';
import { cdsHttpsAgent } from './cds-https.agent';

@Injectable()
export class EdsService {
  private readonly logger = new Logger(EdsService.name);
  private readonly edsAccessToken = process.env.EDS_ACCESS_TOKEN;
  private readonly cdsApiUrl = 'https://cdsapi.srs.kg/api';

  constructor(
    @InjectModel(Eds) private edsRepository: typeof Eds,
    private UsersService: UsersService,
    private CompaniesService: CompaniesService,
    private ReportsService: ReportsService,
    private ReceiptsService: ReceiptsService,
  ) {}

  async sendPinCodeEmail({ userId, companyId }) {
    try {
      const { personIdnp, organizationInn } = await this.getInns(
        userId,
        companyId,
      );
      this.logger.log(
        `[pin/send] userId=${userId} companyId=${companyId} personIdnp=${personIdnp} organizationInn=${organizationInn}`,
      );
      if (!personIdnp || !organizationInn) {
        throw new HttpException(
          'Заполните ИНН пользователя или организации',
          HttpStatus.BAD_REQUEST,
        );
      }
      const path = '/get-pin-code';
      const url = `https://cdsapi.srs.kg/api${path}`;
      const body = {
        personIdnp,
        organizationInn,
        method: 'email',
      };
      this.logger.log(`[pin/send] CDS request POST ${url}`);
      this.logger.log(`[pin/send] CDS body ${JSON.stringify(body)}`);
      this.logger.log(
        `[pin/send] token present=${Boolean(this.edsAccessToken)} tokenLength=${this.edsAccessToken?.length ?? 0}`,
      );
      const result = await this.cdsPost(path, body, 'https://cdsapi.srs.kg/api');
      this.logger.log(
        `[pin/send] CDS success ${JSON.stringify(result)}`,
      );
      return result;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          `[pin/send] CDS error status=${error.response?.status} data=${JSON.stringify(error.response?.data)} message=${error.message}`,
        );
      } else {
        this.logger.error(
          `[pin/send] error ${error?.message ?? error}`,
        );
      }
      this.throwCdsError(error);
    }
  }

  // Эмитент подписывает свой черновик/отклонённый документ,
  // сотрудник биржи подписью принимает отправленный документ (создаётся квитанция)
  private async assertCanSign(user, reportId) {
    const report = await this.ReportsService.getReportForUser(user, reportId);
    if (isStaff(user)) {
      this.ReportsService.assertStatus(
        report,
        [REPORT_STATUS.SENT],
        'Принять можно только отправленный документ',
      );
    } else {
      this.ReportsService.assertStatus(
        report,
        [REPORT_STATUS.DRAFT, REPORT_STATUS.REJECTED],
        'Подписать можно только черновик или отклонённый документ',
      );
    }
    return report;
  }

  async confirmPinCode(user, { pin, reportId }) {
    const { userId, companyId, roles } = user;
    await this.assertCanSign(user, reportId);
    try {
      const { content } = await this.ReportsService.getReportById(reportId);
      const { personIdnp, organizationInn } = await this.getInns(
        userId,
        companyId,
      );
      // JSON → base64 (для /get-sign/for-hash)
      const normalized = JSON.stringify(content ?? {});
      const hashDocument = Buffer.from(normalized, 'utf8').toString('base64');
      const { cert, signedDocument } = await this.authAndSignHash(
        hashDocument,
        personIdnp,
        organizationInn,
        pin,
      );
      if (await this.isAdmin(roles)) {
        return this.ReceiptsService.createReceipt({
          reportId,
          cert,
          hash: signedDocument,
          userId,
        });
      } else {
        return this.signReport(
          1,
          reportId,
          cert,
          signedDocument,
          userId,
          companyId,
        );
      }
    } catch (error) {
      this.throwCdsError(error);
    }
  }

  async signRutoken(user, { hash, reportId, cert }) {
    const { userId, companyId, roles } = user;
    await this.assertCanSign(user, reportId);
    await this.assertCertOwner(userId, cert);
    if (await this.isAdmin(roles)) {
      return this.ReceiptsService.createReceipt({
        reportId,
        cert,
        hash,
        userId,
      });
    }
    return await this.signReport(2, reportId, cert, hash, userId, companyId);
  }

  async signToken(user, { reportId, tokenKind, signature, payload, cert }) {
    const { userId, companyId, roles } = user;
    await this.assertCanSign(user, reportId);
    if (tokenKind !== 'jacarta' && tokenKind !== 'enotoken') {
      throw new HttpException('Неизвестный тип токена', HttpStatus.BAD_REQUEST);
    }
    if (!String(signature || '').trim()) {
      throw new HttpException('Не удалось получить подпись. Пожалуйста, повторите подписание.', HttpStatus.BAD_REQUEST);
    }
    const report = await this.ReportsService.getReportById(reportId);
    if (!report) {
      throw new HttpException('Отчёт не найден', HttpStatus.NOT_FOUND);
    }
    if (payload != null) {
      const expected = JSON.stringify(report.content ?? {});
      if (payload !== expected) {
        throw new HttpException(
          'Подписанные данные не совпадают с текущей версией отчёта. Пожалуйста, обновите страницу и подпишите отчёт повторно.',
          HttpStatus.BAD_REQUEST,
        );
      }
    }
    await this.assertCertOwner(userId, cert);
    const hash = signature;
    const certPayload = { ...(cert || {}), tokenKind };
    if (await this.isAdmin(roles)) {
      return this.ReceiptsService.createReceipt({
        reportId,
        cert: certPayload,
        hash,
        userId,
      });
    }
    return this.signReport(2, reportId, certPayload, hash, userId, companyId);
  }

  private digits(value: unknown) {
    return String(value ?? '').replace(/\D/g, '');
  }

  // Подписывать токеном можно только своим сертификатом: ПИН в сертификате
  // должен совпасть с ПИН вошедшего пользователя. Иначе сотрудник биржи мог
  // принять отчёт (создать квитанцию) чужим токеном, а эмитент — подписать
  // отчёт за другого человека.
  // Рутокен кладёт ПИН в INN, JaCarta/EnoToken — в personIdnp (а в INN у них
  // ИНН организации, который с ПИН человека не совпадёт).
  // ПИН у разных УЦ лежит в разных полях (INN, personIdnp, serialNumber, SNILS…),
  // поэтому ищем его среди всех числовых полей сертификата.
  private certNumbers(cert): string[] {
    if (!cert || typeof cert !== 'object') return [];
    const out = new Set<string>();
    Object.values(cert).forEach((value) => {
      if (value == null || typeof value === 'object') return;
      const parts: string[] = String(value).match(/\d{10,16}/g) || [];
      parts.forEach((part) => {
        out.add(part);
        out.add(part.replace(/^0+/, ''));
      });
    });
    return Array.from(out).filter(Boolean);
  }

  // Поля сертификата, где есть номера длиной 10–16 цифр: { INN: '…', serialNumber: '…' }.
  private certNumberFields(cert): Record<string, string> {
    const out: Record<string, string> = {};
    if (!cert || typeof cert !== 'object') return out;
    Object.entries(cert).forEach(([key, value]) => {
      if (value == null || typeof value === 'object') return;
      const parts = String(value).match(/\d{10,16}/g);
      if (parts) out[key] = parts.join(', ');
    });
    return out;
  }

  private async assertCertOwner(userId: number, cert) {
    const user = await this.UsersService.findUserByPk(userId);
    const userInn = this.digits(user?.inn);
    if (!userInn) {
      throw new HttpException(
        'В профиле не указан ПИН. Пожалуйста, заполните его в разделе «Профиль», чтобы подписывать документы токеном.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const certNumbers = this.certNumbers(cert);
    const pinMatches =
      certNumbers.includes(userInn) ||
      certNumbers.includes(userInn.replace(/^0+/, ''));
    if (pinMatches) return;
    this.logger.warn(
      `[cert-owner] userId=${userId}: сертификат не совпал с профилем. Поля сертификата: ${Object.keys(cert || {}).join(', ')}`,
    );
    const owner = cert?.commonName ? ` на имя ${cert.commonName}` : '';
    const error = new HttpException(
      `Выбранный сертификат${owner} не соответствует данным вашей учётной записи. Пожалуйста, проверьте ПИН в профиле или выберите сертификат, выданный на ваше имя.`,
      HttpStatus.FORBIDDEN,
    );
    // Что с чем сравнивали — только для журналов администратора, клиенту не уходит.
    const profileName = [user?.lastName, user?.firstName]
      .filter(Boolean)
      .join(' ');
    (error as any).certCheck = {
      'Профиль': profileName || user?.login || `userId ${userId}`,
      'ПИН в профиле': userInn,
      'Владелец сертификата': cert?.commonName || '—',
      'Номера в сертификате': this.certNumberFields(cert),
    };
    throw error;
  }

  private async isAdmin(roles) {
    return roles.some((role) =>
      ['ADMIN', 'MODERATOR'].includes(role.title),
    );
  }

  private async signReport(typeId, reportId, cert, hash, userId, companyId) {
    const eds = await this.edsRepository.create({
      typeId,
      reportId,
      cert,
      hash,
      userId,
      companyId,
    });
    await this.ReportsService.updateReportStatus(reportId, 5);
    return eds;
  }

  private async getInns(userId, companyId) {
    const { inn: personIdnp } = await this.UsersService.findUserByPk(userId);
    const { inn: organizationInn } = await this.CompaniesService.findOne(
      companyId,
    );
    return { personIdnp, organizationInn };
  }

  private async authAndSignHash(hash, personIdnp, organizationInn, pin) {
    const { token } = await this.cdsPost('/account/auth', {
      personIdnp,
      organizationInn,
      byPin: pin,
    });
    const cert = await this.cdsPost('/get-cert-info', { userToken: token });
    const signedDocument = await this.cdsPost('/get-sign/for-hash', {
      hash,
      userToken: token,
    });
    return { cert, signedDocument };
  }

  private async cdsPost(
    path: string,
    body: Record<string, unknown>,
    baseUrl = this.cdsApiUrl,
  ) {
    try {
      const response = await axios.post(`${baseUrl}${path}`, body, {
        headers: {
          'Content-Type': 'application/json;charset=UTF-8',
          Authorization: `Bearer ${this.edsAccessToken}`,
        },
        httpsAgent: cdsHttpsAgent,
      });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        (error as any).cdsPath = `${baseUrl}${path}`;
        (error as any).cdsBodyKeys = Object.keys(body || {});
      }
      throw error;
    }
  }

  private throwCdsError(error: any): never {
    if (!axios.isAxiosError(error)) {
      if (error instanceof HttpException) {
        throw error;
      }
      const fallbackMessage =
        error?.message ??
        (typeof error === 'string' ? error : 'Неизвестная ошибка EDS сервиса');
      throw new HttpException(
        {
          message: fallbackMessage,
          rawError: error,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }

    const cdsPath = (error as any).cdsPath as string | undefined;
    const status = error.response?.status;
    const data = error.response?.data;
    const message = this.extractCdsMessage(data);

    if (typeof data === 'string') {
      const isHtml = data.trim().startsWith('<');
      if (isHtml) {
        const plain = data.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const htmlMessage = /503/i.test(plain)
          ? 'Внешний EDS сервис временно недоступен (503)'
          : /502/i.test(plain)
            ? 'Ошибка шлюза внешнего EDS сервиса (502)'
            : plain || 'Внешний EDS сервис вернул HTML вместо JSON';
        throw new HttpException(
          {
            message: htmlMessage,
            upstreamStatus: status ?? 500,
            cdsPath,
          },
          HttpStatus.BAD_GATEWAY,
        );
      }
      throw new HttpException(
        { message: data, upstreamStatus: status ?? 500, cdsPath },
        HttpStatus.BAD_GATEWAY,
      );
    }

    if (!error.response) {
      throw new HttpException(
        {
          message: error.message ?? 'Нет ответа от внешнего EDS сервиса',
          code: error.code,
          cdsPath,
          rawError: error.toJSON?.() ?? error,
        },
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }

    throw new HttpException(
      {
        message,
        upstreamStatus: status,
        cdsPath,
        raw: data,
      },
      HttpStatus.BAD_GATEWAY,
    );
  }

  private extractCdsMessage(data: any): string {
    if (!data) return 'Ошибка внешнего EDS сервиса';
    if (typeof data === 'string') return data;
    if (typeof data.errorMessage === 'string') return data.errorMessage;
    if (typeof data.message?.errorMessage === 'string') {
      return data.message.errorMessage;
    }
    if (typeof data.message === 'string') return data.message;
    try {
      return JSON.stringify(data);
    } catch {
      return 'Ошибка внешнего EDS сервиса';
    }
  }
}
