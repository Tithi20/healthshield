import { Module } from '@nestjs/common';
import { MmController } from './mm.controller';
import { MmService } from './mm.service';
import { LlmModule } from '../llm/llm.module';
import { NotificationModule } from '../notifications/notification.module';

@Module({
  imports: [LlmModule, NotificationModule],
  controllers: [MmController],
  providers: [MmService],
})
export class MmModule {}
