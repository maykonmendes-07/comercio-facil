import { IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class OpenCashDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O fundo de troco deve ter no máximo 2 casas decimais.' })
  @IsPositive({ message: 'O fundo de troco inicial deve ser maior que zero.' })
  initialFloat: number;

  @IsString()
  @IsOptional()
  notes?: string;
}
