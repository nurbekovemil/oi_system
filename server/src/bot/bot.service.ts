import { randomBytes } from 'crypto';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { User } from 'src/users/entities/user.entity';
import { Roles } from 'src/roles/entities/role.entity';
import { TelegramSubscription } from './entities/telegram-subscription.entity';
const TelegramBot = require('node-telegram-bot-api');

// Роли, которым можно подключить уведомления о новых документах.
export const NOTIFY_ROLES = ['ADMIN', 'MODERATOR'];
const LINK_TOKEN_TTL_MS = 15 * 60 * 1000;

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const parseIds = (value?: string) =>
  (value || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

@Injectable()
export class BotService {
  private readonly logger = new Logger('TelegramBot');
  private readonly botAdmin: any;
  private readonly botChannel: any;
  private botUsername: Promise<string | null> = Promise.resolve(null);

  constructor(
    @InjectModel(TelegramSubscription)
    private subscriptionRepository: typeof TelegramSubscription,
  ) {
    // Без ключа бот не запускается, уведомления молча пропускаются
    // (удобно на тестовом стенде).
    const adminKey = process.env.TG_BOT_ADMIN_KEY;
    const channelKey = process.env.TG_BOT_CHANNEL_KEY;

    if (adminKey) {
      // TG_BOT_POLLING=false — для второго экземпляра сервера с тем же
      // токеном: Telegram отдаёт обновления только одному poller-у (409).
      const polling = process.env.TG_BOT_POLLING !== 'false';
      this.botAdmin = new TelegramBot(adminKey, { polling });
      this.botAdmin.on('polling_error', (error) =>
        this.logger.warn(`polling: ${error?.message}`),
      );
      this.botAdmin.onText(/^\/start(?:\s+(\S+))?/, (msg, match) =>
        this.handleStart(msg, match?.[1]).catch((error) =>
          this.logger.error(`/start: ${error?.message}`),
        ),
      );
      this.botAdmin.onText(/^\/stop\b/, (msg) =>
        this.handleStop(msg).catch((error) =>
          this.logger.error(`/stop: ${error?.message}`),
        ),
      );
      this.botUsername = this.botAdmin
        .getMe()
        .then((me) => me?.username || null)
        .catch((error) => {
          this.logger.warn(`getMe: ${error?.message}`);
          return null;
        });
    } else {
      this.logger.log('TG_BOT_ADMIN_KEY не задан — уведомления админам выключены');
    }

    if (channelKey) {
      this.botChannel = new TelegramBot(channelKey, { polling: false });
    }
  }

  get isEnabled() {
    return Boolean(this.botAdmin);
  }

  // ---------- Привязка аккаунта ----------

  async getStatus(userId: number) {
    const sub = await this.subscriptionRepository.findOne({
      where: { userId },
    });
    return {
      enabled: this.isEnabled,
      linked: Boolean(sub?.chatId),
      username: sub?.username || null,
      firstName: sub?.firstName || null,
      linkedAt: sub?.linkedAt || null,
    };
  }

  async createLink(userId: number) {
    if (!this.isEnabled) {
      throw new HttpException(
        'Telegram-бот не настроен на сервере',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const username = await this.botUsername;
    if (!username) {
      throw new HttpException(
        'Telegram-бот недоступен, попробуйте позже',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const token = randomBytes(16).toString('hex');
    const expires = new Date(Date.now() + LINK_TOKEN_TTL_MS);
    const [sub] = await this.subscriptionRepository.findOrCreate({
      where: { userId },
      defaults: { userId },
    });
    sub.linkToken = token;
    sub.linkTokenExpires = expires;
    await sub.save();
    return { url: `https://t.me/${username}?start=${token}`, expires };
  }

  async unlink(userId: number) {
    const sub = await this.subscriptionRepository.findOne({
      where: { userId },
    });
    if (sub?.chatId) {
      this.send(sub.chatId, 'Уведомления отключены в личном кабинете.');
    }
    await this.subscriptionRepository.destroy({ where: { userId } });
    return { linked: false };
  }

  async sendTest(userId: number) {
    const sub = await this.subscriptionRepository.findOne({
      where: { userId },
    });
    if (!sub?.chatId) {
      throw new HttpException('Telegram не подключён', HttpStatus.BAD_REQUEST);
    }
    const ok = await this.send(
      sub.chatId,
      'Тестовое уведомление: всё работает ✅',
    );
    if (!ok) {
      throw new HttpException(
        'Не удалось отправить сообщение. Проверьте, что бот не заблокирован.',
        HttpStatus.BAD_GATEWAY,
      );
    }
    return { ok };
  }

  private async handleStart(msg, token?: string) {
    const chatId = String(msg.chat.id);
    if (!token) {
      await this.send(
        chatId,
        'Чтобы получать уведомления о новых документах, откройте личный кабинет → Профиль → «Уведомления в Telegram» и нажмите «Подключить».',
      );
      return;
    }
    const sub = await this.subscriptionRepository.findOne({
      where: { linkToken: token, linkTokenExpires: { [Op.gt]: new Date() } },
      include: [{ model: User, include: [Roles] }],
    });
    if (!sub || !this.canBeNotified(sub.user)) {
      await this.send(
        chatId,
        'Ссылка устарела или недействительна. Получите новую в личном кабинете.',
      );
      return;
    }
    sub.chatId = chatId;
    sub.username = msg.from?.username || null;
    sub.firstName = msg.from?.first_name || null;
    sub.linkedAt = new Date();
    sub.linkToken = null;
    sub.linkTokenExpires = null;
    await sub.save();
    const name = sub.user.firstName || sub.user.login;
    await this.send(
      chatId,
      `Готово, <b>${escapeHtml(name)}</b>! Сюда будут приходить уведомления о новых документах.\n\nОтключить: /stop или в личном кабинете.`,
    );
  }

  private async handleStop(msg) {
    const chatId = String(msg.chat.id);
    const removed = await this.subscriptionRepository.destroy({
      where: { chatId },
    });
    await this.send(
      chatId,
      removed
        ? 'Уведомления отключены. Подключить снова можно в личном кабинете.'
        : 'Этот чат не подписан на уведомления.',
    );
  }

  private canBeNotified(user?: User) {
    return Boolean(
      user?.roles?.some((role) => NOTIFY_ROLES.includes(role.title)),
    );
  }

  // ---------- Отправка ----------

  // Отправляет сообщение и никогда не бросает исключение: уведомление не
  // должно ломать сохранение отчёта. Возвращает, удалось ли отправить.
  private async send(bot: any, chatId: string, text: string): Promise<boolean>;
  private async send(chatId: string, text: string): Promise<boolean>;
  private async send(...args: any[]): Promise<boolean> {
    const [bot, chatId, text] =
      args.length === 3 ? args : [this.botAdmin, args[0], args[1]];
    if (!bot || !chatId) return false;
    try {
      await bot.sendMessage(chatId, text, {
        parse_mode: 'HTML',
        // В канале превью ссылки оставляем, как было.
        disable_web_page_preview: bot === this.botAdmin,
      });
      return true;
    } catch (error) {
      const code = error?.response?.body?.error_code;
      this.logger.warn(`sendMessage ${chatId}: ${error?.message}`);
      // 403 — пользователь заблокировал бота: подписка больше не работает.
      if (code === 403 && bot === this.botAdmin) {
        await this.subscriptionRepository
          .destroy({ where: { chatId: String(chatId) } })
          .catch(() => undefined);
      }
      return false;
    }
  }

  // Получатели: подключившие Telegram сотрудники с ролью ADMIN/MODERATOR
  // плюс (по желанию) ID из TG_BOT_ADMIN_IDS.
  private async getAdminChatIds(): Promise<string[]> {
    const subs = await this.subscriptionRepository.findAll({
      where: { chatId: { [Op.ne]: null } },
      include: [{ model: User, include: [Roles] }],
    });
    const fromDb = subs
      .filter((sub) => this.canBeNotified(sub.user))
      .map((sub) => sub.chatId);
    const fromEnv = parseIds(process.env.TG_BOT_ADMIN_IDS);
    return [...new Set([...fromDb, ...fromEnv])];
  }

  async sendNoticeForAdmin(reportData) {
    if (!this.isEnabled) return;
    try {
      const { company, type, typeId, id } = reportData;
      const url = `${process.env.CLIENT_HOST}/dashboard/reports/view/${typeId}/${type?.tempId}/${id}`;
      const message =
        `<b>Новый документ</b>\n\n` +
        `${escapeHtml(company?.name)}\n${escapeHtml(type?.title)}\n\n` +
        `<a href="${escapeHtml(url)}">Открыть в кабинете</a>`;
      const chatIds = await this.getAdminChatIds();
      await Promise.all(chatIds.map((chatId) => this.send(chatId, message)));
    } catch (error) {
      this.logger.error(`sendNoticeForAdmin: ${error?.message}`);
    }
  }

  async sendNoticeForKseNewsChannel(reportData) {
    const channelId = process.env.TG_BOT_CHANNEL_ID;
    if (!this.botChannel || !channelId) return;
    try {
      const { company, type, typeId, id } = reportData;
      const url = `${process.env.CLIENT_HOST}/report/${typeId}/${type?.tempId}/${id}`;
      const message = `${escapeHtml(company?.name)} : ${escapeHtml(type?.title)}\n\n<a href="${escapeHtml(url)}">Источник: Кыргызская Фондовая Биржа</a>`;
      await this.send(this.botChannel, channelId, message);
    } catch (error) {
      this.logger.error(`sendNoticeForKseNewsChannel: ${error?.message}`);
    }
  }
}
