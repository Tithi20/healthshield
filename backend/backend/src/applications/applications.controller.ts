import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import express from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { ApplicationsService } from './applications.service';
import * as fs from 'fs';
import * as path from 'path';

@Controller('api/v1/applications')
@UseGuards(JwtAuthGuard)
export class ApplicationsController {
  constructor(private readonly appService: ApplicationsService) {}

  @Get('dashboard-stats')
  getDashboardStats(@Request() req: any) {
    return this.appService.getDashboardStats(req.user.sub);
  }

  @Get()
  getAll(@Request() req: any) {
    return this.appService.getAllForApplicant(req.user.sub);
  }

  @Get(':id/fields')
  getApplicationFields(@Param('id') id: string, @Request() req: any) {
    return this.appService.getApplicationFields(id, req.user.sub);
  }

  // GET /api/v1/applications/:id/pdf
  // Streams the stored PDF. Accessible by:
  //  - the applicant who owns the application
  //  - any Policy Manager (role = policy_manager)
  //  - any Main Manager (role = main_manager)
  // Ownership check is now role-aware instead of always requiring
  // applicant_id to match the caller — see applications.service.ts
  @Get(':id/pdf')
  async getPdf(
    @Param('id') id: string,
    @Request() req: any,
    @Res() res: express.Response,
  ) {
    const { pdfPath, pdfOriginalName } = this.appService.getApplicationPdfPath(
      id,
      req.user.sub,
      req.user.role,
    );

    const absolutePath = path.join(process.cwd(), pdfPath);

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ message: 'PDF file not found on server.' });
    }

    const stat = fs.statSync(absolutePath);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', stat.size);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${pdfOriginalName ?? 'application.pdf'}"`,
    );

    fs.createReadStream(absolutePath).pipe(res);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('pdf', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  create(
    @UploadedFile() file: Express.Multer.File,
    @Body('data') dataJson: string,
    @Request() req: any,
  ) {
    const data = JSON.parse(dataJson);
    return this.appService.createApplication(req.user.sub, file, data);
  }

  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('pdf', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  update(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('data') dataJson: string,
    @Request() req: any,
  ) {
    const data = JSON.parse(dataJson);
    return this.appService.updateApplication(id, req.user.sub, file, data);
  }
}