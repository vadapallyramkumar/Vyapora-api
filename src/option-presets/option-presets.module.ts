import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OptionPresetsController } from './option-presets.controller';
import { OptionPresetsService } from './option-presets.service';

@Module({
  imports: [AuthModule],
  controllers: [OptionPresetsController],
  providers: [OptionPresetsService],
  exports: [OptionPresetsService],
})
export class OptionPresetsModule {}
