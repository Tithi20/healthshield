import { Module } from '@nestjs/common';
import { PmController } from './pm.controller';
import { PmService } from './pm.service';
import { LlmModule } from '../llm/llm.module';
import { NotificationModule } from '../notifications/notification.module';

@Module({
  imports: [LlmModule, NotificationModule], // NotificationModule provides NotificationService
  controllers: [PmController],
  providers: [PmService],
})
export class PmModule {}
