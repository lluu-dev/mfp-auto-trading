import { Module } from '@nestjs/common';
import { Stock_1m_SService } from './mfp-data.service';
import { MfpDataController } from './mfp-data.controller';

@Module({
  controllers: [MfpDataController],
  providers: [Stock_1m_SService],
})
export class MfpDataModule {}
