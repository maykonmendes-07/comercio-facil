import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateManagerDto {
  @IsNotEmpty({ message: 'O ID do comércio (tenantId) é obrigatório.' })
  @IsString({ message: 'O tenantId deve ser um texto válido.' })
  tenantId: string;

  @IsNotEmpty({ message: 'O nome do Gerenciador é obrigatório.' })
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
