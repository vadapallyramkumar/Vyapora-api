import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateStoreProfileDto } from './dto/update-store-profile.dto';
import { mapStoreProfile } from './store.mappers';

const SETTINGS_ID = 'default';

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile() {
    const row = await this.ensureSettings();
    return mapStoreProfile(row);
  }

  async updateProfile(body: UpdateStoreProfileDto) {
    await this.ensureSettings();
    const row = await this.prisma.storeSetting.update({
      where: { id: SETTINGS_ID },
      data: {
        logoUrl: body.logoUrl,
        name: body.name,
        subtitle: body.subtitle,
        footerLine: body.footerLine,
        browserTitle: body.browserTitle,
        collectionsTitle: body.collectionsTitle,
        collectionsSubtitle: body.collectionsSubtitle,
        collectionsCta: body.collectionsCta,
        bestSellersTitle: body.bestSellersTitle,
        bestSellersSubtitle: body.bestSellersSubtitle,
        bestSellersCta: body.bestSellersCta,
        instagramTitle: body.instagramTitle,
        instagramSubtitle: body.instagramSubtitle,
        instagramCta: body.instagramCta,
        questionTitle: body.questionTitle,
        questionBody: body.questionBody,
        questionCta: body.questionCta,
        shopSubtitle: body.shopSubtitle,
        shopHelpTitle: body.shopHelpTitle,
        shopHelpBody: body.shopHelpBody,
        shopHelpCta: body.shopHelpCta,
        whatsappNumber: body.whatsappNumber,
        whatsappDisplay: body.whatsappDisplay,
        instagramHandle: body.instagramHandle,
        instagramUrl: body.instagramUrl,
        email: body.email,
        whatsappGreeting: body.whatsappGreeting,
        brandColor: body.brandColor,
        brandColorDark: body.brandColorDark,
        backgroundColor: body.backgroundColor,
        accentColor: body.accentColor,
        accentSoftColor: body.accentSoftColor,
        borderColor: body.borderColor,
        inkColor: body.inkColor,
        ...(body.skuPrefix !== undefined ? { skuPrefix: body.skuPrefix } : {}),
      },
    });
    return mapStoreProfile(row);
  }

  private async ensureSettings() {
    const existing = await this.prisma.storeSetting.findUnique({
      where: { id: SETTINGS_ID },
    });
    if (existing) return existing;

    try {
      return await this.prisma.storeSetting.create({
        data: { id: SETTINGS_ID },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const row = await this.prisma.storeSetting.findUnique({
          where: { id: SETTINGS_ID },
        });
        if (row) return row;
      }
      throw e;
    }
  }
}
