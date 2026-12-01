import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Receipt,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { formatKwanza } from '../lib/formatters';
import {
  formatRelativeTime,
  formatTimeHHMM,
  ORDER_STATUS_META,
  ORDER_STEPS,
} from '../lib/orderHelpers';

export default function TableOrdersModal({
  isOpen,
  onClose,
  table,
  orders,
  calls,
  loading,
  onRefresh,
  onCancelOrder,
  onOpenCallModal,
  onCancelCall,
}) {
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [busyCallId, setBusyCallId] = useState(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const billableOrders = orders.filter((o) => o.status !== 'cancelado');
  const runningTotal = billableOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const pendingCalls = calls.filter((c) => c.status === 'pendente');

  const handleConfirmCancel = async (orderId) => {
    setActionError('');
    setBusyOrderId(orderId);
    try {
      await onCancelOrder(orderId, cancelReason);
      setConfirmCancelId(null);
      setCancelReason('');
    } catch (err) {
      setActionError(err?.message || 'Não foi possível cancelar o pedido.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelCallClick = async (callId) => {
    setActionError('');
    setBusyCallId(callId);
    try {
      await onCancelCall(callId);
    } catch (err) {
      setActionError(err?.message || 'Não foi possível cancelar o chamado.');
    } finally {
      setBusyCallId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-orders-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-amber-900/50 bg-[#1a0f09] text-[#f7ede2] shadow-2xl sm:rounded-3xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-amber-900/40 bg-[#21120a] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h2 id="table-orders-title" className="text-base font-extrabold text-white">
                Meus Pedidos & Conta
              </h2>
              <p className="text-xs font-semibold text-amber-300/90">
                {table?.nome || `Mesa ${table?.numero}`} • Atualização em tempo real
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Atualizar estado"
              aria-label="Atualizar pedidos"
              className="rounded-xl p-2 text-amber-300/80 transition hover:bg-amber-950/60 hover:text-amber-200 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-xl p-2 text-stone-400 transition hover:bg-amber-950/60 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Resumo da Conta da Mesa */}
          <div className="rounded-2xl border border-amber-700/40 bg-gradient-to-br from-[#2b170d] to-[#1d1009] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300/80">
                  Consumo acumulado na mesa
                </span>
                <p className="mt-0.5 text-2xl font-black text-amber-300">
                  {formatKwanza(runningTotal)}
                </p>
                <span className="text-[11px] text-stone-400">
                  {billableOrders.length}{' '}
                  {billableOrders.length === 1 ? 'pedido ativo' : 'pedidos ativos'}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenCallModal('garcom')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-600/40 bg-[#25140b] px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-[#311b10]"
                >
                  <BellRing className="h-3.5 w-3.5 text-amber-400" />
                  <span>Empregado</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCallModal('conta')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Pedir Conta</span>
                </button>
              </div>
            </div>

            {/* Chamados pendentes desta mesa */}
            {pendingCalls.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-amber-900/40 pt-3">
                {pendingCalls.map((call) => (
                  <div
                    key={call.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 text-emerald-200">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      <span>
                        <strong>
                          {call.tipo === 'conta'
                            ? 'Conta solicitada'
                            : 'Empregado chamado'}
                        </strong>{' '}
                        • {formatRelativeTime(call.created_at)}
                        {call.observacao ? ` (${call.observacao})` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busyCallId === call.id}
                      onClick={() => handleCancelCallClick(call.id)}
                      className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-stone-300 hover:bg-black/30 hover:text-red-300"
                    >
                      {busyCallId === call.id ? '...' : 'Cancelar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {actionError && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-950/50 px-3.5 py-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Lista de Pedidos */}
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-amber-900/35 bg-[#21120a]/70 py-10 text-center">
              <ClipboardList className="mx-auto h-9 w-9 text-amber-400/40" />
              <p className="mt-3 text-sm font-bold text-stone-200">
                Ainda não fez nenhum pedido nesta mesa
              </p>
              <p className="mt-1 px-6 text-xs text-stone-400">
                Escolha os pratos e bebidas no cardápio e envie diretamente para a cozinha.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pendente;
                const isCanceled = order.status === 'cancelado';
                const canClientCancel = order.status === 'pendente';
                const isConfirmingThis = confirmCancelId === order.id;

                return (
                  <article
                    key={order.id}
                    className={`rounded-2xl border p-4 ${
                      isCanceled
                        ? 'border-red-900/40 bg-[#1c0f0c]/80 opacity-80'
                        : 'border-amber-900/45 bg-[#23140c]/90'
                    }`}
                  >
                    {/* Topo do pedido */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-white">
                          Pedido #{order.id}
                        </span>
                        <span className="text-xs text-stone-400">
                          {formatTimeHHMM(order.created_at)} •{' '}
                          {formatRelativeTime(order.created_at)}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-stone-300">{meta.description}</p>

                    {/* Barra de progresso (se não estiver cancelado) */}
                    {!isCanceled && (
                      <div className="mt-3 grid grid-cols-5 gap-1">
                        {ORDER_STEPS.map((step, idx) => {
                          const completed = idx <= meta.step;
                          return (
                            <div key={step.key} className="text-center">
                              <div
                                className={`h-1.5 rounded-full transition-all ${
                                  completed ? 'bg-amber-400' : 'bg-stone-800'
                                }`}
                              />
                              <span
                                className={`mt-1 block text-[9px] font-semibold ${
                                  completed ? 'text-amber-200' : 'text-stone-500'
                                }`}
                              >
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Itens do pedido */}
                    <div className="mt-3 space-y-1.5 border-t border-amber-950/60 pt-3">
                      {(order.itens || []).map((item, idx) => (
                        <div
                          key={`${order.id}-${item.menu_item_id}-${idx}`}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-amber-300">
                              {item.quantidade}x
                            </span>{' '}
                            <span className="font-semibold text-stone-100">
                              {item.nome}
                            </span>
                            {item.observacao && (
                              <p className="mt-0.5 text-[11px] italic text-amber-200/75">
                                Obs.: {item.observacao}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-semibold text-stone-300">
                            {formatKwanza(item.subtotal)}
                          </span>
                        </div>
                      ))}

                      {order.observacoes && (
                        <div className="mt-2 rounded-xl border border-amber-800/35 bg-[#170c06] px-3 py-2 text-[11px] text-amber-200/90">
                          <strong>Observações:</strong> {order.observacoes}
                        </div>
                      )}
                    </div>

                    {/* Total + Ação de Cancelamento */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-950/60 pt-3">
                      <div className="text-xs text-stone-400">
                        Total:{' '}
                        <strong
                          className={`text-sm ${
                            isCanceled
                              ? 'text-stone-500 line-through'
                              : 'text-amber-300'
                          }`}
                        >
                          {formatKwanza(order.total)}
                        </strong>
                      </div>

                      {canClientCancel && !isConfirmingThis && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmCancelId(order.id);
                            setCancelReason('');
                            setActionError('');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-xs font-bold text-red-200 transition hover:bg-red-900/50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancelar pedido</span>
                        </button>
                      )}

                      {!canClientCancel && !isCanceled && order.status !== 'entregue' && (
                        <span className="text-[11px] text-stone-400">
                          Confirmado • para alterar, chame um empregado
                        </span>
                      )}

                      {order.status === 'entregue' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Servido</span>
                        </span>
                      )}
                    </div>

                    {/* Confirmação inline de cancelamento */}
                    {canClientCancel && isConfirmingThis && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-red-500/40 bg-red-950/35 p-3">
                        <p className="text-xs font-bold text-red-200">
                          Confirmar cancelamento do Pedido #{order.id}?
                        </p>
                        <input
                          type="text"
                          maxLength={200}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Motivo (opcional, ex: enganei-me no prato)"
                          className="w-full rounded-lg border border-red-900/60 bg-[#170b08] px-3 py-1.5 text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-red-400"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => setConfirmCancelId(null)}
                            className="rounded-lg border border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-800"
                          >
                            Manter pedido
                          </button>
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleConfirmCancel(order.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
                          >
                            {busyOrderId === order.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            <span>Sim, cancelar</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Motivo de cancelamento */}
                    {isCanceled && (
                      <div className="mt-2.5 rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2 text-[11px] text-red-200">
                        <strong>
                          {order.cancelado_por === 'cliente'
                            ? 'Cancelado por si:'
                            : 'Cancelado pela gerência:'}
                        </strong>{' '}
                        {order.motivo_cancelamento || 'Sem motivo especificado'}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
