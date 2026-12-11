import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '@prisma/client';

export class PayCustomerDebtDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O valor do pagamento deve ter no máximo 2 casas decimais.' })
  @IsPositive({ message: 'O valor do pagamento deve ser maior que zero.' })
  amount: number;

  @IsEnum(PaymentMethod, { message: 'Meio de pagamento inválido.' })
  @IsNotEmpty({ message: 'O meio de pagamento é obrigatório.' })
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString({ message: 'A observação deve ser um texto válido.' })
  notes?: string;
}
