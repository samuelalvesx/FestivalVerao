import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({
    example: 'Carlos Eduardo da Silva',
    description: 'Nome completo do representante maior de 18 anos',
  })
  @IsString()
  @IsNotEmpty({ message: 'Nome completo é obrigatório.' })
  @MinLength(3, { message: 'Nome completo deve ter pelo menos 3 caracteres.' })
  @MaxLength(150, { message: 'Nome completo deve ter no máximo 150 caracteres.' })
  nomeCompleto!: string;

  @ApiProperty({
    example: '52998224725',
    description: 'CPF válido do representante (com ou sem máscara)',
  })
  @IsString()
  @IsNotEmpty({ message: 'CPF é obrigatório.' })
  @MaxLength(14, { message: 'CPF deve ter no máximo 14 caracteres.' })
  cpf!: string;

  @ApiProperty({
    example: 'carlos@email.com',
    description: 'E-mail único usado para login do representante',
  })
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(180, { message: 'E-mail deve ter no máximo 180 caracteres.' })
  email!: string;

  @ApiProperty({
    example: '1995-05-14',
    description: 'Data de nascimento no formato YYYY-MM-DD (obrigatório >= 18 anos)',
  })
  @IsDateString({}, { message: 'Informe uma data de nascimento válida (YYYY-MM-DD).' })
  dataNascimento!: string;

  @ApiProperty({
    example: 'SenhaForte123',
    minLength: 8,
    maxLength: 100,
    description: 'Senha de acesso com no mínimo 8 caracteres',
  })
  @IsString()
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(100, { message: 'A senha deve ter no máximo 100 caracteres.' })
  senha!: string;
}
