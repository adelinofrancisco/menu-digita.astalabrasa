import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { formatKwanza } from '../lib/formatters';
import {
  buildTableSessionsMap,
  formatRelativeTime,
  formatTimeHHMM,
  isSameLocalDay,
  ORDER_STATUS_META,
} from '../lib/orderHelpers';
import { requestBrowserNotificationPermission } from '../lib/soundAlert';
import { printOrderTicket, printTableBill } from '../lib/printReceipt';

const CANCEL_REASONS = [
  'Prato esgotou no momento',
  'Cancelado a pedido da mesa',
  'Pedido duplicado',
];

const FILTER_LABELS = {
  active: 'Ativos (Fila)',
  pendente: 'Pendentes',
  em_preparacao: 'Em Preparação',
  pronto: 'Prontos',
  entregue: 'Entregues',
  cancelado: 'Cancelados',
  all: 'Todos',
  vendas_hoje: 'Vendas Hoje',
};

export default function AdminOrdersPanel({
  orders = [],
  calls = [],
  loading = false,
  schemaMissing = false,
  soundEnabled = true,
  onToggleSound,
  onTestSound,
  onRefresh,
  onUpdateOrderStatus,
  onMarkOrderPaid,
  onRequestCloseBill,
  onCloseStaleAccounts,
  onAttendCall,
}) {
  const [statusFilter, setStatusFilter] = useState('active');
  const [tableFilter, setTableFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [busyCallId, setBusyCallId] = useState(null);
  const [busyStale, setBusyStale] = useState(false);
  const [cancelingOrderId, setCancelingOrderId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [, setTimeTick] = useState(0);

  // Atualiza textos "há X min" a cada 30 segundos
  useEffect(() => {
    const id = setInterval(() => setTimeTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const pendingCalls = useMemo(
    () => calls.filter((c) => c.status === 'pendente'),
    [calls]
  );

  const sessionsSummary = useMemo(
    () => buildTableSessionsMap(orders, calls),
    [orders, calls]
  );

  // Mapa rápido (mesaNumero::clientToken -> metadados da sessão) para identificar cada cliente no pedido
  const sessionLookup = useMemo(() => {
    const map = new Map();
    for (const tableEntry of sessionsSummary.byTable.values()) {
      tableEntry.sessions.forEach((sess) => {
        map.set(`${sess.mesaNumero}::${sess.clientToken}`, {
          ...sess,
          totalSessionsOnTable: tableEntry.sessions.length,
        });
      });
    }
    return map;
  }, [sessionsSummary]);

  const metrics = useMemo(() => {
    let pendentes = 0;
    let emPreparo = 0;
    let prontos = 0;
    let faturacaoHoje = 0;
    let vendasHojeCount = 0;

    orders.forEach((o) => {
      if (o.status === 'pendente') pendentes += 1;
      if (o.status === 'confirmado' || o.status === 'em_preparacao') emPreparo += 1;
      if (o.status === 'pronto') prontos += 1;
      if (o.status !== 'cancelado' && isSameLocalDay(o.created_at)) {
        faturacaoHoje += Number(o.total || 0);
        vendasHojeCount += 1;
      }
    });

    return { pendentes, emPreparo, prontos, faturacaoHoje, vendasHojeCount };
  }, [orders]);

  const filterCounts = useMemo(() => {
    const counts = {
      active: 0,
      pendente: 0,
      em_preparacao: 0,
      pronto: 0,
      entregue: 0,
      cancelado: 0,
      all: orders.length,
    };

    orders.forEach((o) => {
      if (['pendente', 'confirmado', 'em_preparacao', 'pronto'].includes(o.status)) {
        counts.active += 1;
      }
      if (o.status === 'pendente') counts.pendente += 1;
      if (o.status === 'confirmado' || o.status === 'em_preparacao') {
        counts.em_preparacao += 1;
      }
      if (o.status === 'pronto') counts.pronto += 1;
      if (o.status === 'entregue') counts.entregue += 1;
      if (o.status === 'cancelado') counts.cancelado += 1;
    });

    return counts;
  }, [orders]);

  const distinctTables = useMemo(() => {
    const map = new Map();
    orders.forEach((o) => {
      if (!map.has(o.mesa_numero)) map.set(o.mesa_numero, o.mesa_nome);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return orders.filter((o) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' &&
          ['pendente', 'confirmado', 'em_preparacao', 'pronto'].includes(o.status)) ||
        (statusFilter === 'em_preparacao' &&
          ['confirmado', 'em_preparacao'].includes(o.status)) ||
        (statusFilter === 'vendas_hoje' &&
          o.status !== 'cancelado' &&
          isSameLocalDay(o.created_at)) ||
        o.status === statusFilter;

      const matchesTable =
        tableFilter === 'all' || String(o.mesa_numero) === String(tableFilter);

      const matchesSearch =
        !query ||
        String(o.id).includes(query) ||
        (o.mesa_nome || '').toLowerCase().includes(query) ||
        (o.cliente_nome || '').toLowerCase().includes(query) ||
        (o.observacoes || '').toLowerCase().includes(query) ||
        (o.itens || []).some((it) => (it.nome || '').toLowerCase().includes(query));

      return matchesStatus && matchesTable && matchesSearch;
    });
  }, [orders, statusFilter, tableFilter, searchTerm]);

  const handleStatusChange = async (order, nextStatus, motivo = '') => {
    try {
      setBusyOrderId(order.id);
      await onUpdateOrderStatus(order, nextStatus, motivo);
      if (cancelingOrderId === order.id) {
        setCancelingOrderId(null);
        setCancelReason('');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAttend = async (call) => {
    try {
      setBusyCallId(call.id);
      await onAttendCall(call);
    } finally {
      setBusyCallId(null);
    }
  };

  const handleMarkPaid = async (order) => {
    try {
      setBusyOrderId(order.id);
      await onMarkOrderPaid?.(order);
    } finally {
      setBusyOrderId(null);
    }
  };

  const openSessionCloseModal = (sess, mesaNomeOverride = null) => {
    const mesaNome = mesaNomeOverride || sess.mesaNome;
    onRequestCloseBill?.({
      mode: 'session',
      mesaNumero: sess.mesaNumero,
      mesaNome,
      clientToken: sess.clientToken,
      sessionLabel: sess.displayLabel,
      label: `${mesaNome} • ${sess.displayLabel}`,
      orders: sess.orders,
    });
  };

  const openTableCloseModal = (mesaNumero, mesaNome) => {
    const tableEntry = sessionsSummary.byTable.get(Number(mesaNumero));
    onRequestCloseBill?.({
      mode: 'table',
      mesaNumero: Number(mesaNumero),
      mesaNome: mesaNome || tableEntry?.mesaNome || `Mesa ${mesaNumero}`,
      clientToken: null,
      sessionLabel: 'Mesa completa',
      label: `${mesaNome || `Mesa ${mesaNumero}`} (Todas as sessões)`,
      orders: tableEntry?.openOrders || [],
    });
  };

  const handleArchiveStale = async () => {
    const count = sessionsSummary.staleSessions.length;
    const confirmed = window.confirm(
      `Arquivar ${count} conta(s) já entregue(s) há mais de 2 horas (ou de dias anteriores)?\n\nPedidos ainda em preparação não serão afetados.`
    );
    if (!confirmed) return;
    try {
      setBusyStale(true);
      await onCloseStaleAccounts?.(2);
    } finally {
      setBusyStale(false);
    }
  };

  const handleEnableBrowserNotifs = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPerm(res);
  };

  if (schemaMissing) {
    return (
      <div className="rounded-3xl border border-amber-500/40 bg-[#211b13] p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-amber-200">
              Falta executar o script de Pedidos e Mesas no Supabase
            </h2>
            <p className="text-sm text-stone-300">
              O seu Supabase já está ligado, mas as tabelas{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">
                mesas
              </code>
              ,{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">
                pedidos
              </code>{' '}
              e{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">
                chamados_mesa
              </code>{' '}
              ainda não existem na base de dados.
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-xs text-stone-300">
              <li>
                Abra o painel do seu projeto em <strong>supabase.com → SQL Editor</strong>.
              </li>
              <li>
                Copie e execute todo o conteúdo do ficheiro{' '}
                <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300">
                  supabase/orders_schema.sql
                </code>
                .
              </li>
              <li>Clique no botão abaixo para recarregar o painel de pedidos.</li>
            </ol>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 transition hover:bg-amber-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Já executei o SQL — Recarregar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controlo de Som + Notificações em Tempo Real */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-stone-800 bg-[#191f1b] px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
          <span>Receção de pedidos em tempo real ativa</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              soundEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>{soundEnabled ? 'Som Ativo' : 'Som Silenciado'}</span>
          </button>

          <button
            type="button"
            onClick={onTestSound}
            className="rounded-xl border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-300 transition hover:border-amber-500/50 hover:text-amber-300"
          >
            Testar Som
          </button>

          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={handleEnableBrowserNotifs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Ativar Alertas Desktop</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-300 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Cartões Grandes de Navegação / Filtro de Pedidos */}
      <section
        aria-label="Filtros de pedidos"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <button
          type="button"
          aria-pressed={statusFilter === 'active'}
          onClick={() => setStatusFilter('active')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            statusFilter === 'active'
              ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-950/30 ring-1 ring-amber-400/60'
              : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-amber-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Ativos (Fila)
          </span>
          <p className="mt-1 text-2xl font-black text-white">{filterCounts.active}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Fila em andamento
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'pendente'}
          onClick={() => setStatusFilter('pendente')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            statusFilter === 'pendente'
              ? 'border-amber-400 bg-amber-500/20 shadow-lg shadow-amber-950/40 ring-1 ring-amber-400/60'
              : metrics.pendentes > 0
                ? 'border-amber-500/60 bg-amber-500/10 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-500/15'
                : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-amber-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Pendentes
            </span>
            {metrics.pendentes > 0 && (
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400" />
            )}
          </div>
          <p className="mt-1 text-2xl font-black text-white">{metrics.pendentes}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Aguardam confirmação
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'em_preparacao'}
          onClick={() => setStatusFilter('em_preparacao')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
            statusFilter === 'em_preparacao'
              ? 'border-orange-400 bg-orange-500/20 shadow-lg shadow-orange-950/40 ring-1 ring-orange-400/60'
              : metrics.emPreparo > 0
                ? 'border-orange-500/50 bg-orange-500/10 hover:-translate-y-0.5 hover:border-orange-400 hover:bg-orange-500/15'
                : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-orange-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
            Em Preparação
          </span>
          <p className="mt-1 text-2xl font-black text-white">{metrics.emPreparo}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Confirmados / cozinha
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'pronto'}
          onClick={() => setStatusFilter('pronto')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            statusFilter === 'pronto'
              ? 'border-emerald-400 bg-emerald-500/20 shadow-lg shadow-emerald-950/40 ring-1 ring-emerald-400/60'
              : metrics.prontos > 0
                ? 'border-emerald-500/50 bg-emerald-500/10 hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-500/15'
                : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-emerald-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Prontos
            </span>
            {metrics.prontos > 0 && (
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
            )}
          </div>
          <p className="mt-1 text-2xl font-black text-white">{metrics.prontos}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Para servir à mesa
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'entregue'}
          onClick={() => setStatusFilter('entregue')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            statusFilter === 'entregue'
              ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-950/30 ring-1 ring-sky-400/60'
              : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-sky-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
            Entregues
          </span>
          <p className="mt-1 text-2xl font-black text-white">{filterCounts.entregue}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Servidos à mesa
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'cancelado'}
          onClick={() => setStatusFilter('cancelado')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
            statusFilter === 'cancelado'
              ? 'border-red-400 bg-red-500/15 shadow-lg shadow-red-950/30 ring-1 ring-red-400/60'
              : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-red-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-red-300">
            Cancelados
          </span>
          <p className="mt-1 text-2xl font-black text-white">{filterCounts.cancelado}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Pedidos anulados
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-300 ${
            statusFilter === 'all'
              ? 'border-stone-300 bg-stone-500/20 shadow-lg ring-1 ring-stone-300/50'
              : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-stone-500/60 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
            Todos
          </span>
          <p className="mt-1 text-2xl font-black text-white">{filterCounts.all}</p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            Histórico completo
          </span>
        </button>

        <button
          type="button"
          aria-pressed={statusFilter === 'vendas_hoje'}
          onClick={() => setStatusFilter('vendas_hoje')}
          className={`group cursor-pointer rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            statusFilter === 'vendas_hoje'
              ? 'border-amber-400 bg-amber-500/20 shadow-lg shadow-amber-950/40 ring-1 ring-amber-400/60'
              : 'border-stone-800 bg-[#191f1b] hover:-translate-y-0.5 hover:border-amber-500/50 hover:bg-[#1f2520]'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
            Vendas Hoje
          </span>
          <p className="mt-1 truncate text-xl font-black text-amber-300 sm:text-2xl">
            {formatKwanza(metrics.faturacaoHoje)}
          </p>
          <span className="text-[11px] text-stone-400 group-hover:text-stone-300">
            {metrics.vendasHojeCount > 0
              ? `${metrics.vendasHojeCount} ${metrics.vendasHojeCount === 1 ? 'pedido' : 'pedidos'} não cancelados`
              : 'Pedidos não cancelados'}
          </span>
        </button>
      </section>

      {/* Alertas Automáticos de Contas Esquecidas / Antigas */}
      {(sessionsSummary.forgottenAlerts.length > 0 ||
        sessionsSummary.staleSessions.length > 0) && (
        <section className="space-y-2.5 rounded-2xl border border-amber-500/60 bg-[#261c10] p-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Proteção contra Contas Esquecidas</span>
            </div>

            {sessionsSummary.staleSessions.length > 0 && (
              <button
                type="button"
                disabled={busyStale}
                onClick={handleArchiveStale}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {busyStale ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Receipt className="h-3.5 w-3.5" />
                )}
                <span>
                  Arquivar {sessionsSummary.staleSessions.length} Conta(s) Antiga(s) (+2h)
                </span>
              </button>
            )}
          </div>

          {sessionsSummary.forgottenAlerts.map((alert) => {
            const sess = alert.forgottenSession;
            const sessKey = `${sess.mesaNumero}::${sess.clientToken}`;
            return (
              <div
                key={sessKey}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-[#1a150e] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-amber-200">
                    Novo cliente na <span className="text-white">{alert.mesaNome}</span> — existe uma conta anterior em aberto!
                  </p>
                  <p className="mt-0.5 text-stone-300">
                    <strong>{sess.displayLabel}</strong> ({formatTimeHHMM(sess.firstOrderAt)} •{' '}
                    {formatRelativeTime(sess.lastOrderAt)}) •{' '}
                    <strong className="text-amber-300">{formatKwanza(sess.total)}</strong> já entregue antes do novo cliente ({alert.newestSession.displayLabel}).
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      printTableBill(
                        { nome: alert.mesaNome, numero: alert.mesaNumero },
                        sess.orders,
                        { sessionLabel: sess.displayLabel }
                      )
                    }
                    title="Imprimir conta desta sessão anterior"
                    className="rounded-lg border border-stone-700 bg-stone-900 p-1.5 text-stone-300 hover:border-amber-500/50 hover:text-amber-300"
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openSessionCloseModal(sess, alert.mesaNome)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-stone-950 hover:bg-amber-400"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Fechar conta anterior</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Chamados de Mesa Pendentes (Chamar Empregado / Pedir a Conta) */}
      {pendingCalls.length > 0 && (
        <section className="rounded-2xl border border-red-500/50 bg-gradient-to-r from-red-950/50 via-[#251613] to-[#1e1812] p-4 shadow-lg">
          <div className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-red-300">
            <BellRing className="h-4 w-4 animate-bounce text-amber-400" />
            <span>Chamados de Mesa Pendentes ({pendingCalls.length})</span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {pendingCalls.map((call) => {
              const isConta = call.tipo === 'conta';
              const callSession = call.client_token
                ? sessionLookup.get(`${call.mesa_numero}::${call.client_token}`)
                : null;
              const unservedInCallSession = callSession
                ? callSession.orders.filter((o) =>
                    ['pendente', 'confirmado', 'em_preparacao'].includes(o.status)
                  ).length
                : 0;

              return (
                <div
                  key={call.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/35 bg-[#161a18]/90 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isConta
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {isConta ? (
                          <Receipt className="h-4 w-4" />
                        ) : (
                          <BellRing className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-amber-500 px-2 py-0.5 text-xs font-black text-stone-950">
                            {call.mesa_nome}
                          </span>
                          <span className="text-sm font-bold text-white">
                            {isConta ? 'Pediu a Conta' : 'Chamou Empregado'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-stone-400">
                          {formatTimeHHMM(call.created_at)} •{' '}
                          {formatRelativeTime(call.created_at)}
                          {callSession ? ` • ${callSession.displayLabel}` : ''}
                        </p>
                        {isConta && callSession && (
                          <div className="mt-1 space-y-0.5">
                            <p className="text-xs font-extrabold text-amber-300">
                              Subtotal desta sessão: {formatKwanza(callSession.total)} (
                              {callSession.ordersCount}{' '}
                              {callSession.ordersCount === 1 ? 'pedido' : 'pedidos'})
                              {callSession.totalSessionsOnTable > 1 && (
                                <span className="ml-1 font-normal text-stone-400">
                                  — separado de outras sessões da mesa
                                </span>
                              )}
                            </p>
                            {unservedInCallSession > 0 && (
                              <p className="text-[11px] font-bold text-orange-300">
                                ⚠ {unservedInCallSession}{' '}
                                {unservedInCallSession === 1
                                  ? 'pedido ainda em preparo/pendente'
                                  : 'pedidos ainda em preparo/pendentes'}{' '}
                                — escolha no fecho se finaliza ou cancela
                              </p>
                            )}
                          </div>
                        )}
                        {call.observacao && (
                          <p className="mt-1 text-xs font-medium text-amber-200">
                            {call.observacao}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {isConta && callSession && (
                      <button
                        type="button"
                        onClick={() =>
                          printTableBill(
                            { nome: call.mesa_nome, numero: call.mesa_numero },
                            callSession.orders,
                            { sessionLabel: callSession.displayLabel }
                          )
                        }
                        title="Imprimir conta apenas desta sessão"
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-bold text-stone-200 transition hover:border-amber-500/50 hover:text-amber-300"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimir</span>
                      </button>
                    )}

                    {isConta && (
                      <button
                        type="button"
                        onClick={() =>
                          callSession && call.client_token
                            ? openSessionCloseModal(callSession, call.mesa_nome)
                            : openTableCloseModal(call.mesa_numero, call.mesa_nome)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        <span>
                          {callSession ? 'Fechar esta Sessão' : 'Fechar Conta'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyCallId === call.id}
                      onClick={() => handleAttend(call)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-stone-950 transition hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {busyCallId === call.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Atendido</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Pesquisa e Filtro por Mesa */}
      <section className="rounded-2xl border border-stone-800 bg-[#191f1b] p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar por #pedido, mesa, cliente ou prato..."
              className="w-full rounded-xl border border-stone-700 bg-stone-900/80 py-2 pl-10 pr-8 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            aria-label="Filtrar por mesa"
            className="rounded-xl border border-stone-700 bg-stone-900/80 px-3 py-2 text-sm text-stone-100 outline-none focus:border-amber-500"
          >
            <option value="all">Todas as mesas</option>
            {distinctTables.map(([num, name]) => (
              <option key={num} value={String(num)}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Lista de Pedidos */}
      {loading && orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-stone-400">
          <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
          <p className="text-sm">A carregar pedidos...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-stone-800 bg-[#191f1b] p-12 text-center">
          <Sparkles className="mx-auto h-9 w-9 text-amber-400/50" />
          <p className="mt-3 text-base font-bold text-stone-200">
            {FILTER_LABELS[statusFilter]
              ? `Nenhum pedido em ${FILTER_LABELS[statusFilter]}`
              : 'Nenhum pedido nesta vista'}
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Assim que um cliente ler o QR Code de uma mesa e fizer um pedido, ele aparecerá aqui instantaneamente.
          </p>
          {(statusFilter !== 'active' || tableFilter !== 'all' || searchTerm) && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {statusFilter !== 'active' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                >
                  Ver Ativos (Fila)
                </button>
              )}
              {statusFilter !== 'all' && orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setTableFilter('all');
                    setSearchTerm('');
                  }}
                  className="rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-stone-200 transition hover:border-amber-500/50 hover:text-amber-200"
                >
                  Ver Todos ({orders.length})
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pendente;
            const isBusy = busyOrderId === order.id;
            const isPending = order.status === 'pendente';
            const isReady = order.status === 'pronto';
            const isCanceled = order.status === 'cancelado';
            const isCancelingThis = cancelingOrderId === order.id;
            const orderSession = order.client_token
              ? sessionLookup.get(`${order.mesa_numero}::${order.client_token}`)
              : null;

            return (
              <article
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  isPending
                    ? 'border-amber-500/70 bg-[#221d14] shadow-lg shadow-amber-950/30'
                    : isReady
                      ? 'border-emerald-500/60 bg-[#15221b]'
                      : isCanceled
                        ? 'border-stone-800/80 bg-[#171616] opacity-75'
                        : 'border-stone-800 bg-[#191f1b]'
                }`}
              >
                <div>
                  {/* Cabeçalho do Cartão */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-xl bg-amber-500 px-3 py-1 text-xs font-black uppercase tracking-wider text-stone-950">
                        {order.mesa_nome}
                      </span>
                      {orderSession && orderSession.totalSessionsOnTable > 1 && (
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                            orderSession.isLikelyForgotten
                              ? 'border-red-500/50 bg-red-950/50 text-red-200'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          Sessão {orderSession.sessionIndex}
                        </span>
                      )}
                      <span className="text-sm font-extrabold text-stone-100">
                        #{order.id}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                        <Clock className="h-3 w-3" />
                        {formatTimeHHMM(order.created_at)} •{' '}
                        {formatRelativeTime(order.created_at)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => printOrderTicket(order)}
                        title="Imprimir comanda deste pedido"
                        aria-label={`Imprimir comanda do pedido #${order.id}`}
                        className="rounded-lg border border-stone-700 bg-stone-900/80 p-1.5 text-stone-300 transition hover:border-amber-500/50 hover:text-amber-300"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        <span>{meta.shortLabel}</span>
                      </span>
                    </div>
                  </div>

                  {order.cliente_nome && (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-stone-300">
                      <User className="h-3.5 w-3.5 text-amber-400" />
                      <span>Cliente: {order.cliente_nome}</span>
                    </div>
                  )}

                  {/* Lista de Itens */}
                  <div className="mt-3 space-y-2 rounded-xl border border-stone-800/90 bg-stone-950/50 p-3">
                    {(order.itens || []).map((item, idx) => (
                      <div
                        key={`${order.id}-${item.menu_item_id}-${idx}`}
                        className="flex items-start justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="mr-1.5 inline-flex min-w-[1.6rem] justify-center rounded-md bg-amber-500/20 px-1.5 py-0.5 text-xs font-black text-amber-300">
                            {item.quantidade}x
                          </span>
                          <span className="font-bold text-stone-100">{item.nome}</span>
                          {item.observacao && (
                            <p className="mt-0.5 pl-8 text-xs font-medium text-amber-300">
                              Obs.: {item.observacao}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-stone-400">
                          {formatKwanza(item.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Observações gerais */}
                  {order.observacoes && (
                    <div className="mt-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      <strong>Nota do cliente:</strong> {order.observacoes}
                    </div>
                  )}

                  {/* Motivo de cancelamento */}
                  {isCanceled && (
                    <div className="mt-2.5 rounded-xl border border-red-500/35 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                      <strong>
                        {order.cancelado_por === 'cliente'
                          ? 'Cancelado pelo cliente:'
                          : 'Cancelado pela gerência:'}
                      </strong>{' '}
                      {order.motivo_cancelamento || 'Sem motivo'}
                    </div>
                  )}
                </div>

                {/* Rodapé: Total + Botões de Fluxo */}
                <div className="mt-4 border-t border-stone-800/90 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Total do Pedido
                      </span>
                      <p
                        className={`text-lg font-black ${
                          isCanceled
                            ? 'text-stone-500 line-through'
                            : 'text-amber-400'
                        }`}
                      >
                        {formatKwanza(order.total)}
                      </p>
                    </div>

                    {/* Botões de ação rápida conforme o estado */}
                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === 'pendente' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(order, 'confirmado')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 shadow-md transition hover:bg-emerald-400 disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>Confirmar Pedido</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setCancelingOrderId(order.id);
                              setCancelReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-bold text-red-200 transition hover:bg-red-900/50 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Recusar</span>
                          </button>
                        </>
                      )}

                      {order.status === 'confirmado' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(order, 'em_preparacao')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400 disabled:opacity-50"
                          >
                            <ChefHat className="h-3.5 w-3.5" />
                            <span>Iniciar Preparo</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(order, 'pronto')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Pronto</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setCancelingOrderId(order.id);
                              setCancelReason('');
                            }}
                            className="rounded-xl border border-stone-700 px-2.5 py-2 text-xs font-semibold text-stone-400 hover:border-red-500/40 hover:text-red-300"
                          >
                            Cancelar
                          </button>
                        </>
                      )}

                      {order.status === 'em_preparacao' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(order, 'pronto')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-emerald-400 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Marcar Pronto</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setCancelingOrderId(order.id);
                              setCancelReason('');
                            }}
                            className="rounded-xl border border-stone-700 px-2.5 py-2 text-xs font-semibold text-stone-400 hover:border-red-500/40 hover:text-red-300"
                          >
                            Cancelar
                          </button>
                        </>
                      )}

                      {order.status === 'pronto' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(order, 'entregue')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-emerald-400 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Marcar Entregue</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleMarkPaid(order)}
                            title="Marca este pedido como entregue e pago imediatamente"
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>Entregue e Pago</span>
                          </button>
                        </>
                      )}

                      {order.status === 'entregue' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              order.conta_fechada
                                ? 'bg-stone-800 text-stone-400'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {order.conta_fechada ? 'Pago / Fechado' : 'Em aberto'}
                          </span>
                          {!order.conta_fechada && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMarkPaid(order)}
                                title="Marca apenas este pedido como pago"
                                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Marcar Pago</span>
                              </button>
                              {orderSession && orderSession.ordersCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSessionCloseModal(orderSession, order.mesa_nome)
                                  }
                                  title="Fecha todos os pedidos desta sessão/cliente"
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>Fechar Sessão</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Caixa inline de cancelamento pela gerência */}
                  {isCancelingThis && (
                    <div className="mt-3 space-y-2 rounded-xl border border-red-500/40 bg-red-950/35 p-3">
                      <p className="text-xs font-bold text-red-200">
                        Motivo do cancelamento (visível ao cliente):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CANCEL_REASONS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCancelReason(preset)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                              cancelReason === preset
                                ? 'border-red-400 bg-red-600 text-white'
                                : 'border-red-900/60 bg-stone-950/70 text-stone-300 hover:border-red-500/50'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        maxLength={200}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Escreva outro motivo (opcional)..."
                        className="w-full rounded-lg border border-red-900/60 bg-stone-950/80 px-3 py-1.5 text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-red-400"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setCancelingOrderId(null)}
                          className="rounded-lg border border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-800"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleStatusChange(order, 'cancelado', cancelReason)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Confirmar Cancelamento</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
