import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export type AllowedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export interface ArquivoSalvo {
  caminhoArquivo: string;
  mimeType: AllowedMimeType;
  tamanhoBytes: number;
}

const DEFAULT_MAX_BYTES = 1_048_576;
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly baseDir: string;
  private readonly maxUploadBytes: number;

  constructor(private readonly configService: ConfigService) {
    const rawPath = (
      this.configService.get<string>('PRIVATE_STORAGE_PATH') ||
      './storage/documentos'
    ).trim();
    this.baseDir = path.resolve(process.cwd(), rawPath);

    const rawMax = Number(
      this.configService.get<string>('MAX_UPLOAD_SIZE_BYTES'),
    );
    this.maxUploadBytes =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : DEFAULT_MAX_BYTES;
  }

  async salvarArquivo(buffer: Buffer): Promise<ArquivoSalvo> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Arquivo vazio.');
    }

    if (buffer.length > this.maxUploadBytes) {
      throw new PayloadTooLargeException(
        'O arquivo excede o limite máximo permitido de 1 MB.',
      );
    }

    const tipoDetectado = this.detectarTipoPorMagicBytes(buffer);
    if (!tipoDetectado) {
      throw new BadRequestException(
        'Formato de arquivo inválido. Envie apenas JPG, PNG, WEBP ou PDF reais.',
      );
    }

    await fs.promises.mkdir(this.baseDir, { recursive: true });

    const nomeArquivo = `${crypto.randomUUID()}${tipoDetectado.extensao}`;
    const caminhoAbsoluto = this.resolverCaminhoSeguro(nomeArquivo);

    await fs.promises.writeFile(caminhoAbsoluto, buffer);

    return {
      caminhoArquivo: nomeArquivo,
      mimeType: tipoDetectado.mimeType,
      tamanhoBytes: buffer.length,
    };
  }

  abrirStreamLeitura(caminhoRelativo: string): fs.ReadStream {
    const caminhoAbsoluto = this.resolverCaminhoSeguro(caminhoRelativo);

    if (!fs.existsSync(caminhoAbsoluto)) {
      throw new NotFoundException('Arquivo não encontrado no armazenamento.');
    }

    return fs.createReadStream(caminhoAbsoluto);
  }

  async excluirArquivos(caminhosRelativos: string[]): Promise<void> {
    for (const caminho of caminhosRelativos) {
      let caminhoAbsoluto: string;
      try {
        caminhoAbsoluto = this.resolverCaminhoSeguro(caminho);
      } catch {
        this.logger.warn(`Ignorando caminho inválido na exclusão: ${caminho}`);
        continue;
      }

      try {
        await fs.promises.unlink(caminhoAbsoluto);
      } catch (err) {
        const codigo = (err as NodeJS.ErrnoException).code;
        if (codigo !== 'ENOENT') {
          this.logger.warn(
            `Falha ao excluir arquivo físico (${caminho}): ${(err as Error).message}`,
          );
        }
      }
    }
  }

  private resolverCaminhoSeguro(caminhoRelativo: string): string {
    if (
      !caminhoRelativo ||
      caminhoRelativo.includes('\0') ||
      caminhoRelativo.includes('/') ||
      caminhoRelativo.includes('\\') ||
      path.isAbsolute(caminhoRelativo) ||
      caminhoRelativo === '.' ||
      caminhoRelativo === '..'
    ) {
      throw new BadRequestException('Caminho de arquivo inválido.');
    }

    const resolvido = path.resolve(this.baseDir, caminhoRelativo);
    const rel = path.relative(this.baseDir, resolvido);

    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new BadRequestException('Caminho de arquivo inválido.');
    }

    return resolvido;
  }

  private detectarTipoPorMagicBytes(
    buffer: Buffer,
  ): { mimeType: AllowedMimeType; extensao: string } | null {
    // JPEG: FF D8 FF
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return { mimeType: 'image/jpeg', extensao: '.jpg' };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return { mimeType: 'image/png', extensao: '.png' };
    }

    // WEBP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { mimeType: 'image/webp', extensao: '.webp' };
    }

    // PDF: %PDF-
    if (
      buffer.length >= 5 &&
      buffer.subarray(0, 5).toString('ascii') === '%PDF-'
    ) {
      return { mimeType: 'application/pdf', extensao: '.pdf' };
    }

    return null;
  }
}
