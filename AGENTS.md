# FestivalVerao-Back

API REST do sistema de inscrições do **Festival de Verão de Saquarema** (NestJS 11 + Prisma 6 + MySQL).

## Stack, Portas e Documentação
- **Runtime/Framework:** Node.js, TypeScript (`strict`), NestJS 11, Prisma ORM 6 (`mysql`).
- **Porta padrão:** `3333` (`PORT` no `.env`), prefixo global `/api`.
- **Swagger (dev):** `http://localhost:3333/api/docs` (desabilitado quando `NODE_ENV=production`).
- **Banco local:** MySQL (`DATABASE_URL` no `.env`), 7 tabelas em `prisma/schema.prisma`.

## Comandos Oficiais
```powershell
npm run dev              # Sobe API local com ts-node-dev
npm test                 # Executa toda a suíte Jest (unitários)
npm run build            # Compila via tsc --project tsconfig.build.json
npm audit                # Verifica vulnerabilidades conhecidas
npm run prisma:validate  # Valida schema.prisma
npm run prisma:migrate   # Aplica/cria migrations em desenvolvimento
npm run prisma:seed      # Popula 12 modalidades, 68 categorias e admin inicial
```

## Convenções do Repositório
- **Arquitetura:** Monolito modular por domínio (`src/users/`, `src/modalidades/`, `src/inscricoes/`, `src/admin-auth/`, `src/documentos/`, `src/mail/`, `src/prisma/`, `src/common/`). Services conversam diretamente com `PrismaService`.
- **Testes co-localizados:** Todo `*.spec.ts` fica ao lado do `*.ts` correspondente (`src/**/*.spec.ts`). `collectCoverageFrom` exclui `**/*.spec.ts`.
- **Fluxo Git:** 1 branch curta dedicada por feature/fix a partir da `main`, commits atômicos em **português** (título e corpo detalhado), gate manual obrigatório antes de merge na `main` após rodar `npm test` -> `npm run build` -> `npm audit`.

## Segurança, Boundaries e Decisões Locais
- **Isolamento de sessões:** `User` (`18+`, tabela `users`, `cpf` único em `Char(11)`, `USER_JWT_SECRET`, estratégia `user-jwt`) e `AdminUser` (`admin_users`, `ADMIN_JWT_SECRET`, estratégia `admin-jwt`) possuem fluxos e segredos independentes.
- **Anti-enumeração estrita (Seção 5):** Cadastro (`POST /api/users/cadastro` para e-mail ou CPF), login e recuperação de senha devolvem mensagens genéricas e executam proteção de tempo constante (`bcrypt` com *dummy hash*). Falhas ou latência de SMTP em `/esqueci-senha` são absorvidas internamente com log operacional sem token/link/e-mail e retorno HTTP `200` idêntico.
- **Zero-trust e LGPD na vitrine/inscrição:** `InscricoesService` lê `representanteCpf` exclusivamente de `user.cpf` da sessão `user-jwt` (nunca do payload). `GET /api/modalidades` e `/api/modalidades/:slug` ocultam `contatoNome`, `contatoWhatsapp` e `coordenadorId` do retorno público.
- **Rate limit por IP sem lockout por conta (decisão local):** `ThrottlerGuard` global limita por IP (`60 req/min` global e `@Throttle` dedicado em login/cadastro/esqueci-senha), combinado com `bcrypt` custo `12`. Lockout progressivo por e-mail foi descartado por decisão de produto para evitar atrito com cidadãos e bloqueio intencional de contas rivais na abertura das vagas.
- **Concorrência de vagas e `RN-02`:** Transações críticas em `InscricoesService` sempre adquirem lock `FOR UPDATE` na ordem fixa **`Modalidade` -> `Categoria`** para evitar corrida da `RN-02` entre categorias da mesma modalidade e prevenir deadlocks AB-BA.
- **Armazenamento privado (LGPD):** `StorageService` grava fora de `/public` (`PRIVATE_STORAGE_PATH`), valida *magic bytes* reais (`JPG`, `PNG`, `WEBP`, `PDF`) e `MAX_UPLOAD_SIZE_BYTES` (`1 MB`). Exclusões físicas no disco ocorrem somente **após** o commit da transação no MySQL.
