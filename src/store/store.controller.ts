import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UpdateStoreProfileDto } from './dto/update-store-profile.dto';
import { StoreService } from './store.service';

@Controller('store')
export class StoreController {
  constructor(private readonly store: StoreService) {}

  @Get()
  async getProfile() {
    const data = await this.store.getProfile();
    return { success: true, data, message: 'Store profile' };
  }

  @Patch()
  @UseGuards(JwtAuthGuard)
  async patchProfile(@Body() body: UpdateStoreProfileDto) {
    const data = await this.store.updateProfile(body);
    return { success: true, data, message: 'Store profile saved' };
  }
}
