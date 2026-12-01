import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquareText,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { formatKwanza } from '../lib/formatters';

export default function TableCartModal({
  isOpen,
  onClose,
  table,
  cart,
  customerName,
  onCustomerNameChange,
  onUpdateQty,
  onUpdateItemNote,
  onRemoveItem,
  onClearCart,
  onSubmitOrder,
}) {
  const [observacoes, setObservacoes] = useState('');
  const [expandedNoteId, setExpandedNoteId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const totalItems = cart.reduce((sum, item) => sum + item.quantidade, 0);
  const totalAmount = cart.reduce(
    (sum, item) => sum + Number(item.preco) * item.quantidade,
    0
  );

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (cart.length === 0 || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await onSubmitOrder({
        clienteNome: customerName,
        observacoes,
      });
      setObservacoes('');
      setExpandedNoteId(null);
    } catch (err) {
      setError(
        err?.message || 'Não foi possível enviar o seu pedido. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-cart-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-amber-900/50 bg-[#1a0f09] text-[#f7ede2] shadow-2xl sm:rounded-3xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-amber-900/40 bg-[#21120a] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 id="table-cart-title" className="text-base font-extrabold text-white">
                O Seu Pedido
              </h2>
              <p className="text-xs font-semibold text-amber-300/90">
                {table?.nome || `Mesa ${table?.numero}`} • {totalItems}{' '}
                {totalItems === 1 ? 'item' : 'itens'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                disabled={submitting}
                className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-stone-400 transition hover:bg-red-950/50 hover:text-red-300"
              >
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar carrinho"
              className="rounded-xl p-2 text-stone-400 transition hover:bg-amber-950/60 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Corpo rolável */}
        <form onSubmit={handleConfirm} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-950/50 px-3.5 py-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-amber-400/40" />
                <p className="mt-3 text-sm font-bold text-stone-200">
                  O seu pedido está vazio
                </p>
                <p className="mt-1 text-xs text-stone-400">
                  Adicione pratos ou bebidas do cardápio para enviar à cozinha.
                </p>
              </div>
            ) : (
              <>
                {/* Itens do carrinho */}
                <div className="space-y-2.5">
                  {cart.map((item) => {
                    const showNoteInput =
                      expandedNoteId === item.id || Boolean(item.observacao);

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-amber-900/40 bg-[#23140c]/90 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-bold text-white">
                              {item.nome}
                            </h3>
                            <p className="mt-0.5 text-xs text-amber-300/90">
                              {formatKwanza(item.preco)} cada •{' '}
                              <strong className="text-amber-200">
                                {formatKwanza(Number(item.preco) * item.quantidade)}
                              </strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center rounded-xl border border-amber-700/40 bg-[#170c06]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, item.quantidade - 1)}
                                aria-label={`Diminuir ${item.nome}`}
                                className="p-1.5 text-amber-300 transition hover:text-white"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[1.75rem] text-center text-xs font-extrabold text-white">
                                {item.quantidade}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, item.quantidade + 1)}
                                aria-label={`Aumentar ${item.nome}`}
                                className="p-1.5 text-amber-300 transition hover:text-white"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.id)}
                              aria-label={`Remover ${item.nome}`}
                              className="rounded-xl p-1.5 text-stone-500 transition hover:bg-red-950/50 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Observação por item */}
                        {showNoteInput ? (
                          <input
                            type="text"
                            maxLength={200}
                            value={item.observacao || ''}
                            onChange={(e) => onUpdateItemNote(item.id, e.target.value)}
                            placeholder="Obs. deste item (ex: sem cebola, bem passado, sem gelo)..."
                            className="mt-2.5 w-full rounded-xl border border-amber-900/40 bg-[#150b06] px-3 py-1.5 text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500/70"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setExpandedNoteId(item.id)}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300/75 transition hover:text-amber-200"
                          >
                            <MessageSquareText className="h-3 w-3" />
                            <span>Adicionar observação</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Nome opcional e observações gerais */}
                <div className="space-y-3 rounded-2xl border border-amber-900/35 bg-[#160c07] p-4">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                      <User className="h-3.5 w-3.5 text-amber-400" />
                      <span>O seu nome (opcional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => onCustomerNameChange(e.target.value)}
                      placeholder="Ex: João (ajuda na entrega à mesa)"
                      className="w-full rounded-xl border border-amber-900/40 bg-[#22130b] px-3.5 py-2 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500/70"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                      <MessageSquareText className="h-3.5 w-3.5 text-amber-400" />
                      <span>Observações gerais (opcional)</span>
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={observacoes}
                      onChange={(e) => setObservacoes(e.target.value)}
                      placeholder="Ex: Pouco sal, trazer as bebidas primeiro..."
                      className="w-full rounded-xl border border-amber-900/40 bg-[#22130b] px-3.5 py-2 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500/70"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Rodapé fixo com total e botão de envio */}
          {cart.length > 0 && (
            <div className="border-t border-amber-900/40 bg-[#21120a] px-5 py-4">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-300">
                  Total deste pedido
                </span>
                <span className="text-xl font-black text-amber-300">
                  {formatKwanza(totalAmount)}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3.5 text-sm font-extrabold text-stone-950 shadow-lg shadow-amber-950/50 transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>A enviar para a cozinha...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Enviar Pedido ({table?.nome || `Mesa ${table?.numero}`})</span>
                  </>
                )}
              </button>

              <p className="mt-2 text-center text-[11px] text-stone-400">
                Poderá acompanhar o estado e cancelar enquanto estiver pendente de confirmação.
              </p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
