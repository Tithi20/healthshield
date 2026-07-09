import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { PdfModule } from './pdf/pdf.module';
import { ApplicationsModule } from './applications/applications.module';
import { LlmModule } from './llm/llm.module';
import { PmModule } from './pm/pm.module';
import { NotificationModule } from './notifications/notification.module';
import { MmModule } from './mm/mm.module';
import { UnderwritingModule } from './underwriting/underwriting.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MulterModule.register({ storage: memoryStorage() }),

    DatabaseModule,
    AuthModule,
    LlmModule,
    PdfModule,
    ApplicationsModule,
    NotificationModule, // email notifications — registered before PmModule uses it
    UnderwritingModule,
    PmModule,
    MmModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
