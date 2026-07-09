import { Module } from '@nestjs/common';
import { LlmService } from './llm.services';

@Module({
  providers: [LlmService],
  exports: [LlmService],   // exported so PdfModule can inject it
})
export class LlmModule {}