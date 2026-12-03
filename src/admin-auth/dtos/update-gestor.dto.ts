import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateGestorDto {
  @ApiPropertyOptional({ example: 'Ernane Silva Coordenador' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Nome deve ter pelo menos 3 caracteres.' })
  @MaxLength(150, { message: 'Nome deve ter no máximo 150 caracteres.' })
  nome?: string;

  @ApiPropertyOptional({
    example: 'NovaSenhaForte123',
    minLength: 8,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(100, { message: 'A senha deve ter no máximo 100 caracteres.' })
  senha?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean({ message: 'ativo deve ser booleano.' })
  ativo?: boolean;
}
