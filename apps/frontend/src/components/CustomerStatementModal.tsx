import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import { X, ShoppingBag, Receipt, DollarSign, Clock, AlertCircle } from 'lucide-react';
import { formatBRL } from '../lib/calculations';

interface CustomerStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  customerId: string | null;
  onPayClick: (customer: any) => void;
}

export const CustomerStatementModal: React.FC<CustomerStatementModalProps> = ({
  isOpen,
  onClose,
  token,
  customerId,
  onPayClick,
}) => {
  const [statement, setStatement] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && customerId && token) {
      setLoading(true);
      setError(null);
      fetch(`${API_URL}/receivables/customers/${customerId}/statement`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => {
          if (!res.ok) throw new Error('Não foi possível carregar o extrato do cliente.');
          return res.json();
        })
        .then((data) => {
          setStatement(data);
          setLoading(false);
        })
        .catch((err) => {
          setError(err.message);
          setLoading(false);
        });
    }
  }, [isOpen, customerId, token]);

  if (!isOpen) return null;

  const currentDebt = statement ? parseFloat(String(statement.currentDebt || 0)) : 0;
  const receivables = statement?.receivables || [];

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden transition-colors">
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {statement?.name || 'Histórico do Fiado'}
                </h3>
                {currentDebt > 0 ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                    Dívida: {formatBRL(currentDebt)}
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                    Em Dia
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {statement?.phone ? `Tel/WhatsApp: ${statement.phone} • ` : ''}
                {statement?.document ? `Doc: ${statement.document}` : 'Sem documento informado'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentDebt > 0 && statement && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPayClick(statement);
                }}
                className="touch-btn min-h-[34px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Receber</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Conteúdo com Scroll */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {loading && (
            <div className="py-12 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              Carregando histórico do cliente...
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!loading && !error && receivables.length === 0 && (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="font-bold">Nenhuma compra a prazo registrada para este cliente.</p>
            </div>
          )}

          {!loading &&
            !error &&
            receivables.map((rec: any) => {
              const items = rec.sale?.items || [];
              const payments = rec.payments || [];
              const dateStr = new Date(rec.createdAt).toLocaleString('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'medium',
              });

              return (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3 transition-colors"
                >
                  {/* Cabeçalho da Compra */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" />
                      <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                        {dateStr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Total da Compra: <strong className="text-slate-900 dark:text-white font-mono">{formatBRL(rec.originalAmount)}</strong>
                      </span>
                      {rec.status === 'PAID' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60">
                          Quitado
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                          Resta: {formatBRL(rec.remainingBalance)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Lista de Itens Comprados */}
                  {items.length > 0 ? (
                    <div>
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                        Produtos Comprados:
                      </span>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800/50 text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase">
                            <tr>
                              <th className="py-2 px-3">Produto</th>
                              <th className="py-2 px-2 text-center">Qtd</th>
                              <th className="py-2 px-2 text-right">Preço Unit.</th>
                              <th className="py-2 px-3 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {items.map((item: any) => (
                              <tr key={item.id} className="text-slate-800 dark:text-slate-200">
                                <td className="py-1.5 px-3 font-semibold">
                                  {item.product?.name || 'Produto'}
                                </td>
                                <td className="py-1.5 px-2 text-center font-mono">
                                  {Number(item.quantity)} {item.product?.unit || 'un'}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono text-slate-600 dark:text-slate-400">
                                  {formatBRL(item.unitPrice)}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                                  {formatBRL(item.totalPrice)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">Detalhes dos itens não disponíveis para este registro.</p>
                  )}

                  {/* Histórico de Pagamentos Desta Compra */}
                  {payments.length > 0 && (
                    <div className="pt-1">
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block mb-1">
                        Abatimentos / Pagamentos Realizados:
                      </span>
                      <div className="space-y-1">
                        {payments.map((p: any) => (
                          <div
                            key={p.id}
                            className="text-[11px] font-mono flex items-center justify-between p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200"
                          >
                            <span>
                              {new Date(p.paidAt).toLocaleString('pt-BR')} &bull; Forma: {p.paymentMethod}
                              {p.notes ? ` (${p.notes})` : ''}
                            </span>
                            <span className="font-bold">{formatBRL(p.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        {/* Rodapé */}
        <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/50 text-xs">
          <span className="text-slate-500 font-medium">
            Total de {receivables.length} registro(s) de compras a prazo
          </span>
          <button
            type="button"
            onClick={onClose}
            className="touch-btn min-h-[36px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
