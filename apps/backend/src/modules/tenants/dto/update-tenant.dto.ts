import { IsString, IsOptional, MaxLength, IsBoolean } from 'class-validator';

export class UpdateTenantDto {
  @IsOptional()
  @IsString({ message: 'A razão social deve ser um texto válido.' })
  @MaxLength(150, { message: 'A razão social não pode ultrapassar 150 caracteres.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'O nome fantasia deve ser um texto válido.' })
  @MaxLength(150, { message: 'O nome fantasia não pode ultrapassar 150 caracteres.' })
  tradeName?: string;

  @IsOptional()
  @IsString({ message: 'O documento (CNPJ/CPF) deve ser um texto válido.' })
  @MaxLength(20, { message: 'O documento não pode ultrapassar 20 caracteres.' })
  document?: string;

  @IsOptional()
  @IsString({ message: 'O slug deve ser um texto válido.' })
  @MaxLength(80, { message: 'O slug não pode ultrapassar 80 caracteres.' })
  slug?: string;

  @IsOptional()
  @IsBoolean({ message: 'O status ativo/inativo deve ser um booleano.' })
  isActive?: boolean;
}
