import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum ProductUnitDto {
  UN = 'UN',
  KG = 'KG',
  L = 'L',
  PACK = 'PACK',
}

export class CreateProductDto {
  @IsString({ message: 'O nome do produto deve ser texto.' })
  @IsNotEmpty({ message: 'O nome do produto é obrigatório.' })
  name: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  barcode?: string;

  @IsEnum(ProductUnitDto, {
    message: 'Unidade de medida inválida. Use UN, KG, L ou PACK.',
  })
  unit: ProductUnitDto;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O preço base deve ter no máximo 2 casas decimais.' })
  @IsPositive({ message: 'O preço de venda deve ser maior que zero.' })
  price: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O preço de custo deve ter no máximo 2 casas decimais.' })
  @Min(0, { message: 'O preço de custo não pode ser negativo.' })
  @IsOptional()
  costPrice?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'O estoque atual deve ter no máximo 3 casas decimais (kg/l/un).' })
  @IsOptional()
  currentStock?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'O estoque mínimo deve ter no máximo 3 casas decimais.' })
  @Min(0, { message: 'O estoque mínimo não pode ser negativo.' })
  @IsOptional()
  minStock?: number;
}
