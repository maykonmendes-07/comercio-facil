import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CloseCashDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O valor contado deve ter no máximo 2 casas decimais.' })
  @Min(0, { message: 'O valor contado em dinheiro não pode ser negativo.' })
  countedCash: number;

  @IsString()
  @IsOptional()
  notes?: string;
}
