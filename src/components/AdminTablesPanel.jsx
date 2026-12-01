import { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  BellRing,
  ExternalLink,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatKwanza, RESTAURANT_INFO } from '../lib/formatters';
import {
  buildTableMenuUrl,
  buildTableSessionsMap,
  formatRelativeTime,
  formatTableNumber,
  formatTimeHHMM,
  getDefaultMenuOrigin,
} from '../lib/orderHelpers';
import { printTableBill } from '../lib/printReceipt';

export default function AdminTablesPanel({
  tables = [],
  orders = [],
  calls = [],
  loading = false,
  schemaMissing = false,
  onRefresh,
  onCreateTable,
  onCreateBatch,
  onUpdateTable,
  onToggleTableActive,
  onDeleteTable,
  onOpenQrForTable,
  onRequestCloseBill,
  onCloseStaleAccounts,
}) {
  const [showSingleForm, setShowSingleForm] = useState(false);
  const [showBatchForm, setShowBatchForm] = useState(false);
  const [showPrintSheet, setShowPrintSheet] = useState(false);
  const [printOrigin, setPrintOrigin] = useState(getDefaultMenuOrigin);
  const [editingTableId, setEditingTableId] = useState(null);
  const [editNome, setEditNome] = useState('');
  const [editCapacidade, setEditCapacidade] = useState('4');

  const [singleNumero, setSingleNumero] = useState('');
  const [singleNome, setSingleNome] = useState('');
  const [singleCapacidade, setSingleCapacidade] = useState('4');

  const [batchFrom, setBatchFrom] = useState('1');
  const [batchTo, setBatchTo] = useState('15');
  const [batchPrefix, setBatchPrefix] = useState('Mesa');
  const [batchCapacidade, setBatchCapacidade] = useState('4');

  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [busyStale, setBusyStale] = useState(false);
  const [formError, setFormError] = useState('');

  // Agrupa contas em aberto por mesa e por sessão/cliente (evita misturar clientes diferentes)
  const sessionsSummary = useMemo(
    () => buildTableSessionsMap(orders, calls),
    [orders, calls]
  );
  const tableStatsMap = sessionsSummary.byTable;

  const activeTables = useMemo(
    () => tables.filter((t) => t.ativa),
    [tables]
  );

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await onCreateTable({
        numero: Number(singleNumero),
        nome: singleNome.trim() || `Mesa ${formatTableNumber(singleNumero)}`,
        capacidade: Number(singleCapacidade) || 4,
      });
      setSingleNumero('');
      setSingleNome('');
      setSingleCapacidade('4');
      setShowSingleForm(false);
    } catch (err) {
      setFormError(err?.message || 'Erro ao criar mesa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await onCreateBatch(
        Number(batchFrom),
        Number(batchTo),
        batchPrefix,
        Number(batchCapacidade) || 4
      );
      setShowBatchForm(false);
    } catch (err) {
      setFormError(err?.message || 'Erro ao criar mesas em lote.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveTableEdit = async (table) => {
    const cleanName = editNome.trim();
    if (!cleanName) return;
    try {
      setBusyId(table.id);
      await onUpdateTable?.(table.id, {
        nome: cleanName,
        capacidade: Math.max(1, Number(editCapacidade) || 4),
      });
      setEditingTableId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (table) => {
    const confirmed = window.confirm(
      `Excluir "${table.nome}"? Os pedidos antigos manterão o registo histórico do número da mesa.`
    );
    if (!confirmed) return;
    try {
      setBusyId(table.id);
      await onDeleteTable(table);
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseSession = (table, sess) => {
    onRequestCloseBill?.({
      mode: 'session',
      mesaNumero: table.numero,
      mesaNome: table.nome,
      clientToken: sess.clientToken,
      sessionLabel: sess.displayLabel,
      label: `${table.nome} • ${sess.displayLabel}`,
      orders: sess.orders,
    });
  };

  const handleCloseBill = (table, stats) => {
    onRequestCloseBill?.({
      mode: 'table',
      mesaNumero: table.numero,
      mesaNome: table.nome,
      clientToken: null,
      sessionLabel: 'Mesa completa',
      label: `${table.nome} (${stats.sessions?.length || 1} sessões)`,
      orders: stats.openOrders || [],
    });
  };

  const handleArchiveStale = async () => {
    const confirmed = window.confirm(
      `Arquivar ${sessionsSummary.staleSessions.length} conta(s) já entregue(s) há mais de 2 horas (ou de dias anteriores)?`
    );
    if (!confirmed) return;
    try {
      setBusyStale(true);
      await onCloseStaleAccounts?.(2);
    } finally {
      setBusyStale(false);
    }
  };

  if (schemaMissing) {
    return (
      <div className="rounded-3xl border border-amber-500/40 bg-[#211b13] p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
          <div>
            <h2 className="text-base font-extrabold text-amber-200">
              Tabela de mesas ainda não configurada no Supabase
            </h2>
            <p className="mt-1 text-sm text-stone-300">
              Execute o script{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">
                supabase/orders_schema.sql
              </code>{' '}
              no SQL Editor do Supabase para criar as mesas iniciais e ativar os QR Codes por mesa.
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Recarregar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className={showPrintSheet ? 'no-print space-y-5' : 'space-y-5'}>
      {/* Barra superior de gestão de mesas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-800 bg-[#191f1b] p-4">
        <div>
          <h2 className="text-base font-extrabold text-stone-50">
            Mesas & QR Codes Individuais
          </h2>
          <p className="text-xs text-stone-400">
            Cada mesa tem o seu QR Code exclusivo. Ao ler, o pedido entra identificado automaticamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowBatchForm(false);
              setShowSingleForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Mesa</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowSingleForm(false);
              setShowBatchForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-200 transition hover:border-amber-500/50 hover:text-amber-300"
          >
            <Layers className="h-4 w-4" />
            <span>Criar em Lote</span>
          </button>

          {sessionsSummary.staleSessions.length > 0 && (
            <button
              type="button"
              disabled={busyStale}
              onClick={handleArchiveStale}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs font-bold text-red-200 transition hover:bg-red-900/50 disabled:opacity-50"
            >
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span>
                Limpar {sessionsSummary.staleSessions.length} Conta(s) Antiga(s)
              </span>
            </button>
          )}

          {activeTables.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPrintOrigin(getDefaultMenuOrigin());
                setShowPrintSheet(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir Todos ({activeTables.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Formulário: Nova Mesa Individual */}
      {showSingleForm && (
        <form
          onSubmit={handleSingleSubmit}
          className="rounded-2xl border border-amber-500/40 bg-[#1e221d] p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300">Adicionar Nova Mesa</h3>
            <button
              type="button"
              onClick={() => setShowSingleForm(false)}
              className="text-stone-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <p className="mb-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {formError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Número *
              </label>
              <input
                type="number"
                required
                min="1"
                value={singleNumero}
                onChange={(e) => setSingleNumero(e.target.value)}
                placeholder="Ex: 13"
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Nome da Mesa (opcional)
              </label>
              <input
                type="text"
                value={singleNome}
                onChange={(e) => setSingleNome(e.target.value)}
                placeholder="Ex: Mesa 13 ou Esplanada 01"
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Lugares
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={singleCapacidade}
                onChange={(e) => setSingleCapacidade(e.target.value)}
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSingleForm(false)}
              className="rounded-xl border border-stone-700 px-4 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Criar Mesa</span>
            </button>
          </div>
        </form>
      )}

      {/* Formulário: Criar Mesas em Lote */}
      {showBatchForm && (
        <form
          onSubmit={handleBatchSubmit}
          className="rounded-2xl border border-amber-500/40 bg-[#1e221d] p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300">
              Criar Mesas em Lote (ignora números já existentes)
            </h3>
            <button
              type="button"
              onClick={() => setShowBatchForm(false)}
              className="text-stone-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <p className="mb-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {formError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Do número
              </label>
              <input
                type="number"
                required
                min="1"
                value={batchFrom}
                onChange={(e) => setBatchFrom(e.target.value)}
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Até o número
              </label>
              <input
                type="number"
                required
                min="1"
                value={batchTo}
                onChange={(e) => setBatchTo(e.target.value)}
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Prefixo
              </label>
              <input
                type="text"
                value={batchPrefix}
                onChange={(e) => setBatchPrefix(e.target.value)}
                placeholder="Mesa"
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Lugares padrão
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={batchCapacidade}
                onChange={(e) => setBatchCapacidade(e.target.value)}
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBatchForm(false)}
              className="rounded-xl border border-stone-700 px-4 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Gerar Mesas</span>
            </button>
          </div>
        </form>
      )}

      {/* Grelha de Mesas */}
      {loading && tables.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-stone-400">
          <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
          <p className="text-sm">A carregar mesas...</p>
        </div>
      ) : tables.length === 0 ? (
        <div className="rounded-2xl border border-stone-800 bg-[#191f1b] p-12 text-center">
          <QrCode className="mx-auto h-10 w-10 text-amber-400/50" />
          <p className="mt-3 text-base font-bold text-stone-200">
            Nenhuma mesa cadastrada ainda
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Clique em &ldquo;Criar em Lote&rdquo; para gerar rapidamente Mesa 01 a Mesa 15.
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => {
            const stats = tableStatsMap.get(table.numero) || {
              sessions: [],
              openOrdersCount: 0,
              activeQueueCount: 0,
              openTotal: 0,
              todayOpenTotal: 0,
              openOrders: [],
              hasForgottenWarning: false,
              pendingCall: null,
            };
            const isOccupied = stats.sessions.length > 0;
            const isBusy = busyId === table.id;
            const isEditingThis = editingTableId === table.id;
            const tableTestUrl = `/?mesa=${table.numero}`;

            return (
              <div
                key={table.id ?? table.numero}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  stats.pendingCall || stats.hasForgottenWarning
                    ? 'border-red-500/60 bg-[#241815]'
                    : isOccupied
                      ? 'border-amber-500/50 bg-[#201d15]'
                      : table.ativa
                        ? 'border-stone-800 bg-[#191f1b]'
                        : 'border-stone-800/70 bg-[#141715] opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-stone-50">
                          {table.nome}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full border border-stone-700 bg-stone-900 px-2 py-0.5 text-[10px] font-semibold text-stone-300">
                          <Users className="h-3 w-3 text-amber-400" />
                          {table.capacidade}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-stone-400">
                        /?mesa={table.numero}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleTableActive(table)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
                        table.ativa
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          table.ativa ? 'bg-emerald-400' : 'bg-red-500'
                        }`}
                      />
                      <span>{table.ativa ? 'Ativa' : 'Inativa'}</span>
                    </button>
                  </div>

                  {/* Edição rápida do nome e lugares da mesa */}
                  {isEditingThis && (
                    <div className="mt-3 space-y-2 rounded-xl border border-amber-500/40 bg-stone-950/80 p-3">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editNome}
                          onChange={(e) => setEditNome(e.target.value)}
                          placeholder="Nome (ex: Esplanada 1)"
                          className="col-span-2 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100 outline-none focus:border-amber-500"
                        />
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={editCapacidade}
                          onChange={(e) => setEditCapacidade(e.target.value)}
                          title="Lugares"
                          className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100 outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingTableId(null)}
                          className="rounded-lg border border-stone-700 px-2.5 py-1 text-[11px] font-semibold text-stone-300 hover:bg-stone-800"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveTableEdit(table)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 hover:bg-amber-400"
                        >
                          <Save className="h-3 w-3" />
                          <span>Guardar</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Estado de ocupação / sessões separadas por cliente */}
                  <div className="mt-3 space-y-2 rounded-xl border border-stone-800/80 bg-stone-950/60 p-3">
                    {isOccupied ? (
                      <>
                        {stats.sessions.length > 1 && (
                          <div className="flex items-center justify-between gap-2 border-b border-stone-800/80 pb-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            <span>
                              {stats.sessions.length} sessões separadas na mesa
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCloseBill(table, stats)}
                              className="rounded-md border border-stone-700 bg-stone-900 px-2 py-0.5 text-[10px] font-bold text-stone-300 hover:border-amber-500/50 hover:text-amber-300"
                            >
                              Fechar Todas
                            </button>
                          </div>
                        )}

                        <div className="space-y-2">
                          {stats.sessions.map((sess) => (
                            <div
                              key={sess.clientToken}
                              className={`rounded-lg border p-2.5 ${
                                sess.isLikelyForgotten || sess.isPreviousDay
                                  ? 'border-red-500/50 bg-red-950/30'
                                  : sess.isStale
                                    ? 'border-amber-500/45 bg-amber-950/25'
                                    : 'border-stone-800 bg-stone-900/60'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate text-xs font-extrabold text-stone-100">
                                      {sess.displayLabel}
                                    </span>
                                    {sess.isLikelyForgotten && (
                                      <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                        Conta anterior?
                                      </span>
                                    )}
                                    {!sess.isLikelyForgotten && sess.isPreviousDay && (
                                      <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                        Dia anterior
                                      </span>
                                    )}
                                    {!sess.isLikelyForgotten &&
                                      !sess.isPreviousDay &&
                                      sess.isStale && (
                                        <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-300">
                                          +2h parada
                                        </span>
                                      )}
                                    {sess.activeQueueCount > 0 && (
                                      <span className="rounded bg-orange-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-orange-300">
                                        {sess.activeQueueCount} em andamento
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[10px] text-stone-400">
                                    {formatTimeHHMM(sess.firstOrderAt)} •{' '}
                                    {formatRelativeTime(sess.lastOrderAt)} •{' '}
                                    {sess.ordersCount}{' '}
                                    {sess.ordersCount === 1 ? 'pedido' : 'pedidos'}
                                  </p>
                                  <p className="mt-1 text-sm font-black text-amber-400">
                                    {formatKwanza(sess.total)}
                                  </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      printTableBill(table, sess.orders, {
                                        sessionLabel: sess.displayLabel,
                                      })
                                    }
                                    title={`Imprimir conta de ${sess.displayLabel}`}
                                    className="rounded-lg border border-stone-700 bg-stone-950 p-1.5 text-stone-300 transition hover:border-amber-500/50 hover:text-amber-300"
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleCloseSession(table, sess)}
                                    title={`Fechar apenas a conta de ${sess.displayLabel}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-extrabold text-stone-950 transition hover:bg-amber-400 disabled:opacity-50"
                                  >
                                    <Receipt className="h-3.5 w-3.5" />
                                    <span>Fechar</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs font-medium text-stone-400">
                        Mesa livre — sem conta aberta
                      </p>
                    )}

                    {stats.pendingCall && (
                      <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-[11px] font-bold text-red-200">
                        <BellRing className="h-3.5 w-3.5 animate-bounce text-amber-400" />
                        <span>
                          {stats.pendingCall.tipo === 'conta'
                            ? 'Pediu a conta agora!'
                            : 'Chamou empregado agora!'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Botões de ação da mesa */}
                <div className="mt-3.5 flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenQrForTable(table)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>QR Code</span>
                  </button>

                  <a
                    href={tableTestUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`Abrir menu da ${table.nome} para testar`}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-200 transition hover:border-amber-500/50 hover:text-amber-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Testar</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingTableId(isEditingThis ? null : table.id);
                      setEditNome(table.nome || '');
                      setEditCapacidade(String(table.capacidade || 4));
                    }}
                    title={`Editar ${table.nome}`}
                    aria-label={`Editar ${table.nome}`}
                    className="rounded-xl border border-stone-700 bg-stone-900 p-2 text-stone-300 transition hover:border-amber-500/60 hover:text-amber-300"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(table)}
                    title={`Excluir ${table.nome}`}
                    aria-label={`Excluir ${table.nome}`}
                    className="rounded-xl border border-stone-700 bg-stone-900 p-2 text-stone-400 transition hover:border-red-500/60 hover:bg-red-950/40 hover:text-red-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      </div>

      {/* Modal de Impressão em Lote de Todos os QR Codes */}
      {showPrintSheet && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-4 backdrop-blur-sm print:static print:inset-auto print:overflow-visible print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
        >
          <div className="mx-auto max-w-4xl rounded-3xl border border-stone-800 bg-[#191f1b] p-5 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none">
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Impressão em Lote — QR Codes das Mesas
                </h2>
                <p className="text-xs text-stone-400">
                  Verifique o endereço base abaixo e clique em Imprimir para gerar PDF ou imprimir em A4.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-stone-950 hover:bg-amber-400"
                >
                  <Printer className="h-4 w-4" />
                  <span>Imprimir / Guardar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintSheet(false)}
                  className="rounded-xl p-2 text-stone-400 hover:bg-stone-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="no-print mb-5">
              <label className="mb-1 block text-[11px] font-bold uppercase text-stone-400">
                Domínio / Endereço base dos QR Codes
              </label>
              <input
                type="url"
                value={printOrigin}
                onChange={(e) => setPrintOrigin(e.target.value)}
                className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2 font-mono text-xs text-stone-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="print-qr-grid grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {activeTables.map((table) => {
                const url = buildTableMenuUrl(printOrigin, table.numero);
                return (
                  <div
                    key={table.id ?? table.numero}
                    className="print-qr-card flex flex-col items-center rounded-2xl border-2 border-amber-600/60 bg-white p-5 text-center text-stone-900"
                  >
                    <span className="rounded-full bg-red-600 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">
                      Menu Digital • Pedidos
                    </span>
                    <img
                      src={RESTAURANT_INFO.logoLight}
                      alt={RESTAURANT_INFO.fullName}
                      className="mt-2 h-16 w-auto object-contain"
                    />
                    <div className="mt-1.5 rounded-lg bg-amber-500 px-4 py-1 text-sm font-black uppercase tracking-wider text-stone-950">
                      {table.nome}
                    </div>
                    <p className="mt-2 text-[11px] font-medium text-stone-600">
                      Aponte a câmara para ver o cardápio e pedir
                    </p>
                    <div className="my-3 rounded-xl border border-stone-200 p-2">
                      <QRCodeCanvas
                        value={url}
                        size={164}
                        bgColor="#ffffff"
                        fgColor="#150d09"
                        level="H"
                      />
                    </div>
                    <p className="text-[10px] font-bold text-stone-700">
                      Reservas: {RESTAURANT_INFO.reservationNumber}
                    </p>
                    <p className="mt-0.5 max-w-full truncate font-mono text-[9px] text-stone-500">
                      {url}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
