import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum PaymentMethodDto {
  CASH = 'CASH',
  PIX = 'PIX',
  DEBIT_CARD = 'DEBIT_CARD',
  CREDIT_CARD = 'CREDIT_CARD',
  FIADO = 'FIADO',
}

export class SaleItemInputDto {
  @IsString({ message: 'O ID do produto é obrigatório.' })
  @IsNotEmpty({ message: 'O ID do produto não pode ser vazio.' })
  productId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'A quantidade deve ter no máximo 3 casas decimais (kg/un).' })
  @IsPositive({ message: 'A quantidade deve ser maior que zero.' })
  quantity: number;
}

export class SalePaymentInputDto {
  @IsEnum(PaymentMethodDto, { message: 'Meio de pagamento inválido.' })
  method: PaymentMethodDto;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O valor do pagamento deve ter no máximo 2 casas decimais.' })
  @IsPositive({ message: 'O valor do pagamento deve ser maior que zero.' })
  amount: number;
}

export class CreateSaleDto {
  @IsArray({ message: 'Os itens da venda devem ser informados como array.' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @IsArray({ message: 'Os pagamentos da venda devem ser informados como array.' })
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];

  @IsString()
  @IsOptional()
  customerId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'O desconto não pode ser negativo.' })
  @IsOptional()
  discount?: number;

  @IsString()
  @IsOptional()
  idempotencyKey?: string;
}
