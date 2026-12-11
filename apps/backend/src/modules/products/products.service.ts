import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdjustLossDto } from './dto/adjust-loss.dto';
import Decimal from 'decimal.js';
import { EventsService } from '../events/events.service';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  /**
   * Cria novo produto garantindo vínculo estrito com o tenantId autenticado
   */
  async create(tenantId: string, dto: CreateProductDto) {
    const created = await this.prisma.product.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        code: dto.code?.trim(),
        barcode: dto.barcode?.trim(),
        unit: dto.unit,
        price: new Prisma.Decimal(dto.price),
        costPrice: dto.costPrice !== undefined ? new Prisma.Decimal(dto.costPrice) : null,
        currentStock: new Prisma.Decimal(dto.currentStock ?? 0),
        minStock: new Prisma.Decimal(dto.minStock ?? 0),
      },
    });

    if (this.eventsService) {
      this.eventsService.publishProductCreated(tenantId, {
        id: created.id,
        name: created.name,
        price: created.price,
        unit: created.unit,
        currentStock: created.currentStock,
        barcode: created.barcode || undefined,
        code: created.code || undefined,
      });
    }

    return created;
  }

  /**
   * Lista todos os produtos de um tenant com filtro opcional de busca
   * REGRA DE SEGURANÇA 17: Clausula where: { tenantId } obrigatoria
   */
  async findAll(tenantId: string, search?: string) {
    const where: Prisma.ProductWhereInput = {
      tenantId,
      isActive: true,
    };

    if (search && search.trim().length > 0) {
      where.OR = [
        { name: { contains: search.trim(), mode: 'insensitive' } },
        { barcode: { contains: search.trim() } },
        { code: { contains: search.trim() } },
      ];
    }

    return this.prisma.product.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Busca um produto específico garantindo isolamento por tenantId
   */
  async findOne(tenantId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        tenantId, // Impede acesso a produto de outra loja
      },
    });

    if (!product) {
      throw new NotFoundException(`Produto com ID '${id}' não encontrado.`);
    }

    return product;
  }

  /**
   * Atualiza dados de um produto pertencente ao tenant
   */
  async update(tenantId: string, id: string, dto: UpdateProductDto) {
    // Valida existência e posse do produto pelo tenant
    await this.findOne(tenantId, id);

    const data: Prisma.ProductUpdateInput = {};

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.code !== undefined) data.code = dto.code.trim();
    if (dto.barcode !== undefined) data.barcode = dto.barcode.trim();
    if (dto.unit !== undefined) data.unit = dto.unit;
    if (dto.price !== undefined) data.price = new Prisma.Decimal(dto.price);
    if (dto.costPrice !== undefined) data.costPrice = new Prisma.Decimal(dto.costPrice);
    if (dto.currentStock !== undefined) data.currentStock = new Prisma.Decimal(dto.currentStock);
    if (dto.minStock !== undefined) data.minStock = new Prisma.Decimal(dto.minStock);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.product.update({
      where: { id },
      data,
    });

    if (this.eventsService) {
      this.eventsService.publishProductUpdated(tenantId, {
        id: updated.id,
        name: updated.name,
        price: updated.price,
        unit: updated.unit,
        currentStock: updated.currentStock,
        barcode: updated.barcode || undefined,
        code: updated.code || undefined,
      });

      if (dto.currentStock !== undefined) {
        this.eventsService.publishStockUpdated(tenantId, [
          {
            productId: updated.id,
            productName: updated.name,
            newStock: updated.currentStock,
            quantityChanged: 0,
            reason: 'Ajuste de cadastro de produto',
          },
        ]);
      }
    }

    return updated;
  }

  /**
   * Desativa produto (soft delete) com isolamento de tenant
   */
  async delete(tenantId: string, id: string) {
    const product = await this.findOne(tenantId, id);

    const deleted = await this.prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    if (this.eventsService) {
      this.eventsService.publishProductDeleted(tenantId, id, product.name);
    }

    return deleted;
  }

  /**
   * Registra perda ou avaria de mercadoria perecível com baixa de estoque e cálculo de impacto financeiro
   * RESTRIÇÃO RBAC: Perfil OWNER
   */
  async adjustLoss(tenantId: string, id: string, dto: AdjustLossDto) {
    const lossQuantity = new Decimal(dto.quantity);
    if (lossQuantity.lte(0)) {
      throw new BadRequestException('A quantidade da perda deve ser maior que zero.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Busca produto do tenant
      const product = await tx.product.findFirst({
        where: { id, tenantId, isActive: true },
      });

      if (!product) {
        throw new NotFoundException(`Produto com ID '${id}' não encontrado.`);
      }

      const currentStock = new Decimal(product.currentStock);
      if (lossQuantity.gt(currentStock)) {
        throw new BadRequestException(
          `Quantidade da perda (${lossQuantity.toFixed(3)}) não pode ser superior ao estoque atual (${currentStock.toFixed(3)}).`,
        );
      }

      // 2. Calcula novo estoque
      const updatedStock = currentStock.minus(lossQuantity);
      const updatedProduct = await tx.product.update({
        where: { id },
        data: {
          currentStock: new Prisma.Decimal(updatedStock.toFixed(3)),
        },
      });

      // 3. Calcula impacto financeiro da perda (custo ou preço de venda)
      const unitCost = product.costPrice ? new Decimal(product.costPrice) : new Decimal(product.price);
      const financialLoss = lossQuantity.times(unitCost).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      // 4. Cria movimentação auditada de estoque
      const movement = await tx.stockMovement.create({
        data: {
          tenantId,
          productId: id,
          type: StockMovementType.LOSS,
          quantity: new Prisma.Decimal(lossQuantity.negated().toFixed(3)),
          reason: `Perda/Avaria: ${dto.reason.trim()}`,
        },
      });

      return {
        message: 'Perda de mercadoria registrada com sucesso no estoque!',
        product: {
          id: updatedProduct.id,
          name: updatedProduct.name,
          unit: updatedProduct.unit,
          previousStock: currentStock.toFixed(3),
          currentStock: updatedStock.toFixed(3),
        },
        loss: {
          movementId: movement.id,
          quantity: lossQuantity.toFixed(3),
          reason: dto.reason.trim(),
          unitCost: unitCost.toFixed(2),
          financialLoss: financialLoss.toFixed(2),
          createdAt: movement.createdAt,
        },
      };
    });

    if (this.eventsService && result) {
      this.eventsService.publishStockUpdated(tenantId, [
        {
          productId: id,
          productName: result.product.name,
          newStock: result.product.currentStock,
          quantityChanged: -Number(dto.quantity),
          reason: `Perda/Avaria: ${dto.reason.trim()}`,
        },
      ]);
    }

    return result;
  }

  /**
   * Relatório analítico de perdas e avarias do estabelecimento
   */
  async getLossesReport(
    tenantId: string,
    filters?: { startDate?: string; endDate?: string; productId?: string },
  ) {
    const where: Prisma.StockMovementWhereInput = {
      tenantId,
      type: StockMovementType.LOSS,
    };

    if (filters?.productId) {
      where.productId = filters.productId;
    }

    if (filters?.startDate || filters?.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.createdAt.lte = new Date(filters.endDate);
    }

    const movements = await this.prisma.stockMovement.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            unit: true,
            costPrice: true,
            price: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalFinancialLoss = new Decimal(0);
    let totalItemsLost = new Decimal(0);

    const items = movements.map((m) => {
      const qtyAbs = new Decimal(m.quantity).abs();
      const unitCost = m.product.costPrice
        ? new Decimal(m.product.costPrice)
        : new Decimal(m.product.price);
      const financialImpact = qtyAbs.times(unitCost).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      totalFinancialLoss = totalFinancialLoss.plus(financialImpact);
      totalItemsLost = totalItemsLost.plus(qtyAbs);

      return {
        id: m.id,
        productId: m.productId,
        productName: m.product.name,
        unit: m.product.unit,
        quantity: qtyAbs.toFixed(3),
        reason: m.reason,
        unitCost: unitCost.toFixed(2),
        financialLoss: financialImpact.toFixed(2),
        date: m.createdAt,
      };
    });

    return {
      summary: {
        totalMovements: movements.length,
        totalItemsLost: totalItemsLost.toFixed(3),
        totalFinancialLoss: totalFinancialLoss.toFixed(2),
      },
      items,
    };
  }
}
