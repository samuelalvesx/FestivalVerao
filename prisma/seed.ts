import { AdminRole, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export interface SeedModalidadeInput {
  nome: string;
  slug: string;
  local: string;
  dataResumo: string;
  horarioResumo: string;
  contatoNome: string;
  contatoWhatsapp: string;
  categorias: Array<{
    nome: string;
    slug: string;
    tamanhoEquipe: number;
    limiteVagas: number;
    idadeMinima?: number;
    idadeMaxima?: number;
  }>;
}

export const MODALIDADES_INICIAIS: SeedModalidadeInput[] = [
  {
    nome: 'Altinha',
    slug: 'altinha',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '10/01',
    horarioResumo: 'Início às 08:00h',
    contatoNome: 'Organização Festival de Verão',
    contatoWhatsapp: '5522999844441',
    categorias: [
      {
        nome: 'Quarteto (Masculino, Feminino ou Unissex)',
        slug: 'altinha-quarteto-unissex',
        tamanhoEquipe: 4,
        limiteVagas: 16,
      },
    ],
  },
  {
    nome: 'Futmesa',
    slug: 'futmesa',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '10/01',
    horarioResumo: 'Início às 10:00h',
    contatoNome: 'Organização Festival de Verão',
    contatoWhatsapp: '5522999844441',
    categorias: [
      {
        nome: 'Individual Masculino',
        slug: 'futmesa-individual-masculino',
        tamanhoEquipe: 1,
        limiteVagas: 16,
      },
      {
        nome: 'Dupla Masculino',
        slug: 'futmesa-dupla-masculino',
        tamanhoEquipe: 2,
        limiteVagas: 16,
      },
    ],
  },
  {
    nome: 'Futevôlei',
    slug: 'futevolei',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '11/01',
    horarioResumo: '08:00h (Escolinha e Feminino) / 10:00h (Open)',
    contatoNome: 'Organização Festival de Verão',
    contatoWhatsapp: '5522999844441',
    categorias: [
      {
        nome: 'Dupla Masculino Open',
        slug: 'futevolei-dupla-masculino-open',
        tamanhoEquipe: 2,
        limiteVagas: 16,
      },
      {
        nome: 'Dupla Feminina Iniciante',
        slug: 'futevolei-dupla-feminina-iniciante',
        tamanhoEquipe: 2,
        limiteVagas: 16,
      },
      {
        nome: 'Dupla Escolinha Masculina',
        slug: 'futevolei-dupla-escolinha-masculina',
        tamanhoEquipe: 2,
        limiteVagas: 16,
      },
    ],
  },
  {
    nome: 'Beach Tennis',
    slug: 'beach-tennis',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '17/01 e 18/01',
    horarioResumo: 'Início às 08:00h',
    contatoNome: 'Organização Festival de Verão',
    contatoWhatsapp: '5522999844441',
    categorias: [
      { nome: 'Dupla Masculina C', slug: 'bt-dupla-masculina-c', tamanhoEquipe: 2, limiteVagas: 16 },
      { nome: 'Dupla Masculina D', slug: 'bt-dupla-masculina-d', tamanhoEquipe: 2, limiteVagas: 16 },
      { nome: 'Dupla Masculina E', slug: 'bt-dupla-masculina-e', tamanhoEquipe: 2, limiteVagas: 16 },
      { nome: 'Dupla Feminina C', slug: 'bt-dupla-feminina-c', tamanhoEquipe: 2, limiteVagas: 16 },
      { nome: 'Dupla Feminina D', slug: 'bt-dupla-feminina-d', tamanhoEquipe: 2, limiteVagas: 16 },
      { nome: 'Dupla Feminina E', slug: 'bt-dupla-feminina-e', tamanhoEquipe: 2, limiteVagas: 16 },
    ],
  },
  {
    nome: 'Vôlei de Praia',
    slug: 'volei-de-praia',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '24/01 (Master e Intermediário) e 25/01 (Escolinha e Open)',
    horarioResumo: '08:00h e 10:00h',
    contatoNome: 'Organização Festival de Verão',
    contatoWhatsapp: '5522999844441',
    categorias: [
      { nome: 'Dupla Masculina Open', slug: 'volei-dupla-masculina-open', tamanhoEquipe: 2, limiteVagas: 12 },
      {
        nome: 'Dupla Masculina Master 40+',
        slug: 'volei-dupla-masculina-master-40',
        tamanhoEquipe: 2,
        limiteVagas: 12,
        idadeMinima: 40,
      },
      {
        nome: 'Dupla Masculina Intermediário',
        slug: 'volei-dupla-masculina-intermediario',
        tamanhoEquipe: 2,
        limiteVagas: 12,
      },
      {
        nome: 'Dupla Masculina Escolinha (8 a 15 anos)',
        slug: 'volei-dupla-masculina-escolinha',
        tamanhoEquipe: 2,
        limiteVagas: 12,
        idadeMinima: 8,
        idadeMaxima: 15,
      },
      { nome: 'Dupla Feminina Open', slug: 'volei-dupla-feminina-open', tamanhoEquipe: 2, limiteVagas: 12 },
      {
        nome: 'Dupla Feminina Master 40+',
        slug: 'volei-dupla-feminina-master-40',
        tamanhoEquipe: 2,
        limiteVagas: 12,
        idadeMinima: 40,
      },
      {
        nome: 'Dupla Feminina Intermediário',
        slug: 'volei-dupla-feminina-intermediario',
        tamanhoEquipe: 2,
        limiteVagas: 12,
      },
      {
        nome: 'Dupla Feminina Escolinha (8 a 15 anos)',
        slug: 'volei-dupla-feminina-escolinha',
        tamanhoEquipe: 2,
        limiteVagas: 12,
        idadeMinima: 8,
        idadeMaxima: 15,
      },
    ],
  },
  {
    nome: 'Bodyboard',
    slug: 'bodyboard',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '31/01',
    horarioResumo: 'Início às 08:00h',
    contatoNome: 'Adonai',
    contatoWhatsapp: '5521996858509',
    categorias: [
      { nome: 'Masculino Sub 12', slug: 'bodyboard-masculino-sub-12', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 12 },
      { nome: 'Masculino Sub 16', slug: 'bodyboard-masculino-sub-16', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 16 },
      { nome: 'Masculino Sub 18', slug: 'bodyboard-masculino-sub-18', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 18 },
      { nome: 'Feminino Sub 12', slug: 'bodyboard-feminino-sub-12', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 12 },
      { nome: 'Feminino Sub 16', slug: 'bodyboard-feminino-sub-16', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 16 },
      { nome: 'Feminino Sub 18', slug: 'bodyboard-feminino-sub-18', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 18 },
    ],
  },
  {
    nome: 'Surf',
    slug: 'surf',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '01/02',
    horarioResumo: 'Início às 07:30h',
    contatoNome: 'Eduarda',
    contatoWhatsapp: '5522999795311',
    categorias: [
      { nome: 'Masculino Sub 12', slug: 'surf-masculino-sub-12', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 12 },
      { nome: 'Masculino Sub 18', slug: 'surf-masculino-sub-18', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 18 },
      { nome: 'Masculino Open', slug: 'surf-masculino-open', tamanhoEquipe: 1, limiteVagas: 32 },
      { nome: 'Masculino Master', slug: 'surf-masculino-master', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Masculino Longboard', slug: 'surf-masculino-longboard', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Feminino Sub 12', slug: 'surf-feminino-sub-12', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 12 },
      { nome: 'Feminino Sub 18', slug: 'surf-feminino-sub-18', tamanhoEquipe: 1, limiteVagas: 24, idadeMaxima: 18 },
      { nome: 'Feminino Open', slug: 'surf-feminino-open', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Feminino Master', slug: 'surf-feminino-master', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Feminino Longboard', slug: 'surf-feminino-longboard', tamanhoEquipe: 1, limiteVagas: 24 },
    ],
  },
  {
    nome: 'Skimboard',
    slug: 'skimboard',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '07/02',
    horarioResumo: 'Início às 08:00h',
    contatoNome: 'Théo',
    contatoWhatsapp: '5522998998222',
    categorias: [
      { nome: 'Iniciante', slug: 'skimboard-iniciante', tamanhoEquipe: 1, limiteVagas: 32 },
      { nome: 'Open', slug: 'skimboard-open', tamanhoEquipe: 1, limiteVagas: 32 },
    ],
  },
  {
    nome: 'Canoa OC6',
    slug: 'canoa-oc6',
    local: 'Areal - Orla da Lagoa de Saquarema',
    dataResumo: '07/02',
    horarioResumo: 'Início às 07:00h',
    contatoNome: 'Ernane',
    contatoWhatsapp: '5521980955488',
    categorias: [
      { nome: 'Masculina Open', slug: 'canoa-oc6-masculina-open', tamanhoEquipe: 6, limiteVagas: 7 },
      { nome: 'Feminina Open', slug: 'canoa-oc6-feminina-open', tamanhoEquipe: 6, limiteVagas: 7 },
      { nome: 'Mista Open', slug: 'canoa-oc6-mista-open', tamanhoEquipe: 6, limiteVagas: 10 },
      { nome: 'Masculina 40+', slug: 'canoa-oc6-masculina-40', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 40 },
      { nome: 'Feminina 40+', slug: 'canoa-oc6-feminina-40', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 40 },
      { nome: 'Mista 40+', slug: 'canoa-oc6-mista-40', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 40 },
      { nome: 'Masculina 50+', slug: 'canoa-oc6-masculina-50', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 50 },
      { nome: 'Feminina 50+', slug: 'canoa-oc6-feminina-50', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 50 },
      { nome: 'Mista 50+', slug: 'canoa-oc6-mista-50', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 50 },
      { nome: 'Masculina 60+', slug: 'canoa-oc6-masculina-60', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 60 },
      { nome: 'Feminina 60+', slug: 'canoa-oc6-feminina-60', tamanhoEquipe: 6, limiteVagas: 7, idadeMinima: 60 },
      { nome: 'Mista 60+', slug: 'canoa-oc6-mista-60', tamanhoEquipe: 6, limiteVagas: 10, idadeMinima: 60 },
    ],
  },
  {
    nome: 'SUP',
    slug: 'sup',
    local: 'Areal - Orla da Lagoa de Saquarema',
    dataResumo: '07/02',
    horarioResumo: 'Início às 07:00h',
    contatoNome: 'Mauro',
    contatoWhatsapp: '5522981226492',
    categorias: [
      { nome: 'Masculina Amador', slug: 'sup-masculina-amador', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Masculina Pro', slug: 'sup-masculina-pro', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Masculina Master 40+', slug: 'sup-masculina-master-40', tamanhoEquipe: 1, limiteVagas: 30, idadeMinima: 40 },
      { nome: 'Masculina Master 55+', slug: 'sup-masculina-master-55', tamanhoEquipe: 1, limiteVagas: 30, idadeMinima: 55 },
      { nome: 'Feminina Amador', slug: 'sup-feminina-amador', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Feminina Pro', slug: 'sup-feminina-pro', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Feminina Master 40+', slug: 'sup-feminina-master-40', tamanhoEquipe: 1, limiteVagas: 30, idadeMinima: 40 },
      { nome: 'Feminina Master 55+', slug: 'sup-feminina-master-55', tamanhoEquipe: 1, limiteVagas: 30, idadeMinima: 55 },
      { nome: 'SUP Dog Open', slug: 'sup-dog-open', tamanhoEquipe: 1, limiteVagas: 20 },
    ],
  },
  {
    nome: 'Canoagem de Velocidade',
    slug: 'canoagem-de-velocidade',
    local: 'Areal - Orla da Lagoa de Saquarema',
    dataResumo: '07/02',
    horarioResumo: 'Início às 07:00h',
    contatoNome: 'Lauro',
    contatoWhatsapp: '5522998659294',
    categorias: [
      { nome: 'Masculino Infantil', slug: 'canoagem-masculino-infantil', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Masculino Menor', slug: 'canoagem-masculino-menor', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Masculino Cadete', slug: 'canoagem-masculino-cadete', tamanhoEquipe: 1, limiteVagas: 24 },
      { nome: 'Feminino Open', slug: 'canoagem-feminino-open', tamanhoEquipe: 1, limiteVagas: 24 },
    ],
  },
  {
    nome: 'Bodysurf',
    slug: 'bodysurf',
    local: 'Praia de Itaúna - Casarão (Rua dos Robalos)',
    dataResumo: '08/02',
    horarioResumo: 'Início às 08:00h',
    contatoNome: 'Vinícius',
    contatoWhatsapp: '5522999577535',
    categorias: [
      { nome: 'Masculino Bodysurf', slug: 'bodysurf-masculino', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Feminino Bodysurf', slug: 'bodysurf-feminino', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Júnior Bodysurf', slug: 'bodysurf-junior', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Kids Bodysurf', slug: 'bodysurf-kids', tamanhoEquipe: 1, limiteVagas: 30 },
      { nome: 'Handsurf Masculino', slug: 'bodysurf-handsurf-masculino', tamanhoEquipe: 1, limiteVagas: 30 },
    ],
  },
];

async function main() {
  const adminEmail =
    process.env.ADMIN_INITIAL_EMAIL || 'admin@saquarema.rj.gov.br';
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;

  if (adminPassword && adminPassword.length >= 8) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: { passwordHash, role: AdminRole.ADMIN, ativo: true },
      create: {
        nome: 'Administrador Festival de Verão',
        email: adminEmail,
        passwordHash,
        role: AdminRole.ADMIN,
        ativo: true,
      },
    });
  }

  for (const mod of MODALIDADES_INICIAIS) {
    const modalidade = await prisma.modalidade.upsert({
      where: { slug: mod.slug },
      update: {
        nome: mod.nome,
        local: mod.local,
        dataResumo: mod.dataResumo,
        horarioResumo: mod.horarioResumo,
        contatoNome: mod.contatoNome,
        contatoWhatsapp: mod.contatoWhatsapp,
      },
      create: {
        nome: mod.nome,
        slug: mod.slug,
        local: mod.local,
        dataResumo: mod.dataResumo,
        horarioResumo: mod.horarioResumo,
        contatoNome: mod.contatoNome,
        contatoWhatsapp: mod.contatoWhatsapp,
      },
    });

    for (const cat of mod.categorias) {
      await prisma.categoria.upsert({
        where: { slug: cat.slug },
        update: {
          nome: cat.nome,
          tamanhoEquipe: cat.tamanhoEquipe,
          limiteVagas: cat.limiteVagas,
          idadeMinima: cat.idadeMinima ?? null,
          idadeMaxima: cat.idadeMaxima ?? null,
          exigeDeclaracaoCategoria: true,
        },
        create: {
          modalidadeId: modalidade.id,
          nome: cat.nome,
          slug: cat.slug,
          tamanhoEquipe: cat.tamanhoEquipe,
          limiteVagas: cat.limiteVagas,
          idadeMinima: cat.idadeMinima ?? null,
          idadeMaxima: cat.idadeMaxima ?? null,
          exigeDeclaracaoCategoria: true,
        },
      });
    }
  }

  await prisma.categoria.deleteMany({
    where: {
      slug: {
        in: [
          'canoa-oc6-masculina-junior',
          'canoa-oc6-feminina-junior',
          'canoa-oc6-mista-55',
        ],
      },
      inscricoes: { none: {} },
    },
  });
}

if (require.main === module) {
  main()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Erro ao executar seed do Festival de Verão:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
