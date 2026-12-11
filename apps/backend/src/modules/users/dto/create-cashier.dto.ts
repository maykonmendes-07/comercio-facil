import { IsEmail, IsNotEmpty, IsString, MinLength, MaxLength } from 'class-validator';

export class CreateCashierDto {
  @IsNotEmpty({ message: 'O nome do operador de caixa é obrigatório.' })
  @IsString({ message: 'O nome deve ser um texto válido.' })
  @MaxLength(100, { message: 'O nome não pode exceder 100 caracteres.' })
  name: string;

  @IsNotEmpty({ message: 'O e-mail é obrigatório.' })
  @IsEmail({}, { message: 'Formato de e-mail inválido.' })
  email: string;

  @IsNotEmpty({ message: 'A senha é obrigatória.' })
  @IsString({ message: 'A senha deve ser um texto válido.' })
  @MinLength(6, { message: 'A senha deve conter no mínimo 6 caracteres.' })
  password: string;
}
