import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class IntegranteInputDto {
  @ApiProperty({
    example: 'Ana Beatriz Costa',
    description: 'Nome completo do atleta integrante',
  })
  @IsString()
  @IsNotEmpty({ message: 'Nome completo do integrante é obrigatório.' })
  @MinLength(3, {
    message: 'Nome completo do integrante deve ter pelo menos 3 caracteres.',
  })
  @MaxLength(150, {
    message: 'Nome completo do integrante deve ter no máximo 150 caracteres.',
  })
  nomeCompleto!: string;

  @ApiProperty({
    example: '52998224725',
    description: 'CPF válido do integrante (com ou sem máscara)',
  })
  @IsString()
  @IsNotEmpty({ message: 'CPF do integrante é obrigatório.' })
  @MaxLength(14, { message: 'CPF deve ter no máximo 14 caracteres.' })
  cpf!: string;

  @ApiProperty({
    example: '2005-03-20',
    description: 'Data de nascimento no formato YYYY-MM-DD',
  })
  @IsDateString(
    {},
    { message: 'Informe uma data de nascimento válida (YYYY-MM-DD).' },
  )
  dataNascimento!: string;

  @ApiProperty({
    example: '(22) 99999-1234',
    description:
      'Telefone de contato do atleta (ou do responsável legal se menor de 18 anos)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Telefone de contato do integrante é obrigatório.' })
  @MinLength(8, {
    message: 'Telefone de contato deve ter pelo menos 8 caracteres.',
  })
  @MaxLength(20, {
    message: 'Telefone de contato deve ter no máximo 20 caracteres.',
  })
  telefoneContato!: string;

  @ApiProperty({
    example: 'atleta@email.com',
    description:
      'E-mail de contato do atleta (ou do responsável legal se menor de 18 anos)',
  })
  @IsEmail({}, { message: 'Informe um e-mail de contato válido.' })
  @MaxLength(180, {
    message: 'E-mail de contato deve ter no máximo 180 caracteres.',
  })
  emailContato!: string;

  @ApiProperty({
    example: 'Rua das Flores, 120 - Centro, Saquarema',
    description: 'Endereço do integrante (máximo de 191 caracteres)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Endereço do integrante é obrigatório.' })
  @MinLength(5, {
    message: 'Endereço do integrante deve ter pelo menos 5 caracteres.',
  })
  @MaxLength(191, {
    message: 'Endereço do integrante deve ter no máximo 191 caracteres.',
  })
  endereco!: string;

  @ApiPropertyOptional({
    example: 'Marcos Paulo Costa',
    description: 'Nome completo do responsável legal (obrigatório para menores)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150, {
    message: 'Nome do responsável deve ter no máximo 150 caracteres.',
  })
  responsavelNome?: string;

  @ApiPropertyOptional({
    example: '39053344705',
    description:
      'CPF válido do responsável legal (obrigatório para menores e diferente do CPF do atleta)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(14, {
    message: 'CPF do responsável deve ter no máximo 14 caracteres.',
  })
  responsavelCpf?: string;
}

export class CreateInscricaoDto {
  @ApiProperty({
    example: '7f2e7f42-2e6d-4d68-a89c-8a9b7b0b1234',
    description: 'UUID v4 da categoria escolhida',
  })
  @IsUUID('4', { message: 'categoriaId deve ser um UUID válido.' })
  categoriaId!: string;

  @ApiProperty({
    example: true,
    description:
      'Indica se o representante autenticado faz parte da equipe como Integrante 1',
  })
  @IsBoolean({ message: 'representanteNaEquipe deve ser booleano.' })
  representanteNaEquipe!: boolean;

  @ApiProperty({
    example: '(22) 99888-7766',
    description: 'Telefone de contato do representante',
  })
  @IsString()
  @IsNotEmpty({ message: 'Telefone do representante é obrigatório.' })
  @MinLength(8, {
    message: 'Telefone do representante deve ter pelo menos 8 caracteres.',
  })
  @MaxLength(20, {
    message: 'Telefone do representante deve ter no máximo 20 caracteres.',
  })
  representanteTelefone!: string;

  @ApiPropertyOptional({
    example: 'Fúria de Saquarema',
    description:
      'Nome da equipe (obrigatório para categorias com 4 ou mais atletas)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150, {
    message: 'Nome da equipe deve ter no máximo 150 caracteres.',
  })
  nomeEquipe?: string;

  @ApiProperty({
    example: true,
    description: 'Aceite explícito do regulamento e dos termos LGPD',
  })
  @IsBoolean({ message: 'aceiteTermosLgpd deve ser booleano.' })
  @Equals(true, {
    message: 'É obrigatório aceitar o regulamento e o termo LGPD.',
  })
  aceiteTermosLgpd!: boolean;

  @ApiProperty({
    type: [IntegranteInputDto],
    description:
      'Lista ordenada dos integrantes conforme tamanhoEquipe da categoria (1, 2, 4 ou 6)',
  })
  @IsArray({ message: 'integrantes deve ser uma lista.' })
  @ArrayMinSize(1, { message: 'Informe pelo menos 1 integrante.' })
  @ArrayMaxSize(6, { message: 'Máximo de 6 integrantes por equipe.' })
  @ValidateNested({ each: true })
  @Type(() => IntegranteInputDto)
  integrantes!: IntegranteInputDto[];
}
