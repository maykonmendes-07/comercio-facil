import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTenantDto {
  @IsNotEmpty({ message: 'A razão social do comércio é obrigatória.' })
  @IsString({ message: 'A razão social deve ser um texto válido.' })
  @MaxLength(150, { message: 'A razão social não pode ultrapassar 150 caracteres.' })
  name: string;

  @IsOptional()
  @IsString({ message: 'O nome fantasia deve ser um texto válido.' })
  @MaxLength(150, { message: 'O nome fantasia não pode ultrapassar 150 caracteres.' })
  tradeName?: string;

  @IsNotEmpty({ message: 'O identificador único (slug) é obrigatório.' })
  @IsString({ message: 'O slug deve ser um texto válido.' })
  @MaxLength(80, { message: 'O slug não pode ultrapassar 80 caracteres.' })
  slug: string;

  @IsOptional()
  @IsString({ message: 'O documento (CNPJ/CPF) deve ser um texto válido.' })
  @MaxLength(20, { message: 'O documento não pode ultrapassar 20 caracteres.' })
  document?: string;

  // Dados do Usuário Gerenciador inicial
  @IsNotEmpty({ message: 'O nome do Gerenciador é obrigatório.' })
  @IsString({ message: 'O nome do Gerenciador deve ser um texto válido.' })
  @MaxLength(100, { message: 'O nome do Gerenciador não pode ultrapassar 100 caracteres.' })
  managerName: string;

  @IsNotEmpty({ message: 'O e-mail do Gerenciador é obrigatório.' })
  @IsEmail({}, { message: 'O e-mail do Gerenciador deve ter um formato válido.' })
  managerEmail: string;

  @IsNotEmpty({ message: 'A senha do Gerenciador é obrigatória.' })
  @IsString({ message: 'A senha do Gerenciador deve ser um texto válido.' })
  @MinLength(6, { message: 'A senha do Gerenciador deve conter no mínimo 6 caracteres.' })
  managerPassword: string;
}
