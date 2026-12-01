/* global __LAN_IP__ */

export const ORDER_STATUS_META = {
  pendente: {
    label: 'Aguardando confirmação',
    shortLabel: 'Pendente',
    step: 0,
    badgeClass: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    dotClass: 'bg-amber-400 animate-pulse',
    description: 'Pedido recebido. A gerência irá confirmar em instantes.',
  },
  confirmado: {
    label: 'Confirmado',
    shortLabel: 'Confirmado',
    step: 1,
    badgeClass: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
    dotClass: 'bg-sky-400',
    description: 'O seu pedido foi confirmado pela equipa!',
  },
  em_preparacao: {
    label: 'Em preparação',
    shortLabel: 'A preparar',
    step: 2,
    badgeClass: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
    dotClass: 'bg-orange-400 animate-pulse',
    description: 'A cozinha está a preparar o seu pedido neste momento.',
  },
  pronto: {
    label: 'Pronto para servir',
    shortLabel: 'Pronto',
    step: 3,
    badgeClass: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200',
    dotClass: 'bg-emerald-400 animate-pulse',
    description: 'O seu pedido está pronto e vai a caminho da sua mesa!',
  },
  entregue: {
    label: 'Entregue',
    shortLabel: 'Entregue',
    step: 4,
    badgeClass: 'border-emerald-700/50 bg-emerald-950/60 text-emerald-300',
    dotClass: 'bg-emerald-500',
    description: 'Pedido servido na mesa. Bom apetite!',
  },
  cancelado: {
    label: 'Cancelado',
    shortLabel: 'Cancelado',
    step: -1,
    badgeClass: 'border-red-500/50 bg-red-500/15 text-red-300',
    dotClass: 'bg-red-500',
    description: 'Este pedido foi cancelado.',
  },
};

export const ORDER_STEPS = [
  { key: 'pendente', label: 'Recebido' },
  { key: 'confirmado', label: 'Confirmado' },
  { key: 'em_preparacao', label: 'A preparar' },
  { key: 'pronto', label: 'Pronto' },
  { key: 'entregue', label: 'Entregue' },
];

export function formatTimeHHMM(isoDate) {
  if (!isoDate) return '--:--';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('pt-AO', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(isoDate) {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'agora mesmo';
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return 'agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  if (diffHours < 24) {
    return remMin > 0 ? `há ${diffHours}h ${remMin}m` : `há ${diffHours}h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `há ${diffDays}d`;
}

export function isSameLocalDay(isoDate) {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

const CLIENT_TOKEN_TTL_MS = 10 * 60 * 60 * 1000; // 10 horas: evita reutilizar sessão de ontem
export const STALE_ACCOUNT_MINUTES = 120; // 2 horas após entrega sem fechar conta
export const FORGOTTEN_GAP_MINUTES = 25; // diferença entre sessão entregue anterior e novo cliente

function generateRawToken() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tok-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Gera ou recupera um token de sessão único do cliente para uma mesa específica.
 * Renova automaticamente após 10 horas (corte de dia) para nunca misturar visitas de dias diferentes.
 */
export function getOrCreateClientToken(mesaNumero) {
  const storageKey = `astlabrasa_table_token_v1_${mesaNumero}`;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (
          parsed?.token &&
          parsed.token.length >= 12 &&
          Date.now() - Number(parsed.createdAt || 0) < CLIENT_TOKEN_TTL_MS
        ) {
          return parsed.token;
        }
      } catch {
        // Compatibilidade com formato antigo em string simples — migra para objeto com timestamp
        if (raw.length >= 12) {
          localStorage.setItem(
            storageKey,
            JSON.stringify({ token: raw, createdAt: Date.now() })
          );
          return raw;
        }
      }
    }

    const generated = generateRawToken();
    localStorage.setItem(
      storageKey,
      JSON.stringify({ token: generated, createdAt: Date.now() })
    );
    return generated;
  } catch {
    return generateRawToken();
  }
}

/**
 * Força a geração de uma nova sessão limpa para a mesa (ex.: depois de a conta ser fechada).
 */
export function resetClientToken(mesaNumero) {
  const storageKey = `astlabrasa_table_token_v1_${mesaNumero}`;
  const generated = generateRawToken();
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ token: generated, createdAt: Date.now() })
    );
  } catch {
    // Ignorar
  }
  return generated;
}

/**
 * Agrupa pedidos em aberto por (mesa_numero -> sessões de client_token) e deteta automaticamente:
 * - Sessões antigas/esquecidas (entregues há >= 2h ou de dias anteriores)
 * - Novo cliente numa mesa onde uma sessão anterior já entregue ficou aberta por esquecimento
 */
export function buildTableSessionsMap(orders = [], calls = []) {
  const nowMs = Date.now();
  const byTable = new Map();

  // Agrupar pedidos abertos não cancelados por mesa -> client_token
  orders.forEach((order) => {
    if (order.conta_fechada || order.status === 'cancelado') return;
    const mesaNum = Number(order.mesa_numero);
    if (!byTable.has(mesaNum)) {
      byTable.set(mesaNum, {
        mesaNumero: mesaNum,
        mesaNome: order.mesa_nome || `Mesa ${formatTableNumber(mesaNum)}`,
        sessionsByToken: new Map(),
      });
    }
    const tEntry = byTable.get(mesaNum);
    const tokenKey = order.client_token || `legacy-${order.id}`;
    if (!tEntry.sessionsByToken.has(tokenKey)) {
      tEntry.sessionsByToken.set(tokenKey, {
        clientToken: tokenKey,
        mesaNumero: mesaNum,
        mesaNome: tEntry.mesaNome,
        clienteNome: null,
        orders: [],
        total: 0,
        pendingCall: null,
      });
    }
    const sess = tEntry.sessionsByToken.get(tokenKey);
    sess.orders.push(order);
    sess.total += Number(order.total || 0);
    if (!sess.clienteNome && order.cliente_nome) {
      sess.clienteNome = order.cliente_nome;
    }
  });

  // Associar chamados pendentes às respetivas sessões
  const pendingCallsByTable = new Map();
  calls.forEach((call) => {
    if (call.status !== 'pendente') return;
    const mesaNum = Number(call.mesa_numero);
    if (!pendingCallsByTable.has(mesaNum)) pendingCallsByTable.set(mesaNum, []);
    pendingCallsByTable.get(mesaNum).push(call);

    const tEntry = byTable.get(mesaNum);
    if (tEntry && call.client_token && tEntry.sessionsByToken.has(call.client_token)) {
      tEntry.sessionsByToken.get(call.client_token).pendingCall = call;
    }
  });

  const result = new Map();
  const forgottenAlerts = [];
  const staleSessions = [];

  for (const [mesaNum, tEntry] of byTable.entries()) {
    const sessions = Array.from(tEntry.sessionsByToken.values())
      .map((sess) => {
        const sorted = [...sess.orders].sort(
          (a, b) => new Date(a.created_at) - new Date(b.created_at)
        );
        const firstOrderAt = sorted[0]?.created_at;
        const lastOrderAt = sorted[sorted.length - 1]?.created_at;
        const lastUpdatedAt = sorted.reduce((latest, o) => {
          const t = o.updated_at || o.created_at;
          return !latest || new Date(t) > new Date(latest) ? t : latest;
        }, lastOrderAt);

        const ageMinutes = Math.max(
          0,
          Math.floor((nowMs - new Date(lastUpdatedAt || lastOrderAt).getTime()) / 60000)
        );
        const allDelivered = sorted.every((o) => o.status === 'entregue');
        const activeQueueCount = sorted.filter((o) =>
          ['pendente', 'confirmado', 'em_preparacao', 'pronto'].includes(o.status)
        ).length;
        const isPreviousDay =
          !isSameLocalDay(lastOrderAt) && ageMinutes >= 360; // >6h e de dia anterior
        const isStale = allDelivered && (ageMinutes >= STALE_ACCOUNT_MINUTES || isPreviousDay);

        return {
          ...sess,
          orders: sorted,
          ordersCount: sorted.length,
          activeQueueCount,
          allDelivered,
          firstOrderAt,
          lastOrderAt,
          lastUpdatedAt,
          ageMinutes,
          isPreviousDay,
          isStale,
          isLikelyForgotten: false,
        };
      })
      .sort((a, b) => new Date(a.firstOrderAt) - new Date(b.firstOrderAt));

    // Atribuir rótulo amigável cronológico (Sessão 1, Sessão 2...)
    const newestSession = sessions[sessions.length - 1];
    sessions.forEach((sess, idx) => {
      sess.sessionIndex = idx + 1;
      sess.displayLabel = sess.clienteNome
        ? `${sess.clienteNome} (Sessão ${idx + 1})`
        : `Sessão ${idx + 1}`;

      // Deteta possível conta anterior esquecida: existe uma sessão mais nova na mesma mesa
      // e esta sessão anterior já foi toda entregue (e é anterior ou está parada há >= 25 min)
      if (
        sessions.length > 1 &&
        sess !== newestSession &&
        sess.allDelivered
      ) {
        const gapMin = Math.floor(
          (new Date(newestSession.firstOrderAt) - new Date(sess.lastOrderAt)) / 60000
        );
        if (gapMin >= FORGOTTEN_GAP_MINUTES || sess.isStale) {
          sess.isLikelyForgotten = true;
          forgottenAlerts.push({
            mesaNumero: mesaNum,
            mesaNome: tEntry.mesaNome,
            forgottenSession: sess,
            newestSession,
          });
        }
      }

      if (sess.isStale) {
        staleSessions.push(sess);
      }
    });

    // Total ativo de hoje (exclui contas antigas de dias anteriores para não inflacionar hoje)
    const todayOpenTotal = sessions
      .filter((s) => !s.isPreviousDay)
      .reduce((sum, s) => sum + s.total, 0);
    const openTotal = sessions.reduce((sum, s) => sum + s.total, 0);
    const openOrders = sessions.flatMap((s) => s.orders);

    result.set(mesaNum, {
      mesaNumero: mesaNum,
      mesaNome: tEntry.mesaNome,
      sessions,
      openOrders,
      openOrdersCount: openOrders.length,
      activeQueueCount: sessions.reduce((sum, s) => sum + s.activeQueueCount, 0),
      openTotal,
      todayOpenTotal,
      hasForgottenWarning: sessions.some((s) => s.isLikelyForgotten || s.isStale),
      pendingCalls: pendingCallsByTable.get(mesaNum) || [],
      pendingCall: (pendingCallsByTable.get(mesaNum) || [])[0] || null,
    });
  }

  // Incluir mesas que não têm pedidos abertos mas têm chamado pendente
  for (const [mesaNum, list] of pendingCallsByTable.entries()) {
    if (!result.has(mesaNum)) {
      result.set(mesaNum, {
        mesaNumero: mesaNum,
        mesaNome: list[0]?.mesa_nome || `Mesa ${formatTableNumber(mesaNum)}`,
        sessions: [],
        openOrders: [],
        openOrdersCount: 0,
        activeQueueCount: 0,
        openTotal: 0,
        todayOpenTotal: 0,
        hasForgottenWarning: false,
        pendingCalls: list,
        pendingCall: list[0] || null,
      });
    }
  }

  return {
    byTable: result,
    forgottenAlerts,
    staleSessions,
  };
}

export function formatTableNumber(numero) {
  const num = Number(numero);
  if (Number.isNaN(num)) return String(numero || '');
  return String(num).padStart(2, '0');
}

function isDockerOrLocalHostname(hostname) {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  return /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);
}

export function getDefaultMenuOrigin() {
  const envUrl = import.meta.env.VITE_PUBLIC_MENU_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/$/, '');

  if (typeof window === 'undefined') return '';
  const { protocol, hostname, port, origin } = window.location;
  const detectedLanIp = typeof __LAN_IP__ !== 'undefined' ? __LAN_IP__ : '';

  if (isDockerOrLocalHostname(hostname) && detectedLanIp) {
    return `${protocol}//${detectedLanIp}${port ? `:${port}` : ''}`;
  }

  return origin;
}

export function buildTableMenuUrl(baseOrigin, mesaNumero = null) {
  const cleanOrigin = (baseOrigin || getDefaultMenuOrigin()).replace(/\/$/, '');
  if (!mesaNumero) return cleanOrigin;
  return `${cleanOrigin}/?mesa=${encodeURIComponent(mesaNumero)}`;
}

/**
 * Deteta se o erro veio de ainda não ter sido executado o script `supabase/orders_schema.sql`
 */
export function isMissingOrdersSchemaError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('relation "public.pedidos" does not exist') ||
    msg.includes('relation "public.mesas" does not exist') ||
    msg.includes('relation "public.chamados_mesa" does not exist')
  );
}
