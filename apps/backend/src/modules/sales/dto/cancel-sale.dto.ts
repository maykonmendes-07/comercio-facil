import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class CancelSaleDto {
  @IsString({ message: 'O motivo do cancelamento deve ser um texto.' })
  @IsNotEmpty({ message: 'O motivo do cancelamento é obrigatório para fins de auditoria.' })
  @MinLength(3, { message: 'O motivo deve conter no mínimo 3 caracteres.' })
  reason: string;
}
