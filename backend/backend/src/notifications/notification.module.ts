import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';

@Module({
  providers: [NotificationService],
  exports: [NotificationService], // exported so PmModule and MmModule can inject it
})
export class NotificationModule {}
