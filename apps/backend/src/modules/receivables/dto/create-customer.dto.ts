import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCustomerDto {
  @IsString({ message: 'O nome do cliente deve ser um texto válido.' })
  @IsNotEmpty({ message: 'O nome do cliente é obrigatório.' })
  name: string;

  @IsOptional()
  @IsString({ message: 'O telefone deve ser um texto válido.' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'O documento deve ser um texto válido.' })
  document?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'O limite de crédito deve ter no máximo 2 casas decimais.' })
  @Min(0, { message: 'O limite de crédito não pode ser negativo.' })
  creditLimit?: number;
}
