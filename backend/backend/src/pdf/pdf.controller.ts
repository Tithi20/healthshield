// ─────────────────────────────────────────────────────────────────────────────
// pdf.controller.ts
// ─────────────────────────────────────────────────────────────────────────────
import {
  Controller,
  Post,
  Get,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { PdfService } from './pdf.service';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';

@Controller('api/v1/pdf')
@UseGuards(JwtAuthGuard)
export class PdfController {
  constructor(private readonly pdfService: PdfService) {}

  // POST /api/v1/pdf/extract  — upload PDF + run LLM extraction
  @Post('extract')
  @UseInterceptors(
    FileInterceptor('pdf', {
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_, file, cb) => {
        if (file.mimetype !== 'application/pdf') {
          return cb(
            new BadRequestException('Only PDF files are accepted.'),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async extractPdf(@UploadedFile() file: Express.Multer.File) {
    console.log('FILE RECEIVED:', file?.originalname);
    console.log('SIZE:', file?.size);
    console.log('MIMETYPE:', file?.mimetype);
    if (!file) throw new BadRequestException('No file uploaded.');
    return this.pdfService.processPdf(file);
  }

  // GET /api/v1/pdf/template  — download the DOCX template
  @Get('template')
  downloadTemplate(@Res() res: Response) {
    const templatePath = path.join(
      process.cwd(),
      'assets',
      'HealthShield_Application_Template.docx',
    );
    if (!fs.existsSync(templatePath)) {
      throw new BadRequestException('Template file not found on server.');
    }
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="HealthShield_Application_Template.docx"',
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    fs.createReadStream(templatePath).pipe(res);
  }
}
