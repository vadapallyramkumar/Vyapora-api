import type { StoreSetting } from '@prisma/client';

export function mapStoreProfile(row: StoreSetting) {
  return {
    logoUrl: row.logoUrl,
    name: row.name,
    subtitle: row.subtitle,
    footerLine: row.footerLine,
    browserTitle: row.browserTitle,
    collectionsTitle: row.collectionsTitle,
    collectionsSubtitle: row.collectionsSubtitle,
    collectionsCta: row.collectionsCta,
    bestSellersTitle: row.bestSellersTitle,
    bestSellersSubtitle: row.bestSellersSubtitle,
    bestSellersCta: row.bestSellersCta,
    instagramTitle: row.instagramTitle,
    instagramSubtitle: row.instagramSubtitle,
    instagramCta: row.instagramCta,
    questionTitle: row.questionTitle,
    questionBody: row.questionBody,
    questionCta: row.questionCta,
    shopSubtitle: row.shopSubtitle,
    shopHelpTitle: row.shopHelpTitle,
    shopHelpBody: row.shopHelpBody,
    shopHelpCta: row.shopHelpCta,
    whatsappNumber: row.whatsappNumber,
    whatsappDisplay: row.whatsappDisplay,
    instagramHandle: row.instagramHandle,
    instagramUrl: row.instagramUrl,
    email: row.email,
    whatsappGreeting: row.whatsappGreeting,
    brandColor: row.brandColor,
    brandColorDark: row.brandColorDark,
    backgroundColor: row.backgroundColor,
    accentColor: row.accentColor,
    accentSoftColor: row.accentSoftColor,
    borderColor: row.borderColor,
    inkColor: row.inkColor,
    skuPrefix: row.skuPrefix ?? '',
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type MappedStoreProfile = ReturnType<typeof mapStoreProfile>;
