import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import { Package, Plus, Trash2, Edit3, X, Check, AlertCircle, Save } from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface ProductItem {
  id: string;
  name: string;
  price: string | number;
  unit: string;
  currentStock: string | number;
  barcode?: string;
}

interface ManageTenantProductsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  tenantName: string;
  onUpdated?: (count?: number) => void;
  token?: string;
}

export const ManageTenantProductsModal: React.FC<ManageTenantProductsModalProps> = ({
  isOpen,
  onClose,
  tenantId,
  tenantName,
  onUpdated,
  token,
}) => {
  const [products, setProducts] = useState<ProductItem[]>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formUnit, setFormUnit] = useState('KG');
  const [formStock, setFormStock] = useState('0');
  const [formBarcode, setFormBarcode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  useEffect(() => {
    if (isOpen && token && tenantId) {
      fetch(`${API_URL}/tenants/${tenantId}/products`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data)) {
            setProducts(data);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, tenantId, token]);

  if (!isOpen) return null;

  const handleStartCreate = () => {
    setEditingId(null);
    setFormName('');
    setFormPrice('');
    setFormUnit('KG');
    setFormStock('0');
    setFormBarcode('');
    setIsCreating(true);
    setError(null);
  };

  const handleStartEdit = (p: ProductItem) => {
    setIsCreating(false);
    setEditingId(p.id);
    setFormName(p.name);
    setFormPrice(String(p.price));
    setFormUnit(p.unit);
    setFormStock(String(p.currentStock));
    setFormBarcode(p.barcode || '');
    setError(null);
  };

  const handleCancelForm = () => {
    setIsCreating(false);
    setEditingId(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!formName.trim() || !formPrice.trim()) {
      setError('Nome e preço são obrigatórios.');
      return;
    }

    const priceNum = parseFloat(formPrice.replace(',', '.'));
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('Preço deve ser um número positivo.');
      return;
    }

    const stockNum = parseFloat(formStock.replace(',', '.')) || 0;

    setLoading(true);

    try {
      const payload = {
        name: formName.trim(),
        price: priceNum,
        unit: formUnit,
        currentStock: stockNum,
        barcode: formBarcode.trim() || undefined,
      };

      if (editingId) {
        // Atualizar produto
        if (token) {
          await fetch(`${API_URL}/tenants/${tenantId}/products/${editingId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
        }
        setProducts((prev) =>
          prev.map((p) => (p.id === editingId ? { ...p, ...payload } : p)),
        );
        setSuccess(`Produto "${formName}" atualizado com sucesso!`);
      } else {
        // Criar produto
        let newProd: ProductItem = {
          id: String(Date.now()),
          ...payload,
        };
        if (token) {
          const res = await fetch(`${API_URL}/tenants/${tenantId}/products`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            newProd = await res.json();
          }
        }
        setProducts((prev) => [newProd, ...prev]);
        setSuccess(`Produto "${formName}" cadastrado com sucesso!`);
      }

      handleCancelForm();
      const nextCount = editingId ? products.length : products.length + 1;
      onUpdated?.(nextCount);
    } catch (err: any) {
      setError(err.message || 'Falha ao salvar produto.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = (productId: string, name: string) => {
    setProductToDelete({ id: productId, name });
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete) return;
    setIsDeletingProduct(true);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/tenants/${tenantId}/products/${productToDelete.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Erro ao excluir produto no banco de dados.');
      }
      const nextCount = Math.max(0, products.length - 1);
      setProducts((prev) => prev.filter((p) => p.id !== productToDelete.id));
      setSuccess(`Produto "${productToDelete.name}" excluído do banco de dados.`);
      setProductToDelete(null);
      onUpdated?.(nextCount);
    } catch {
      setError('Erro ao excluir produto no banco de dados.');
      setProductToDelete(null);
    } finally {
      setIsDeletingProduct(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-2xl transition-colors duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-300 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Catálogo de Produtos da Loja</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-bold">
                  Perfil DEV
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Loja: <strong className="text-slate-700 dark:text-slate-300">{tenantName}</strong> &bull; Total: {products.length} itens
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Barra superior de ações */}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Produtos Catalogados
          </span>
          {!isCreating && !editingId && (
            <button
              type="button"
              onClick={handleStartCreate}
              className="touch-btn min-h-[36px] px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
            >
              <Plus className="w-4 h-4" />
              <span>+ Novo Produto</span>
            </button>
          )}
        </div>

        {/* Formulário de Criação / Edição */}
        {(isCreating || editingId) && (
          <form
            onSubmit={handleSaveProduct}
            className="mt-4 p-4 rounded-xl bg-slate-200/80 dark:bg-slate-800/60 border border-purple-300 dark:border-purple-800/80 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-300 dark:border-slate-700">
              <span className="text-xs font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                {editingId ? 'Editar Produto' : 'Cadastrar Novo Produto para o Comércio'}
              </span>
              <button
                type="button"
                onClick={handleCancelForm}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Produto *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Laranja Pera"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Preço de Venda (R$) *
                </label>
                <input
                  type="text"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Unidade
                </label>
                <select
                  value={formUnit}
                  onChange={(e) => setFormUnit(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="KG">Quilo (KG)</option>
                  <option value="UN">Unidade (UN)</option>
                  <option value="L">Litro (L)</option>
                  <option value="PACK">Fardo / Pacote (PACK)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Estoque Atual
                </label>
                <input
                  type="text"
                  value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Código de Barras ou EAN (Opcional)
                </label>
                <input
                  type="text"
                  value={formBarcode}
                  onChange={(e) => setFormBarcode(e.target.value)}
                  placeholder="Ex: 789123456789"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancelForm}
                className="touch-btn min-h-[36px] px-3.5 rounded-lg bg-slate-300 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="touch-btn min-h-[36px] px-4 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
              >
                <Save className="w-4 h-4" />
                <span>{loading ? 'Salvando...' : 'Salvar Produto'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tabela de Produtos */}
        <div className="mt-4 border border-slate-300 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-200/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-3">Produto</th>
                <th className="p-3">Unidade</th>
                <th className="p-3">Preço</th>
                <th className="p-3">Estoque</th>
                <th className="p-3 text-right">Ações DEV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300/80 dark:divide-slate-800">
              {products.map((prod) => (
                <tr key={prod.id} className="hover:bg-slate-200/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="p-3 font-semibold text-slate-900 dark:text-white">
                    <div>{prod.name}</div>
                    {prod.barcode && <div className="text-[10px] text-slate-400 font-mono">EAN: {prod.barcode}</div>}
                  </td>
                  <td className="p-3 font-mono font-semibold text-slate-600 dark:text-slate-400">{prod.unit}</td>
                  <td className="p-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    R$ {Number(prod.price).toFixed(2)}
                  </td>
                  <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                    {Number(prod.currentStock).toFixed(prod.unit === 'KG' ? 3 : 0)}
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(prod)}
                        title="Editar produto"
                        className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod.id, prod.name)}
                        title="Excluir produto"
                        className="p-1.5 rounded-lg bg-rose-100 dark:bg-rose-950/70 hover:bg-rose-200 text-rose-700 dark:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500 text-xs">
                    Nenhum produto cadastrado para este comércio ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-300 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="touch-btn px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs"
          >
            Fechar
          </button>
        </div>
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(productToDelete)}
        onClose={() => setProductToDelete(null)}
        onConfirm={handleConfirmDeleteProduct}
        title="Confirmar Exclusão de Produto"
        itemName={productToDelete?.name}
        itemType="Produto"
        isDeleting={isDeletingProduct}
      />
    </div>
  );
};
