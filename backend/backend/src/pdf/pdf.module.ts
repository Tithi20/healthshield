import { Module } from '@nestjs/common';
import { PdfController } from './pdf.controller';
import { PdfService } from './pdf.service';
import { LlmModule } from '../llm/llm.module';

@Module({
  imports: [LlmModule],         // brings LlmService in
  controllers: [PdfController],
  providers: [PdfService],
})
export class PdfModule {}