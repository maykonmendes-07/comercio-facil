import { IsNotEmpty, IsNumber, IsPositive, IsString, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class AdjustLossDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'A quantidade de perda deve ter no máximo 3 casas decimais (kg/un).' })
  @IsPositive({ message: 'A quantidade de perda deve ser estritamente maior que zero.' })
  quantity: number;

  @IsString({ message: 'A justificativa da perda/avaria é obrigatória.' })
  @IsNotEmpty({ message: 'A justificativa não pode ser vazia.' })
  @MinLength(3, { message: 'A justificativa deve conter no mínimo 3 caracteres.' })
  reason: string;
}
