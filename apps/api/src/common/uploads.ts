import { BadRequestException, UseInterceptors, applyDecorators } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { env } from '../config/env';

const MAX_SIZE = 5 * 1024 * 1024;

export const PhotoUpload = () =>
  applyDecorators(UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: MAX_SIZE, files: 10 } })));

/** Le type est déduit du contenu du fichier, jamais de son nom ni du type annoncé. */
function extensionOf(data: Buffer): string | null {
  if (data.length < 12) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function savePhotos(files: Express.Multer.File[] | undefined): Promise<string[]> {
  if (!files?.length) throw new BadRequestException('Aucun fichier reçu');
  const checked = files.map((file) => {
    const ext = extensionOf(file.buffer);
    if (!ext) throw new BadRequestException(`${file.originalname} : formats acceptés JPG, PNG ou WebP`);
    return { name: `${randomUUID()}.${ext}`, data: file.buffer };
  });
  await mkdir(env.uploadDir, { recursive: true });
  await Promise.all(checked.map((f) => writeFile(join(env.uploadDir, f.name), f.data)));
  return checked.map((f) => `/uploads/${f.name}`);
}

export async function removePhotos(urls: (string | null)[]) {
  await Promise.all(
    urls
      .filter((url): url is string => !!url?.startsWith('/uploads/'))
      .map((url) => unlink(join(env.uploadDir, basename(url))).catch(() => undefined)),
  );
}
