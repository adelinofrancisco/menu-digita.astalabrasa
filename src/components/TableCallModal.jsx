import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Loader2,
  Receipt,
  X,
} from 'lucide-react';
import { formatKwanza } from '../lib/formatters';

const PAYMENT_OPTIONS = ['TPA / Multicaixa', 'Dinheiro', 'Transferência'];

export default function TableCallModal({
  isOpen,
  initialType = 'garcom',
  onClose,
  table,
  runningTotal = 0,
  inProgressOrdersCount = 0,
  onSendCall,
}) {
  const [tipo, setTipo] = useState(initialType);
  const [paymentMethod, setPaymentMethod] = useState('TPA / Multicaixa');
  const [observacao, setObservacao] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentSuccess, setSentSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTipo(initialType || 'garcom');
      setObservacao('');
      setError('');
      setSentSuccess(false);
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !sending) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, sending, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const finalObs =
        tipo === 'conta'
          ? [
              `Pagamento: ${paymentMethod}`,
              observacao.trim() ? observacao.trim() : null,
            ]
              .filter(Boolean)
              .join(' • ')
          : observacao.trim();

      await onSendCall({ tipo, observacao: finalObs });
      setSentSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1100);
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar o chamado.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-call-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-amber-900/50 bg-[#1a0f09] text-[#f7ede2] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-amber-900/40 bg-[#21120a] px-5 py-4">
          <div>
            <h2 id="table-call-title" className="text-base font-extrabold text-white">
              Atendimento na Mesa
            </h2>
            <p className="text-xs font-semibold text-amber-300/90">
              {table?.nome || `Mesa ${table?.numero}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-stone-400 transition hover:bg-amber-950/60 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {sentSuccess ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
              <h3 className="mt-3 text-base font-extrabold text-white">
                {tipo === 'conta'
                  ? 'Pedido de conta enviado!'
                  : 'Empregado chamado!'}
              </h3>
              <p className="mt-1 text-xs text-stone-300">
                A nossa equipa já foi notificada e vai dirigir-se à{' '}
                {table?.nome || `Mesa ${table?.numero}`}.
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-950/50 px-3.5 py-3 text-xs text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Seleção do tipo de chamado */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTipo('garcom')}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-center transition ${
                    tipo === 'garcom'
                      ? 'border-amber-500 bg-amber-500/15 text-amber-100 ring-1 ring-amber-400/30'
                      : 'border-amber-900/40 bg-[#23140c] text-stone-300 hover:border-amber-700/60'
                  }`}
                >
                  <BellRing className="h-6 w-6 text-amber-400" />
                  <span className="text-xs font-extrabold">Chamar Empregado</span>
                  <span className="text-[10px] text-stone-400">Dúvidas ou apoio</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTipo('conta')}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-center transition ${
                    tipo === 'conta'
                      ? 'border-amber-500 bg-amber-500/15 text-amber-100 ring-1 ring-amber-400/30'
                      : 'border-amber-900/40 bg-[#23140c] text-stone-300 hover:border-amber-700/60'
                  }`}
                >
                  <Receipt className="h-6 w-6 text-amber-400" />
                  <span className="text-xs font-extrabold">Pedir a Conta</span>
                  <span className="text-[10px] text-amber-300">
                    {runningTotal > 0 ? formatKwanza(runningTotal) : 'Fechar mesa'}
                  </span>
                </button>
              </div>

              {tipo === 'conta' && inProgressOrdersCount > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-500/45 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Tem <strong>{inProgressOrdersCount}</strong>{' '}
                    {inProgressOrdersCount === 1
                      ? 'pedido ainda em andamento'
                      : 'pedidos ainda em andamento'}
                    . Informe o empregado se pretende recebê-lo ou cancelar no fecho da conta.
                  </span>
                </div>
              )}

              {tipo === 'conta' && (
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                    Preferência de pagamento
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PAYMENT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPaymentMethod(opt)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                          paymentMethod === opt
                            ? 'border-amber-400 bg-amber-500 text-stone-950'
                            : 'border-amber-900/40 bg-[#23140c] text-stone-300 hover:border-amber-700'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                  Nota rápida (opcional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder={
                    tipo === 'conta'
                      ? 'Ex: Com fatura / NIF, dividir por 2...'
                      : 'Ex: Mais talheres, guardanapos, alterar pedido...'
                  }
                  className="w-full rounded-xl border border-amber-900/40 bg-[#22130b] px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500/70"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-amber-400 disabled:opacity-60"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>A notificar equipa...</span>
                  </>
                ) : (
                  <>
                    {tipo === 'conta' ? (
                      <Receipt className="h-4 w-4" />
                    ) : (
                      <BellRing className="h-4 w-4" />
                    )}
                    <span>
                      {tipo === 'conta' ? 'Solicitar a Conta' : 'Chamar Empregado'}
                    </span>
                  </>
                )}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
