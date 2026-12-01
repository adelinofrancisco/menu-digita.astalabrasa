import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Printer,
  Receipt,
  X,
  XCircle,
} from 'lucide-react';
import { formatKwanza } from '../lib/formatters';
import { formatTimeHHMM, ORDER_STATUS_META } from '../lib/orderHelpers';
import { printTableBill } from '../lib/printReceipt';

const UNSERVED_STATUSES = ['pendente', 'confirmado', 'em_preparacao'];

function isUnservedStatus(status) {
  return UNSERVED_STATUSES.includes(status);
}

/**
 * Modal inteligente de fecho de conta (Total ou Parcial por pedido).
 * - Pedidos já entregues/prontos: podem ser marcados como "Pagar" ou "Deixar aberto" (nunca cancelados).
 * - Pedidos em andamento (pendente, confirmado, em_preparacao): podem ficar "Na fila", ser "Pagos" ou "Cancelados".
 */
export default function CloseBillModal({ target, onClose, onConfirm }) {
  const [actionsByOrderId, setActionsByOrderId] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const openOrders = useMemo(() => {
    if (!target) return [];
    return (target.orders || [])
      .filter((o) => !o.conta_fechada && o.status !== 'cancelado')
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }, [target]);

  // Padrão inteligente ao abrir:
  // - Entregues/Prontos -> 'pay'
  // - Em andamento (pendente/confirmado/em_preparacao) -> 'keep' (seguro: não cancela nem cobra sem decisão)
  useEffect(() => {
    if (!target) return;
    const initial = {};
    openOrders.forEach((o) => {
      initial[o.id] = isUnservedStatus(o.status) ? 'keep' : 'pay';
    });
    setActionsByOrderId(initial);
    setError('');
    setSubmitting(false);
  }, [target, openOrders]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, submitting, onClose]);

  const summary = useMemo(() => {
    const payOrders = [];
    const cancelOrders = [];
    const keepOrders = [];

    openOrders.forEach((o) => {
      const act = actionsByOrderId[o.id] || (isUnservedStatus(o.status) ? 'keep' : 'pay');
      if (act === 'pay') payOrders.push(o);
      else if (act === 'cancel' && isUnservedStatus(o.status)) cancelOrders.push(o);
      else keepOrders.push(o);
    });

    const totalToPay = payOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const totalKeep = keepOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const hasUnserved = openOrders.some((o) => isUnservedStatus(o.status));

    return {
      payOrders,
      cancelOrders,
      keepOrders,
      totalToPay,
      totalKeep,
      hasUnserved,
      isFullClose: keepOrders.length === 0,
      hasChanges: payOrders.length > 0 || cancelOrders.length > 0,
    };
  }, [openOrders, actionsByOrderId]);

  if (!target) return null;

  const setOrderAction = (orderId, action) => {
    setActionsByOrderId((prev) => ({ ...prev, [orderId]: action }));
  };

  const applyPreset = (preset) => {
    const next = {};
    openOrders.forEach((o) => {
      if (preset === 'pay_all') {
        next[o.id] = 'pay';
      } else if (preset === 'only_delivered') {
        next[o.id] = isUnservedStatus(o.status) ? 'keep' : 'pay';
      } else if (preset === 'cancel_unserved') {
        next[o.id] = isUnservedStatus(o.status) ? 'cancel' : 'pay';
      }
    });
    setActionsByOrderId(next);
  };

  const handleConfirmSubmit = async () => {
    if (!summary.hasChanges || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await onConfirm(target, {
        payOrderIds: summary.payOrders.map((o) => o.id),
        cancelOrderIds: summary.cancelOrders.map((o) => o.id),
        keepOpenCount: summary.keepOrders.length,
        totalPaid: summary.totalToPay,
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Não foi possível concluir o fecho de conta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-bill-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-stone-800 bg-[#191f1b] text-stone-100 shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h2 id="close-bill-modal-title" className="text-base font-extrabold text-white">
                Fecho de Conta (Total ou Parcial)
              </h2>
              <p className="text-xs font-semibold text-amber-300">
                {target.label || target.mesaNome}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-stone-400 transition hover:bg-stone-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {openOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-400">
              Não existem pedidos em aberto nesta seleção.
            </p>
          ) : (
            <>
              {/* Atalhos rápidos */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-800 bg-stone-950/60 p-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Seleção rápida:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('pay_all')}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/25"
                  >
                    Pagar Todos ({openOrders.length})
                  </button>
                  {summary.hasUnserved && (
                    <>
                      <button
                        type="button"
                        onClick={() => applyPreset('only_delivered')}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25"
                      >
                        Só Entregues (Parcial)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('cancel_unserved')}
                        className="rounded-lg border border-red-500/40 bg-red-950/50 px-2.5 py-1 text-[11px] font-bold text-red-200 transition hover:bg-red-900/50"
                      >
                        Cancelar Em Andamento
                      </button>
                    </>
                  )}
                </div>
              </div>

              {summary.hasUnserved && (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-[#261c10] px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Pedidos já <strong>entregues</strong> nunca são cancelados. Escolha abaixo, pedido a pedido, o que deseja <strong>pagar agora</strong>, <strong>manter na cozinha</strong> ou <strong>cancelar</strong>.
                  </span>
                </div>
              )}

              {/* Lista individual de pedidos com controlo por item */}
              <div className="space-y-2.5">
                {openOrders.map((ord) => {
                  const unserved = isUnservedStatus(ord.status);
                  const meta =
                    ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.pendente;
                  const selected =
                    actionsByOrderId[ord.id] || (unserved ? 'keep' : 'pay');

                  return (
                    <div
                      key={ord.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        selected === 'pay'
                          ? 'border-emerald-500/50 bg-emerald-950/20'
                          : selected === 'cancel'
                            ? 'border-red-500/50 bg-red-950/25'
                            : 'border-stone-800 bg-stone-900/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-white">
                              Pedido #{ord.id}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-stone-400">
                              <Clock className="h-3 w-3" />
                              {formatTimeHHMM(ord.created_at)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                            >
                              {meta.shortLabel}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-stone-300">
                            {(ord.itens || [])
                              .map((it) => `${it.quantidade}x ${it.nome}`)
                              .join(', ')}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 text-sm font-black ${
                            selected === 'cancel'
                              ? 'text-red-300 line-through'
                              : selected === 'pay'
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {formatKwanza(ord.total)}
                        </span>
                      </div>

                      {/* Seletor de ação individual para este pedido */}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setOrderAction(ord.id, 'pay')}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                            selected === 'pay'
                              ? 'border-emerald-400 bg-emerald-500 text-stone-950'
                              : 'border-stone-700 bg-stone-950/70 text-stone-300 hover:border-emerald-500/50 hover:text-emerald-200'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{unserved ? 'Pagar e Finalizar' : 'Pagar / Fechar'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setOrderAction(ord.id, 'keep')}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                            selected === 'keep'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-stone-700 bg-stone-950/70 text-stone-400 hover:border-amber-500/40 hover:text-stone-200'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>{unserved ? 'Manter na fila' : 'Deixar em aberto'}</span>
                        </button>

                        {unserved && (
                          <button
                            type="button"
                            onClick={() => setOrderAction(ord.id, 'cancel')}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              selected === 'cancel'
                                ? 'border-red-400 bg-red-600 text-white'
                                : 'border-stone-700 bg-stone-950/70 text-stone-400 hover:border-red-500/50 hover:text-red-300'
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancelar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Rodapé fixo com resumo da decisão e botões finais */}
        {openOrders.length > 0 && (
          <div className="space-y-3 border-t border-stone-800 bg-[#141816] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-stone-300">
                  A cobrar agora ({summary.payOrders.length}{' '}
                  {summary.payOrders.length === 1 ? 'pedido' : 'pedidos'}):{' '}
                  <strong className="text-base font-black text-emerald-400">
                    {formatKwanza(summary.totalToPay)}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                  {summary.keepOrders.length > 0 && (
                    <span className="text-amber-300">
                      • {summary.keepOrders.length} fica(m) em aberto ({formatKwanza(summary.totalKeep)})
                    </span>
                  )}
                  {summary.cancelOrders.length > 0 && (
                    <span className="text-red-300">
                      • {summary.cancelOrders.length} será(ão) cancelado(s)
                    </span>
                  )}
                </div>
              </div>

              {summary.payOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    printTableBill(
                      { nome: target.mesaNome, numero: target.mesaNumero },
                      summary.payOrders,
                      {
                        sessionLabel: `${target.sessionLabel || ''}${
                          summary.isFullClose ? '' : ' (Parcial)'
                        }`.trim(),
                      }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-200 transition hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir Conta</span>
                </button>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="rounded-xl border border-stone-700 px-4 py-2.5 text-xs font-bold text-stone-300 transition hover:bg-stone-800 sm:w-auto"
              >
                Voltar
              </button>

              <button
                type="button"
                disabled={submitting || !summary.hasChanges}
                onClick={handleConfirmSubmit}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-black text-stone-950 shadow-lg transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>A processar...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {summary.isFullClose
                        ? `Confirmar Fecho Total (${formatKwanza(summary.totalToPay)})`
                        : summary.payOrders.length > 0
                          ? `Confirmar Pagamento Parcial (${formatKwanza(summary.totalToPay)})`
                          : `Confirmar Cancelamento (${summary.cancelOrders.length})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
