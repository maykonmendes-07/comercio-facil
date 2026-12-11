import { IsEnum, IsNotEmpty, IsNumber, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export enum CashMovementTypeDto {
  SUPPLY = 'SUPPLY', // Suprimento (entrada avulsa de troco)
  BLEED = 'BLEED',   // Sangria (retirada de caixa)
}

export class CashMovementDto {
  @IsEnum(CashMovementTypeDto, { message: 'Tipo deve ser SUPPLY (Suprimento) ou BLEED (Sangria).' })
  type: CashMovementTypeDto;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'O valor da movimentação deve ser maior que zero.' })
  amount: number;

  @IsString()
  @IsNotEmpty({ message: 'A justificativa ou motivo da movimentação é obrigatória.' })
  reason: string;
}
