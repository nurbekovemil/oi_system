import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
import * as uuid from 'uuid';

// Жёсткий предел для multer (выставляется при объявлении маршрута, до загрузки .env)
export const UPLOAD_HARD_LIMIT_BYTES = 50 * 1024 * 1024;

// Разрешённые форматы и их сигнатуры (первые байты файла).
// Расширение и содержимое должны совпадать: переименованный .html не пройдёт.
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ALLOWED_TYPES: Record<string, { mimetype: string; magic: number[] }> = {
  pdf: { mimetype: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  doc: { mimetype: 'application/msword', magic: OLE },
  docx: {
    mimetype:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    magic: ZIP,
  },
  xls: { mimetype: 'application/vnd.ms-excel', magic: OLE },
  xlsx: {
    mimetype:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    magic: ZIP,
  },
  jpg: { mimetype: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  jpeg: { mimetype: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  png: { mimetype: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
};

export const ALLOWED_EXTENSIONS = Object.keys(ALLOWED_TYPES);

// Имя, которое сервер сам выдаёт при загрузке: <uuid>.<расширение>
const STORED_NAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,5}$/;

export const extensionOf = (filename: unknown) => {
  const match = /\.([A-Za-z0-9]{1,5})$/.exec(String(filename ?? ''));
  return match ? match[1].toLowerCase() : '';
};

export const isStoredFileName = (name: unknown) =>
  typeof name === 'string' && STORED_NAME_RE.test(name);

const maxUploadBytes = () => {
  const mb = Number(process.env.UPLOAD_MAX_MB);
  const bytes = Number.isFinite(mb) && mb > 0 ? mb * 1024 * 1024 : 20 * 1024 * 1024;
  return Math.min(bytes, UPLOAD_HARD_LIMIT_BYTES);
};

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly staticDir = path.resolve(__dirname, '..', 'static');

  // Проверка загружаемого файла: размер, расширение и реальное содержимое
  validateUpload(file) {
    if (!file?.buffer?.length) {
      throw new HttpException('Файл пустой', HttpStatus.BAD_REQUEST);
    }
    const limit = maxUploadBytes();
    if (file.size > limit || file.buffer.length > limit) {
      throw new HttpException(
        `Размер файла не должен превышать ${Math.round(limit / 1024 / 1024)} МБ`,
        HttpStatus.PAYLOAD_TOO_LARGE,
      );
    }
    const ext = extensionOf(file.originalname);
    const type = ALLOWED_TYPES[ext];
    if (!type) {
      throw new HttpException(
        `Недопустимый формат файла. Разрешены: ${ALLOWED_EXTENSIONS.join(', ')}`,
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }
    const matches = type.magic.every((byte, i) => file.buffer[i] === byte);
    if (!matches) {
      throw new HttpException(
        'Содержимое файла не соответствует его расширению',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }
    return { ext, mimetype: type.mimetype };
  }

  async createFile(file) {
    const { ext, mimetype } = this.validateUpload(file);
    // Имя генерирует сервер; исходное имя файла в путь не попадает
    const name = `${uuid.v4()}.${ext}`;
    try {
      await fs.promises.mkdir(this.staticDir, { recursive: true });
      await fs.promises.writeFile(path.join(this.staticDir, name), file.buffer, {
        flag: 'wx',
      });
      return { name, mimetype };
    } catch (e) {
      this.logger.error(`Ошибка записи файла: ${e?.message}`);
      throw new HttpException(
        'Произошла ошибка при записи файла!',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // Удаляет только файлы, загруженные через createFile, и только из каталога static
  async removeFile({ name }: { name: string }) {
    if (!isStoredFileName(name)) {
      this.logger.warn(`Отклонено удаление файла с недопустимым именем: ${String(name).slice(0, 100)}`);
      return false;
    }
    const filePath = path.resolve(this.staticDir, name);
    if (path.dirname(filePath) !== this.staticDir) {
      return false;
    }
    try {
      await fs.promises.unlink(filePath);
      return true;
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        this.logger.error(`Ошибка удаления файла ${name}: ${err?.message}`);
      }
      return false;
    }
  }
}
