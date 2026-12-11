import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString({ message: 'O nome deve ser um texto válido.' })
  @MaxLength(100, { message: 'O nome não pode exceder 100 caracteres.' })
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Formato de e-mail inválido.' })
  email?: string;

  @IsOptional()
  @IsString({ message: 'A senha deve ser um texto válido.' })
  @MinLength(6, { message: 'A senha deve conter no mínimo 6 caracteres.' })
  password?: string;
}
