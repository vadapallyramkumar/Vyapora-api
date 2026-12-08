import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateOptionPresetDto,
  UpdateOptionPresetDto,
} from './dto/option-preset.dto';
import { OptionPresetsService } from './option-presets.service';

@Controller('option-presets')
export class OptionPresetsController {
  constructor(private readonly presets: OptionPresetsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async list() {
    const data = await this.presets.list();
    return { data };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(201)
  async create(@Body() body: CreateOptionPresetDto) {
    const data = await this.presets.create(body);
    return { data };
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(@Param('id') id: string, @Body() body: UpdateOptionPresetDto) {
    const data = await this.presets.update(id, body);
    return { data };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.presets.remove(id);
  }
}
