import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.csv', '.xlsx']);

export type ImportSummary = {
  total_rows: number;
  imported: number;
  already_present: number;
  duplicates_skipped: number;
  invalid_skipped: number;
  conflicts_skipped: number;
};

@Controller('imports')
export class ImportsController {
  @Post()
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter: (_request, file, callback) => {
      const extension = extname(file.originalname).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(extension)) {
        callback(new BadRequestException('Choose a .csv or .xlsx file.'), false);
        return;
      }
      callback(null, true);
    },
  }))
  async importFile(@UploadedFile() file?: Express.Multer.File): Promise<ImportSummary> {
    if (!file) throw new BadRequestException('Select a CSV or Excel (.xlsx) file first.');

    const extension = extname(file.originalname).toLowerCase();
    const directory = await mkdtemp(join(tmpdir(), 'market-brief-import-'));
    const path = join(directory, `${randomUUID()}${extension}`);
    try {
      await writeFile(path, file.buffer, { flag: 'wx', mode: 0o600 });
      const projectRoot = existsSync(join(process.cwd(), 'importer/import_stocks.js'))
        ? process.cwd()
        : resolve(process.cwd(), '../..');
      const { stdout } = await execFile(process.execPath, [join(projectRoot, 'importer/import_stocks.js'), path], {
        cwd: projectRoot,
        env: process.env,
        timeout: 120_000,
        maxBuffer: 1024 * 1024,
      });
      return JSON.parse(stdout) as ImportSummary;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      const output = error && typeof error === 'object' && 'stderr' in error ? String(error.stderr).trim() : '';
      const knownFileIssue = /ValueError|invalid|columns must be|Import failed/i.test(output);
      throw new BadRequestException(knownFileIssue
        ? 'The file could not be imported. Check the required columns and row values, then try again.'
        : 'Import could not be completed. Check the API/database logs and try again.');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
