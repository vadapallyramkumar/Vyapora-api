import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateOptionPresetDto,
  UpdateOptionPresetDto,
} from './dto/option-preset.dto';

function parseValues(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(parsed.map((v) => String(v ?? '').trim()).filter(Boolean)),
    ];
  } catch {
    return [];
  }
}

function mapPreset(row: {
  id: string;
  name: string;
  optionName: string;
  values: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    optionName: row.optionName,
    values: parseValues(row.values),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class OptionPresetsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.optionPreset.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map(mapPreset);
  }

  async create(body: CreateOptionPresetDto) {
    const values = this.normalizeValues(body.values);
    const row = await this.prisma.optionPreset.create({
      data: {
        name: body.name.trim(),
        optionName: body.optionName.trim(),
        values: JSON.stringify(values),
        sortOrder: body.sortOrder ?? 0,
      },
    });
    return mapPreset(row);
  }

  async update(id: string, body: UpdateOptionPresetDto) {
    const existing = await this.prisma.optionPreset.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Option preset not found');

    try {
      const row = await this.prisma.optionPreset.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.optionName !== undefined
            ? { optionName: body.optionName.trim() }
            : {}),
          ...(body.values !== undefined
            ? { values: JSON.stringify(this.normalizeValues(body.values)) }
            : {}),
          ...(body.sortOrder !== undefined
            ? { sortOrder: body.sortOrder }
            : {}),
        },
      });
      return mapPreset(row);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new NotFoundException('Option preset not found');
      }
      throw e;
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.optionPreset.delete({ where: { id } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new NotFoundException('Option preset not found');
      }
      throw e;
    }
  }

  private normalizeValues(values: string[]) {
    const next = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
    if (next.length === 0) {
      throw new BadRequestException('values must include at least one entry');
    }
    return next;
  }
}
