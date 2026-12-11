import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsNotEmpty({ message: 'A nova senha é obrigatória.' })
  @IsString({ message: 'A nova senha deve ser um texto válido.' })
  @MinLength(6, { message: 'A nova senha deve conter no mínimo 6 caracteres.' })
  newPassword: string;
}
