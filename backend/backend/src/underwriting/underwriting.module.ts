import { Global, Module } from '@nestjs/common';
import { UnderwritingService } from './underwriting.service';

/**
 * @Global() means UnderwritingService is available for injection
 * throughout the entire application once this module is imported
 * in AppModule — no need to add it to PmModule.imports or MmModule.imports.
 */
@Global()
@Module({
  providers: [UnderwritingService],
  exports: [UnderwritingService],
})
export class UnderwritingModule {}
