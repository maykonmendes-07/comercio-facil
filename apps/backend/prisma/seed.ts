import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O script de seed não deve ser executado em ambiente de produção.');
  }

  console.log('Populando banco de dados PostgreSQL com dados iniciais do Comércio Fácil...');

  const devEmail = (process.env.DEV_EMAIL || 'admin@comerciofacil.local').toLowerCase().trim();
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || '123456';

  // 1. Criar ou Obter o Tenant (Estabelecimento Comercial)
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'hortifruti-sao-jose' },
    update: {
      name: 'Hortifruti & Mercearia São José',
      tradeName: 'Hortifruti São José',
      document: '12.345.678/0001-90',
      isActive: true,
    },
    create: {
      name: 'Hortifruti & Mercearia São José',
      tradeName: 'Hortifruti São José',
      slug: 'hortifruti-sao-jose',
      document: '12.345.678/0001-90',
    },
  });

  // 2. Senha criptografada via bcrypt salt 12 (Diretriz 17)
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  // Perfil 1: DEV Master (Acesso total a todos os sistemas, usuários e edições)
  const devUser = await prisma.user.upsert({
    where: { email: devEmail },
    update: { name: 'Administrador DEV', passwordHash, isActive: true },
    create: {
      name: 'Administrador DEV',
      email: devEmail,
      passwordHash,
    },
  });

  // Perfil 2: GERENCIADOR (Acesso restrito ao seu comércio, métricas, edição e gestão de caixas)
  const managerUser = await prisma.user.upsert({
    where: { email: 'dono@comerciofacil.com' },
    update: { name: 'Seu José (Gerenciador da Loja)', passwordHash, isActive: true },
    create: {
      name: 'Seu José (Gerenciador da Loja)',
      email: 'dono@comerciofacil.com',
      passwordHash,
    },
  });

  // Perfil 3: CAIXA (Acesso restrito exclusivamente aos cards e operações de venda PDV)
  const cashierUser = await prisma.user.upsert({
    where: { email: 'caixa@comerciofacil.com' },
    update: { name: 'Carlos Silva (Operador de Caixa)', passwordHash, isActive: true },
    create: {
      name: 'Carlos Silva (Operador de Caixa)',
      email: 'caixa@comerciofacil.com',
      passwordHash,
    },
  });

  // 3. Vincular Memberships com a Árvore de Permissões
  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant.id,
        userId: devUser.id,
      },
    },
    update: { role: 'DEV' },
    create: {
      tenantId: tenant.id,
      userId: devUser.id,
      role: 'DEV',
    },
  });

  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant.id,
        userId: managerUser.id,
      },
    },
    update: { role: 'GERENCIADOR' },
    create: {
      tenantId: tenant.id,
      userId: managerUser.id,
      role: 'GERENCIADOR',
    },
  });

  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant.id,
        userId: cashierUser.id,
      },
    },
    update: { role: 'CAIXA' },
    create: {
      tenantId: tenant.id,
      userId: cashierUser.id,
      role: 'CAIXA',
    },
  });

  // 4. Cadastrar Produtos se não existirem
  const existingProducts = await prisma.product.count({ where: { tenantId: tenant.id } });
  if (existingProducts === 0) {
    const products = [
      { name: 'Banana Prata', unit: 'KG' as const, price: '7.99', costPrice: '4.50', currentStock: '152.350', minStock: '20.000', barcode: '78910001' },
      { name: 'Maçã Gala', unit: 'KG' as const, price: '12.00', costPrice: '7.20', currentStock: '120.000', minStock: '15.000', barcode: '78910002' },
      { name: 'Tomate Italiano', unit: 'KG' as const, price: '8.50', costPrice: '4.80', currentStock: '98.000', minStock: '15.000', barcode: '78910003' },
      { name: 'Laranja Pera', unit: 'UN' as const, price: '4.00', costPrice: '2.10', currentStock: '350.000', minStock: '50.000', barcode: '78910004' },
      { name: 'Batata Inglesa', unit: 'KG' as const, price: '5.90', costPrice: '3.20', currentStock: '80.000', minStock: '20.000', barcode: '78910005' },
      { name: 'Cebola Roxa', unit: 'KG' as const, price: '6.80', costPrice: '3.90', currentStock: '45.000', minStock: '10.000', barcode: '78910006' },
      { name: 'Pão Francês', unit: 'KG' as const, price: '18.90', costPrice: '9.00', currentStock: '25.000', minStock: '5.000', barcode: '78910007' },
      { name: 'Leite Integral 1L', unit: 'UN' as const, price: '5.49', costPrice: '4.20', currentStock: '60.000', minStock: '12.000', barcode: '78910008' },
    ];

    for (const prod of products) {
      await prisma.product.create({
        data: {
          tenantId: tenant.id,
          name: prod.name,
          unit: prod.unit,
          price: prod.price,
          costPrice: prod.costPrice,
          currentStock: prod.currentStock,
          minStock: prod.minStock,
          barcode: prod.barcode,
        },
      });
    }
  }

  // 5. Garantir Sessão de Caixa aberta se não existir
  const openSession = await prisma.cashSession.findFirst({
    where: { tenantId: tenant.id, status: 'OPEN' },
  });
  if (!openSession) {
    await prisma.cashSession.create({
      data: {
        tenantId: tenant.id,
        operatorId: cashierUser.id,
        initialFloat: '200.00',
        expectedCash: '200.00',
        status: 'OPEN',
        notes: 'Abertura do turno matutino',
      },
    });
  }

  // 6. Cadastrar Comércio 2: Padaria & Confeitaria Estrela do Bairro
  const tenant2 = await prisma.tenant.upsert({
    where: { slug: 'padaria-estrela' },
    update: {
      name: 'Padaria & Confeitaria Estrela do Bairro LTDA',
      tradeName: 'Padaria Estrela do Bairro',
      document: '98.765.432/0001-10',
      isActive: true,
    },
    create: {
      name: 'Padaria & Confeitaria Estrela do Bairro LTDA',
      tradeName: 'Padaria Estrela do Bairro',
      slug: 'padaria-estrela',
      document: '98.765.432/0001-10',
    },
  });

  const manager2 = await prisma.user.upsert({
    where: { email: 'maria@padariaestrela.com' },
    update: { name: 'Maria Padaria (Gerenciadora)', passwordHash, isActive: true },
    create: {
      name: 'Maria Padaria (Gerenciadora)',
      email: 'maria@padariaestrela.com',
      passwordHash,
    },
  });

  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant2.id,
        userId: manager2.id,
      },
    },
    update: { role: 'GERENCIADOR' },
    create: {
      tenantId: tenant2.id,
      userId: manager2.id,
      role: 'GERENCIADOR',
    },
  });

  // Vínculo automático do DEV Master com o Comércio 2
  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant2.id,
        userId: devUser.id,
      },
    },
    update: { role: 'DEV' },
    create: {
      tenantId: tenant2.id,
      userId: devUser.id,
      role: 'DEV',
    },
  });

  const existingProducts2 = await prisma.product.count({ where: { tenantId: tenant2.id } });
  if (existingProducts2 === 0) {
    await prisma.product.createMany({
      data: [
        { tenantId: tenant2.id, name: 'Pão de Queijo Mineiro', unit: 'KG', price: '45.00', costPrice: '22.00', currentStock: '30.000', minStock: '5.000', barcode: '78920001' },
        { tenantId: tenant2.id, name: 'Bolo de Cenoura c/ Chocolate', unit: 'UN', price: '28.00', costPrice: '14.00', currentStock: '12.000', minStock: '3.000', barcode: '78920002' },
        { tenantId: tenant2.id, name: 'Café Espresso Gourmet', unit: 'UN', price: '6.50', costPrice: '1.80', currentStock: '150.000', minStock: '20.000', barcode: '78920003' },
      ],
    });
  }

  // 7. Cadastrar Comércio 3: Açougue e Boutique de Carnes Boi Gordo
  const tenant3 = await prisma.tenant.upsert({
    where: { slug: 'acougue-boi-gordo' },
    update: {
      name: 'Açougue e Boutique de Carnes Boi Gordo LTDA',
      tradeName: 'Açougue Boi Gordo',
      document: '45.123.789/0001-55',
      isActive: true,
    },
    create: {
      name: 'Açougue e Boutique de Carnes Boi Gordo LTDA',
      tradeName: 'Açougue Boi Gordo',
      slug: 'acougue-boi-gordo',
      document: '45.123.789/0001-55',
    },
  });

  const manager3 = await prisma.user.upsert({
    where: { email: 'marcos@boigordo.com' },
    update: { name: 'Marcos Carneiro (Gerenciador)', passwordHash, isActive: true },
    create: {
      name: 'Marcos Carneiro (Gerenciador)',
      email: 'marcos@boigordo.com',
      passwordHash,
    },
  });

  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant3.id,
        userId: manager3.id,
      },
    },
    update: { role: 'GERENCIADOR' },
    create: {
      tenantId: tenant3.id,
      userId: manager3.id,
      role: 'GERENCIADOR',
    },
  });

  // Vínculo automático do DEV Master com o Comércio 3
  await prisma.membership.upsert({
    where: {
      tenantId_userId: {
        tenantId: tenant3.id,
        userId: devUser.id,
      },
    },
    update: { role: 'DEV' },
    create: {
      tenantId: tenant3.id,
      userId: devUser.id,
      role: 'DEV',
    },
  });

  const existingProducts3 = await prisma.product.count({ where: { tenantId: tenant3.id } });
  if (existingProducts3 === 0) {
    await prisma.product.createMany({
      data: [
        { tenantId: tenant3.id, name: 'Picanha Bovina Grill', unit: 'KG', price: '79.90', costPrice: '52.00', currentStock: '40.000', minStock: '10.000', barcode: '78930001' },
        { tenantId: tenant3.id, name: 'Alcatra com Maminha', unit: 'KG', price: '48.90', costPrice: '32.00', currentStock: '55.000', minStock: '12.000', barcode: '78930002' },
        { tenantId: tenant3.id, name: 'Costela Janela Bovina', unit: 'KG', price: '32.90', costPrice: '21.00', currentStock: '70.000', minStock: '15.000', barcode: '78930003' },
      ],
    });
  }

  console.log('Seed idempotente finalizado com sucesso no PostgreSQL!');
  console.log(`Tenants ativos: 1. ${tenant.name} | 2. ${tenant2.name} | 3. ${tenant3.name}`);
  console.log(`1. Usuário Dev (Acesso Global Master): ${devEmail} | Senha padrão de dev (Role: DEV)`);
  console.log(`2. Usuário Gerenciador 1: dono@comerciofacil.com (Role: GERENCIADOR)`);
  console.log(`3. Usuário Gerenciador 2: maria@padariaestrela.com (Role: GERENCIADOR)`);
  console.log(`4. Usuário Gerenciador 3: marcos@boigordo.com (Role: GERENCIADOR)`);
  console.log(`5. Usuário Caixa: caixa@comerciofacil.com (Role: CAIXA)`);
}

main()
  .catch((e) => {
    console.error('Erro ao executar seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
