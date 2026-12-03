-- AlterTable
ALTER TABLE `categorias` MODIFY `exige_declaracao_categoria` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `integrantes_inscricao` ADD COLUMN `endereco` VARCHAR(191) NOT NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `cpf` CHAR(11) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_cpf_key` ON `users`(`cpf`);

UPDATE `categorias` SET `exige_declaracao_categoria` = true;
