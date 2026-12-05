import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

function trimString() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
}

export class UpdateStoreProfileDto {
  @trimString()
  @IsString()
  @MaxLength(500)
  @ValidateIf(
    (o: UpdateStoreProfileDto) =>
      typeof o.logoUrl === 'string' && o.logoUrl.length > 0,
  )
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  logoUrl!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @trimString()
  @IsString()
  @MaxLength(400)
  subtitle!: string;

  @trimString()
  @IsString()
  @MaxLength(200)
  footerLine!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  browserTitle!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  collectionsTitle!: string;

  @trimString()
  @IsString()
  @MaxLength(400)
  collectionsSubtitle!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  collectionsCta!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  bestSellersTitle!: string;

  @trimString()
  @IsString()
  @MaxLength(400)
  bestSellersSubtitle!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  bestSellersCta!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  instagramTitle!: string;

  @trimString()
  @IsString()
  @MaxLength(400)
  instagramSubtitle!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  instagramCta!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  questionTitle!: string;

  @trimString()
  @IsString()
  @MaxLength(500)
  questionBody!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  questionCta!: string;

  @trimString()
  @IsString()
  @MaxLength(400)
  shopSubtitle!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  shopHelpTitle!: string;

  @trimString()
  @IsString()
  @MaxLength(500)
  shopHelpBody!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  shopHelpCta!: string;

  @trimString()
  @IsString()
  @Matches(/^\d{8,15}$/, {
    message: 'whatsappNumber must be 8–15 digits with no spaces or symbols',
  })
  whatsappNumber!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  whatsappDisplay!: string;

  @trimString()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  instagramHandle!: string;

  @trimString()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(300)
  instagramUrl!: string;

  @trimString()
  @IsEmail()
  @MaxLength(120)
  email!: string;

  @trimString()
  @IsString()
  @MaxLength(120)
  whatsappGreeting!: string;
}
