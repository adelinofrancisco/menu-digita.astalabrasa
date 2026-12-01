import { isSupabaseConfigured, menuService, supabase } from './supabaseClient';
import { formatTableNumber } from './orderHelpers';

// --- Chaves de persistência do Modo Demonstração ---
const DEMO_TABLES_KEY = 'astlabrasa_demo_tables_v1';
const DEMO_ORDERS_KEY = 'astlabrasa_demo_orders_v1';
const DEMO_CALLS_KEY = 'astlabrasa_demo_calls_v1';
const DEMO_CHANNEL_NAME = 'astlabrasa_live_sync_v1';

const DEFAULT_DEMO_TABLES = Array.from({ length: 12 }, (_, idx) => {
  const numero = idx + 1;
  return {
    id: numero,
    created_at: new Date().toISOString(),
    numero,
    nome: `Mesa ${formatTableNumber(numero)}`,
    capacidade: numero === 7 || numero === 8 ? 6 : numero >= 11 ? 2 : 4,
    ativa: true,
  };
});

function readDemoStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return JSON.parse(JSON.stringify(fallback));
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : JSON.parse(JSON.stringify(fallback));
  } catch {
    return JSON.parse(JSON.stringify(fallback));
  }
}

function writeDemoStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function broadcastDemoEvent(eventType, payload = {}) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
      ch.postMessage({ type: eventType, payload, ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignorar se o navegador não suportar BroadcastChannel
  }
}

/**
 * Envia um sinal Broadcast leve via Supabase Realtime para garantir atualização instantânea
 * mesmo entre cliente anónimo e admin (sem expor dados privados via RLS).
 */
async function sendSupabasePing(channelName, event, payload = {}) {
  if (!isSupabaseConfigured || !supabase) return;
  const ch = supabase.channel(channelName);
  try {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 1200);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          Promise.resolve(ch.send({ type: 'broadcast', event, payload })).finally(
            resolve
          );
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
  } catch {
    // Falha silenciosa: postgres_changes e polling garantem consistência
  } finally {
    supabase.removeChannel(ch);
  }
}

// ============================================================================
// 1. SERVIÇO DE MESAS
// ============================================================================
export const tablesService = {
  async listTables() {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('mesas')
        .select('*')
        .order('numero', { ascending: true });
      if (error) throw error;
      return data || [];
    }

    return readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES).sort(
      (a, b) => a.numero - b.numero
    );
  },

  async getTableByNumber(numero) {
    const num = Number(numero);
    if (!Number.isInteger(num) || num <= 0) return null;

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('mesas')
        .select('*')
        .eq('numero', num)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    }

    const tables = readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES);
    return tables.find((t) => Number(t.numero) === num) || null;
  },

  async createTable({ numero, nome, capacidade = 4, ativa = true }) {
    const num = Number(numero);
    if (!Number.isInteger(num) || num <= 0) {
      throw new Error('Indique um número de mesa válido (maior que 0).');
    }

    const cleanPayload = {
      numero: num,
      nome: (nome || '').trim() || `Mesa ${formatTableNumber(num)}`,
      capacidade: Math.max(1, Number(capacidade) || 4),
      ativa: ativa !== false,
    };

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('mesas')
        .insert([cleanPayload])
        .select()
        .single();
      if (error) {
        if (error.code === '23505') {
          throw new Error(`Já existe uma mesa com o número ${num}.`);
        }
        throw error;
      }
      return data;
    }

    const tables = readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES);
    if (tables.some((t) => Number(t.numero) === num)) {
      throw new Error(`Já existe uma mesa com o número ${num}.`);
    }
    const nextId = tables.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const created = {
      id: nextId,
      created_at: new Date().toISOString(),
      ...cleanPayload,
    };
    writeDemoStore(DEMO_TABLES_KEY, [...tables, created]);
    return created;
  },

  async createTablesBatch(fromNum, toNum, prefix = 'Mesa', capacidade = 4) {
    const start = Number(fromNum);
    const end = Number(toNum);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
      throw new Error('Indique um intervalo válido (ex.: de 1 até 15).');
    }
    if (end - start > 60) {
      throw new Error('Crie no máximo 60 mesas de cada vez.');
    }

    const existing = await this.listTables();
    const existingNums = new Set(existing.map((t) => Number(t.numero)));
    const cleanPrefix = (prefix || 'Mesa').trim();
    const toCreate = [];

    for (let n = start; n <= end; n += 1) {
      if (!existingNums.has(n)) {
        toCreate.push({
          numero: n,
          nome: `${cleanPrefix} ${formatTableNumber(n)}`,
          capacidade: Math.max(1, Number(capacidade) || 4),
          ativa: true,
        });
      }
    }

    if (toCreate.length === 0) {
      return { createdCount: 0 };
    }

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('mesas').insert(toCreate);
      if (error) throw error;
      return { createdCount: toCreate.length };
    }

    const tables = readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES);
    let nextId = tables.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const added = toCreate.map((item) => ({
      id: nextId++,
      created_at: new Date().toISOString(),
      ...item,
    }));
    writeDemoStore(DEMO_TABLES_KEY, [...tables, ...added]);
    return { createdCount: added.length };
  },

  async updateTable(id, updates) {
    const cleanUpdates = {};
    if (updates.nome !== undefined) cleanUpdates.nome = updates.nome.trim();
    if (updates.capacidade !== undefined) {
      cleanUpdates.capacidade = Math.max(1, Number(updates.capacidade) || 4);
    }
    if (updates.ativa !== undefined) cleanUpdates.ativa = Boolean(updates.ativa);

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('mesas')
        .update(cleanUpdates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }

    const tables = readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES);
    const updated = tables.map((t) => (t.id === id ? { ...t, ...cleanUpdates } : t));
    writeDemoStore(DEMO_TABLES_KEY, updated);
    return updated.find((t) => t.id === id);
  },

  async deleteTable(id) {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('mesas').delete().eq('id', id);
      if (error) throw error;
      return;
    }

    const tables = readDemoStore(DEMO_TABLES_KEY, DEFAULT_DEMO_TABLES).filter(
      (t) => t.id !== id
    );
    writeDemoStore(DEMO_TABLES_KEY, tables);
  },
};

function isMissingRpcFunctionError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

async function fallbackCloseOrdersDirect({
  mesaNumero,
  clientToken = null,
  unservedAction = 'deliver',
}) {
  const num = Number(mesaNumero);
  const nowIso = new Date().toISOString();

  if (unservedAction === 'cancel') {
    let cancelQ = supabase
      .from('pedidos')
      .update({
        status: 'cancelado',
        cancelado_por: 'admin',
        motivo_cancelamento: 'Cancelado no fecho da conta (não servido)',
        conta_fechada: true,
      })
      .eq('mesa_numero', num)
      .eq('conta_fechada', false)
      .in('status', ['pendente', 'confirmado', 'em_preparacao']);
    if (clientToken) cancelQ = cancelQ.eq('client_token', clientToken);
    const { error: cancelErr } = await cancelQ;
    if (cancelErr) throw cancelErr;

    let closeQ = supabase
      .from('pedidos')
      .update({ conta_fechada: true, status: 'entregue' })
      .eq('mesa_numero', num)
      .eq('conta_fechada', false)
      .in('status', ['pronto', 'entregue']);
    if (clientToken) closeQ = closeQ.eq('client_token', clientToken);
    const { error: closeErr } = await closeQ;
    if (closeErr) throw closeErr;
  } else {
    let allQ = supabase
      .from('pedidos')
      .update({ conta_fechada: true, status: 'entregue' })
      .eq('mesa_numero', num)
      .eq('conta_fechada', false)
      .neq('status', 'cancelado');
    if (clientToken) allQ = allQ.eq('client_token', clientToken);
    const { error: allErr } = await allQ;
    if (allErr) throw allErr;
  }

  let callsQ = supabase
    .from('chamados_mesa')
    .update({ status: 'atendido', atendido_em: nowIso })
    .eq('mesa_numero', num)
    .eq('status', 'pendente');
  if (clientToken) callsQ = callsQ.eq('client_token', clientToken);
  const { error: callsErr } = await callsQ;
  if (callsErr) throw callsErr;

  return 1;
}

// ============================================================================
// 2. SERVIÇO DE PEDIDOS
// ============================================================================
export const ordersService = {
  /**
   * Cliente envia um pedido vinculado à mesa (preços calculados no servidor em modo Supabase)
   */
  async createOrder({ mesaNumero, clientToken, itens, clienteNome = '', observacoes = '' }) {
    if (!itens || itens.length === 0) {
      throw new Error('O carrinho está vazio.');
    }

    const rpcItems = itens.map((entry) => ({
      menu_item_id: Number(entry.menu_item_id ?? entry.id),
      quantidade: Number(entry.quantidade),
      observacao: entry.observacao?.trim() || null,
    }));

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('criar_pedido', {
        p_mesa_numero: Number(mesaNumero),
        p_client_token: clientToken,
        p_itens: rpcItems,
        p_cliente_nome: clienteNome?.trim() || null,
        p_observacoes: observacoes?.trim() || null,
      });
      if (error) throw error;
      sendSupabasePing('admin-live-sync', 'order_insert', {
        id: data?.id,
        mesa_numero: Number(mesaNumero),
        mesa_nome: data?.mesa_nome,
        total: data?.total,
      });
      return data;
    }

    // Modo demonstração: valida os preços contra o cardápio local
    const mesa = await tablesService.getTableByNumber(mesaNumero);
    if (!mesa || !mesa.ativa) {
      throw new Error(`Mesa ${mesaNumero} não encontrada ou inativa.`);
    }
    const menuItems = await menuService.listItems({ onlyAvailable: false });
    const menuMap = new Map(menuItems.map((m) => [Number(m.id), m]));

    let total = 0;
    const validatedItems = rpcItems.map((entry) => {
      const found = menuMap.get(entry.menu_item_id);
      if (!found || !found.disponivel) {
        throw new Error(
          `O item "${found?.nome || entry.menu_item_id}" está esgotado ou indisponível.`
        );
      }
      const subtotal = Number((Number(found.preco) * entry.quantidade).toFixed(2));
      total += subtotal;
      return {
        menu_item_id: found.id,
        nome: found.nome,
        preco_unitario: Number(found.preco),
        quantidade: entry.quantidade,
        subtotal,
        observacao: entry.observacao,
      };
    });

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    const nextId = orders.reduce((max, o) => Math.max(max, Number(o.id) || 0), 0) + 1;
    const nowIso = new Date().toISOString();
    const newOrder = {
      id: nextId,
      created_at: nowIso,
      updated_at: nowIso,
      mesa_id: mesa.id,
      mesa_numero: mesa.numero,
      mesa_nome: mesa.nome,
      client_token: clientToken,
      cliente_nome: clienteNome?.trim() || null,
      observacoes: observacoes?.trim() || null,
      status: 'pendente',
      cancelado_por: null,
      motivo_cancelamento: null,
      conta_fechada: false,
      itens: validatedItems,
      total: Number(total.toFixed(2)),
    };

    writeDemoStore(DEMO_ORDERS_KEY, [newOrder, ...orders]);
    broadcastDemoEvent('order_insert', newOrder);
    return newOrder;
  },

  /**
   * Lista os pedidos abertos da sessão atual do cliente na mesa
   */
  async listClientOrders(mesaNumero, clientToken) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('listar_meus_pedidos', {
        p_mesa_numero: Number(mesaNumero),
        p_client_token: clientToken,
      });
      if (error) throw error;
      return data || [];
    }

    const cutoff = Date.now() - 12 * 60 * 60 * 1000;
    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    return orders
      .filter(
        (o) =>
          Number(o.mesa_numero) === Number(mesaNumero) &&
          o.client_token === clientToken &&
          !o.conta_fechada &&
          new Date(o.created_at).getTime() >= cutoff
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  /**
   * Cliente cancela o próprio pedido (apenas se ainda estiver 'pendente')
   */
  async cancelClientOrder(pedidoId, clientToken, motivo = '') {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('cancelar_meu_pedido', {
        p_pedido_id: Number(pedidoId),
        p_client_token: clientToken,
        p_motivo: motivo?.trim() || null,
      });
      if (error) throw error;
      sendSupabasePing('admin-live-sync', 'order_update', {
        id: data?.id,
        mesa_numero: data?.mesa_numero,
        mesa_nome: data?.mesa_nome,
        status: 'cancelado',
        cancelado_por: 'cliente',
      });
      return data;
    }

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    const target = orders.find(
      (o) => Number(o.id) === Number(pedidoId) && o.client_token === clientToken
    );
    if (!target) throw new Error('Pedido não encontrado.');
    if (target.status !== 'pendente') {
      throw new Error(
        'Este pedido já foi confirmado pela cozinha e não pode mais ser cancelado automaticamente. Por favor, chame um empregado.'
      );
    }

    const updatedOrder = {
      ...target,
      status: 'cancelado',
      cancelado_por: 'cliente',
      motivo_cancelamento: motivo?.trim() || 'Cancelado pelo cliente',
      updated_at: new Date().toISOString(),
    };
    const nextOrders = orders.map((o) => (o.id === target.id ? updatedOrder : o));
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);
    broadcastDemoEvent('order_update', updatedOrder);
    return updatedOrder;
  },

  /**
   * Admin lista todos os pedidos recentes
   */
  async listAdminOrders({ limit = 150 } = {}) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data || [];
    }

    return readDemoStore(DEMO_ORDERS_KEY, [])
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit);
  },

  /**
   * Admin atualiza o estado de um pedido (Confirmar, Em Preparação, Pronto, Entregue, Cancelar)
   */
  async updateOrderStatus(pedidoId, nextStatus, { motivoCancelamento = '', mesaNumero } = {}) {
    const updates = { status: nextStatus };
    if (nextStatus === 'cancelado') {
      updates.cancelado_por = 'admin';
      updates.motivo_cancelamento =
        motivoCancelamento?.trim() || 'Cancelado pela gerência';
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('pedidos')
        .update(updates)
        .eq('id', pedidoId)
        .select()
        .single();
      if (error) throw error;

      const targetMesa = mesaNumero ?? data?.mesa_numero;
      if (targetMesa) {
        sendSupabasePing(`mesa-live-${targetMesa}`, 'order_updated', {
          id: data?.id,
          status: nextStatus,
        });
      }
      return data;
    }

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    let updatedOrder = null;
    const nextOrders = orders.map((o) => {
      if (Number(o.id) !== Number(pedidoId)) return o;
      updatedOrder = { ...o, ...updates, updated_at: new Date().toISOString() };
      return updatedOrder;
    });
    if (!updatedOrder) throw new Error('Pedido não encontrado.');
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);
    broadcastDemoEvent('order_update', updatedOrder);
    return updatedOrder;
  },

  /**
   * Admin fecha a conta de uma mesa inteira
   * unservedAction: 'deliver' (consolida todos como entregues) | 'cancel' (cancela os não entregues)
   */
  async closeTableBill(mesaNumero, { unservedAction = 'deliver' } = {}) {
    const num = Number(mesaNumero);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('fechar_conta_mesa', {
        p_mesa_numero: num,
        p_unserved_action: unservedAction,
      });
      if (error) {
        if (isMissingRpcFunctionError(error)) {
          await fallbackCloseOrdersDirect({
            mesaNumero: num,
            clientToken: null,
            unservedAction,
          });
        } else {
          throw error;
        }
      }
      sendSupabasePing(`mesa-live-${num}`, 'bill_closed', { mesa_numero: num });
      return data ?? 1;
    }

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    let closedCount = 0;
    const nextOrders = orders.map((o) => {
      if (Number(o.mesa_numero) === num && !o.conta_fechada && o.status !== 'cancelado') {
        closedCount += 1;
        if (
          unservedAction === 'cancel' &&
          ['pendente', 'confirmado', 'em_preparacao'].includes(o.status)
        ) {
          return {
            ...o,
            status: 'cancelado',
            cancelado_por: 'admin',
            motivo_cancelamento: 'Cancelado no fecho da conta (não servido)',
            conta_fechada: true,
            updated_at: new Date().toISOString(),
          };
        }
        return {
          ...o,
          conta_fechada: true,
          status: 'entregue',
          updated_at: new Date().toISOString(),
        };
      }
      return o;
    });
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    const nextCalls = calls.map((c) =>
      Number(c.mesa_numero) === num && c.status === 'pendente'
        ? { ...c, status: 'atendido', atendido_em: new Date().toISOString() }
        : c
    );
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);

    broadcastDemoEvent('bill_closed', { mesa_numero: num });
    return closedCount;
  },

  /**
   * Admin fecha apenas a conta de uma sessão/cliente específico dentro da mesa
   */
  async closeTableSession(mesaNumero, clientToken, { unservedAction = 'deliver' } = {}) {
    const num = Number(mesaNumero);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('fechar_sessao_mesa', {
        p_mesa_numero: num,
        p_client_token: clientToken,
        p_unserved_action: unservedAction,
      });
      if (error) {
        if (isMissingRpcFunctionError(error)) {
          await fallbackCloseOrdersDirect({
            mesaNumero: num,
            clientToken,
            unservedAction,
          });
        } else {
          throw error;
        }
      }
      sendSupabasePing(`mesa-live-${num}`, 'bill_closed', {
        mesa_numero: num,
        client_token: clientToken,
      });
      return data ?? 1;
    }

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    let closedCount = 0;
    const nextOrders = orders.map((o) => {
      if (
        Number(o.mesa_numero) === num &&
        o.client_token === clientToken &&
        !o.conta_fechada &&
        o.status !== 'cancelado'
      ) {
        closedCount += 1;
        if (
          unservedAction === 'cancel' &&
          ['pendente', 'confirmado', 'em_preparacao'].includes(o.status)
        ) {
          return {
            ...o,
            status: 'cancelado',
            cancelado_por: 'admin',
            motivo_cancelamento: 'Cancelado no fecho da conta (não servido)',
            conta_fechada: true,
            updated_at: new Date().toISOString(),
          };
        }
        return {
          ...o,
          conta_fechada: true,
          status: 'entregue',
          updated_at: new Date().toISOString(),
        };
      }
      return o;
    });
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    const nextCalls = calls.map((c) =>
      Number(c.mesa_numero) === num &&
      c.client_token === clientToken &&
      c.status === 'pendente'
        ? { ...c, status: 'atendido', atendido_em: new Date().toISOString() }
        : c
    );
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);

    broadcastDemoEvent('bill_closed', {
      mesa_numero: num,
      client_token: clientToken,
    });
    return closedCount;
  },

  /**
   * Admin liquida a conta de forma TOTAL ou PARCIAL com decisão individual por pedido:
   * - payOrderIds: marcados como pagos/fechados (e entregues)
   * - cancelOrderIds: apenas pedidos ainda não entregues são cancelados (pedidos já entregues NUNCA são cancelados)
   * - keepOpenCount: se > 0, mantém a sessão do cliente viva para acompanhar os restantes pedidos
   */
  async settleBillSelection({
    mesaNumero,
    clientToken = null,
    payOrderIds = [],
    cancelOrderIds = [],
    keepOpenCount = 0,
  }) {
    const num = Number(mesaNumero);
    const payIds = payOrderIds.map(Number).filter(Boolean);
    const cancelIds = cancelOrderIds.map(Number).filter(Boolean);
    const isFullClose = keepOpenCount === 0;
    const nowIso = new Date().toISOString();

    if (payIds.length === 0 && cancelIds.length === 0) {
      throw new Error('Selecione pelo menos um pedido para pagar ou cancelar.');
    }

    if (isSupabaseConfigured && supabase) {
      if (payIds.length > 0) {
        const { error: payErr } = await supabase
          .from('pedidos')
          .update({ conta_fechada: true, status: 'entregue' })
          .in('id', payIds)
          .neq('status', 'cancelado');
        if (payErr) throw payErr;
      }

      if (cancelIds.length > 0) {
        // Proteção dupla: nunca permite cancelar pedidos que já foram entregues
        const { error: cancelErr } = await supabase
          .from('pedidos')
          .update({
            status: 'cancelado',
            cancelado_por: 'admin',
            motivo_cancelamento: 'Cancelado no fecho da conta (não servido)',
            conta_fechada: true,
          })
          .in('id', cancelIds)
          .in('status', ['pendente', 'confirmado', 'em_preparacao']);
        if (cancelErr) throw cancelErr;
      }

      // Marca o pedido de conta como atendido (se for fecho total, encerra todos os chamados pendentes)
      let callsQ = supabase
        .from('chamados_mesa')
        .update({ status: 'atendido', atendido_em: nowIso })
        .eq('mesa_numero', num)
        .eq('status', 'pendente');
      if (clientToken) callsQ = callsQ.eq('client_token', clientToken);
      if (!isFullClose) callsQ = callsQ.eq('tipo', 'conta');
      const { error: callsErr } = await callsQ;
      if (callsErr) throw callsErr;

      // Notifica o cliente: se fecho total, renova sessão; se parcial, apenas atualiza os pedidos restantes
      if (isFullClose) {
        sendSupabasePing(`mesa-live-${num}`, 'bill_closed', {
          mesa_numero: num,
          ...(clientToken ? { client_token: clientToken } : {}),
        });
      } else {
        sendSupabasePing(`mesa-live-${num}`, 'order_updated', {
          mesa_numero: num,
          partial_payment: true,
          ...(clientToken ? { client_token: clientToken } : {}),
        });
      }

      return { paidCount: payIds.length, canceledCount: cancelIds.length, isFullClose };
    }

    // Modo demonstração
    const paySet = new Set(payIds);
    const cancelSet = new Set(cancelIds);
    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    const nextOrders = orders.map((o) => {
      const idNum = Number(o.id);
      if (paySet.has(idNum) && o.status !== 'cancelado') {
        return {
          ...o,
          conta_fechada: true,
          status: 'entregue',
          updated_at: nowIso,
        };
      }
      if (
        cancelSet.has(idNum) &&
        ['pendente', 'confirmado', 'em_preparacao'].includes(o.status)
      ) {
        return {
          ...o,
          status: 'cancelado',
          cancelado_por: 'admin',
          motivo_cancelamento: 'Cancelado no fecho da conta (não servido)',
          conta_fechada: true,
          updated_at: nowIso,
        };
      }
      return o;
    });
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    const nextCalls = calls.map((c) => {
      const matchesMesa = Number(c.mesa_numero) === num;
      const matchesToken = !clientToken || c.client_token === clientToken;
      const matchesType = isFullClose || c.tipo === 'conta';
      if (matchesMesa && matchesToken && matchesType && c.status === 'pendente') {
        return { ...c, status: 'atendido', atendido_em: nowIso };
      }
      return c;
    });
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);

    if (isFullClose) {
      broadcastDemoEvent('bill_closed', {
        mesa_numero: num,
        ...(clientToken ? { client_token: clientToken } : {}),
      });
    } else {
      broadcastDemoEvent('order_update', {
        mesa_numero: num,
        partial_payment: true,
        ...(clientToken ? { client_token: clientToken } : {}),
      });
    }

    return { paidCount: payIds.length, canceledCount: cancelIds.length, isFullClose };
  },

  /**
   * Admin marca um único pedido como pago/fechado (e entregue se estava em preparo/pronto)
   */
  async markOrderPaid(pedidoId, mesaNumero) {
    if (isSupabaseConfigured && supabase) {
      let orderResult = null;
      const { data, error } = await supabase.rpc('marcar_pedido_pago', {
        p_pedido_id: Number(pedidoId),
      });
      if (error) {
        if (isMissingRpcFunctionError(error)) {
          const { data: updated, error: updErr } = await supabase
            .from('pedidos')
            .update({ conta_fechada: true, status: 'entregue' })
            .eq('id', Number(pedidoId))
            .neq('status', 'cancelado')
            .select()
            .single();
          if (updErr) throw updErr;
          orderResult = updated;
        } else {
          throw error;
        }
      } else {
        orderResult = data;
      }

      const targetMesa = mesaNumero ?? orderResult?.mesa_numero;
      if (targetMesa) {
        sendSupabasePing(`mesa-live-${targetMesa}`, 'order_updated', {
          id: orderResult?.id,
          status: orderResult?.status,
          conta_fechada: true,
        });
      }
      return orderResult;
    }

    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    let updatedOrder = null;
    const nextOrders = orders.map((o) => {
      if (Number(o.id) !== Number(pedidoId) || o.status === 'cancelado') return o;
      updatedOrder = {
        ...o,
        conta_fechada: true,
        status: 'entregue',
        updated_at: new Date().toISOString(),
      };
      return updatedOrder;
    });
    if (!updatedOrder) throw new Error('Pedido não encontrado.');
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);
    broadcastDemoEvent('order_update', updatedOrder);
    return updatedOrder;
  },

  /**
   * Admin arquiva todas as contas antigas esquecidas (sessões entregues há >= hours)
   */
  async closeStaleAccounts(hours = 2) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('fechar_contas_antigas', {
        p_horas: hours,
      });
      if (!error) return data;
      if (!isMissingRpcFunctionError(error)) throw error;

      // Fallback direto via API autenticada se a função RPC ainda não estiver no cache
      const cutoffIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
      const { data: openOrders, error: listErr } = await supabase
        .from('pedidos')
        .select('id, mesa_numero, client_token, status, updated_at, created_at')
        .eq('conta_fechada', false)
        .neq('status', 'cancelado');
      if (listErr) throw listErr;

      const bySession = new Map();
      (openOrders || []).forEach((o) => {
        const k = `${o.mesa_numero}::${o.client_token}`;
        if (!bySession.has(k)) bySession.set(k, []);
        bySession.get(k).push(o);
      });

      const idsToClose = [];
      for (const list of bySession.values()) {
        const allDelivered = list.every((o) => o.status === 'entregue');
        const latestIso = list.reduce((max, o) => {
          const ts = o.updated_at || o.created_at;
          return !max || ts > max ? ts : max;
        }, '');
        if (allDelivered && latestIso && latestIso < cutoffIso) {
          list.forEach((o) => idsToClose.push(o.id));
        }
      }

      if (idsToClose.length > 0) {
        const { error: updErr } = await supabase
          .from('pedidos')
          .update({ conta_fechada: true })
          .in('id', idsToClose);
        if (updErr) throw updErr;
      }

      await supabase
        .from('chamados_mesa')
        .update({ status: 'atendido', atendido_em: new Date().toISOString() })
        .eq('status', 'pendente')
        .lt('created_at', cutoffIso);

      return idsToClose.length;
    }

    const cutoff = Date.now() - hours * 60 * 60 * 1000;
    const orders = readDemoStore(DEMO_ORDERS_KEY, []);
    const grouped = new Map();
    orders.forEach((o) => {
      if (o.conta_fechada || o.status === 'cancelado') return;
      const key = `${o.mesa_numero}::${o.client_token}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(o);
    });

    const staleKeys = new Set();
    for (const [key, list] of grouped.entries()) {
      const allDelivered = list.every((o) => o.status === 'entregue');
      const latestMs = Math.max(
        ...list.map((o) => new Date(o.updated_at || o.created_at).getTime())
      );
      if (allDelivered && latestMs < cutoff) {
        staleKeys.add(key);
      }
    }

    let closedCount = 0;
    const nextOrders = orders.map((o) => {
      const key = `${o.mesa_numero}::${o.client_token}`;
      if (!o.conta_fechada && staleKeys.has(key)) {
        closedCount += 1;
        return { ...o, conta_fechada: true };
      }
      return o;
    });
    writeDemoStore(DEMO_ORDERS_KEY, nextOrders);

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    const nextCalls = calls.map((c) =>
      c.status === 'pendente' && new Date(c.created_at).getTime() < cutoff
        ? { ...c, status: 'atendido', atendido_em: new Date().toISOString() }
        : c
    );
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);

    return closedCount;
  },

  /**
   * Subscrição em tempo real para o Painel Administrativo
   */
  subscribeAdminLive({ onOrderInsert, onOrderUpdate, onCallInsert, onCallUpdate, onSync }) {
    const seenOrderInserts = new Set();
    const seenCallInserts = new Set();
    const recentOrderUpdates = new Map();
    const recentCallUpdates = new Map();

    const triggerOrderInsert = (order) => {
      if (order?.id && seenOrderInserts.has(order.id)) {
        onSync?.();
        return;
      }
      if (order?.id) seenOrderInserts.add(order.id);
      onOrderInsert?.(order);
    };

    const triggerOrderUpdate = (order) => {
      if (order?.id) {
        const key = `${order.id}:${order.status || ''}`;
        const prevTs = recentOrderUpdates.get(key) || 0;
        if (Date.now() - prevTs < 3500) {
          return;
        }
        recentOrderUpdates.set(key, Date.now());
      }
      onOrderUpdate?.(order);
    };

    const triggerCallInsert = (call) => {
      if (call?.id && seenCallInserts.has(call.id)) {
        onSync?.();
        return;
      }
      if (call?.id) seenCallInserts.add(call.id);
      onCallInsert?.(call);
    };

    const triggerCallUpdate = (call) => {
      if (call?.id) {
        const key = `${call.id}:${call.status || ''}`;
        const prevTs = recentCallUpdates.get(key) || 0;
        if (Date.now() - prevTs < 3500) {
          return;
        }
        recentCallUpdates.set(key, Date.now());
      }
      onCallUpdate?.(call);
    };

    if (isSupabaseConfigured && supabase) {
      const dbChannel = supabase
        .channel('admin-orders-db')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'pedidos' },
          (payload) => triggerOrderInsert(payload.new)
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'pedidos' },
          (payload) => triggerOrderUpdate(payload.new)
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'chamados_mesa' },
          (payload) => triggerCallInsert(payload.new)
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'chamados_mesa' },
          (payload) => triggerCallUpdate(payload.new)
        )
        .subscribe();

      const pingChannel = supabase
        .channel('admin-live-sync')
        .on('broadcast', { event: 'order_insert' }, ({ payload }) =>
          triggerOrderInsert(payload)
        )
        .on('broadcast', { event: 'order_update' }, ({ payload }) =>
          triggerOrderUpdate(payload)
        )
        .on('broadcast', { event: 'call_insert' }, ({ payload }) =>
          triggerCallInsert(payload)
        )
        .on('broadcast', { event: 'call_update' }, ({ payload }) =>
          triggerCallUpdate(payload)
        )
        .subscribe();

      return () => {
        supabase.removeChannel(dbChannel);
        supabase.removeChannel(pingChannel);
      };
    }

    // Modo demonstração: sincronização instantânea entre separadores do navegador
    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(DEMO_CHANNEL_NAME);
      bc.onmessage = (event) => {
        const { type, payload } = event.data || {};
        if (type === 'order_insert') triggerOrderInsert(payload);
        else if (type === 'order_update' || type === 'bill_closed') triggerOrderUpdate(payload);
        else if (type === 'call_insert') triggerCallInsert(payload);
        else if (type === 'call_update') triggerCallUpdate(payload);
      };
    }

    const handleStorage = (e) => {
      if (e.key === DEMO_ORDERS_KEY || e.key === DEMO_CALLS_KEY) {
        onSync?.();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorage);
    };
  },

  /**
   * Subscrição em tempo real para o Cliente numa Mesa específica
   */
  subscribeTableLive(mesaNumero, onUpdate) {
    const num = Number(mesaNumero);
    if (!num) return () => {};

    if (isSupabaseConfigured && supabase) {
      const ch = supabase
        .channel(`mesa-live-${num}`)
        .on('broadcast', { event: 'order_updated' }, ({ payload }) =>
          onUpdate?.('order_updated', payload)
        )
        .on('broadcast', { event: 'call_updated' }, ({ payload }) =>
          onUpdate?.('call_updated', payload)
        )
        .on('broadcast', { event: 'bill_closed' }, ({ payload }) =>
          onUpdate?.('bill_closed', payload)
        )
        .subscribe();

      return () => {
        supabase.removeChannel(ch);
      };
    }

    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(DEMO_CHANNEL_NAME);
      bc.onmessage = (event) => {
        const { type, payload } = event.data || {};
        if (!payload?.mesa_numero || Number(payload.mesa_numero) === num) {
          onUpdate?.(type, payload);
        }
      };
    }

    const handleStorage = (e) => {
      if (e.key === DEMO_ORDERS_KEY || e.key === DEMO_CALLS_KEY) {
        onUpdate?.('storage_sync', {});
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorage);
    };
  },
};

// ============================================================================
// 3. SERVIÇO DE CHAMADOS DE MESA (EMPREGADO / PEDIR A CONTA)
// ============================================================================
export const callsService = {
  async createCall({ mesaNumero, clientToken, tipo, observacao = '' }) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('criar_chamado_mesa', {
        p_mesa_numero: Number(mesaNumero),
        p_client_token: clientToken,
        p_tipo: tipo,
        p_observacao: observacao?.trim() || null,
      });
      if (error) throw error;
      sendSupabasePing('admin-live-sync', 'call_insert', {
        id: data?.id,
        mesa_numero: Number(mesaNumero),
        mesa_nome: data?.mesa_nome,
        tipo,
      });
      return data;
    }

    const mesa = await tablesService.getTableByNumber(mesaNumero);
    if (!mesa || !mesa.ativa) {
      throw new Error(`Mesa ${mesaNumero} não encontrada ou inativa.`);
    }

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    const existing = calls.find(
      (c) =>
        Number(c.mesa_numero) === Number(mesaNumero) &&
        c.client_token === clientToken &&
        c.tipo === tipo &&
        c.status === 'pendente'
    );
    if (existing) {
      if (observacao?.trim()) {
        existing.observacao = observacao.trim();
        writeDemoStore(DEMO_CALLS_KEY, calls);
      }
      return existing;
    }

    const nextId = calls.reduce((max, c) => Math.max(max, Number(c.id) || 0), 0) + 1;
    const newCall = {
      id: nextId,
      created_at: new Date().toISOString(),
      mesa_id: mesa.id,
      mesa_numero: mesa.numero,
      mesa_nome: mesa.nome,
      client_token: clientToken,
      tipo,
      observacao: observacao?.trim() || null,
      status: 'pendente',
      atendido_em: null,
    };
    writeDemoStore(DEMO_CALLS_KEY, [newCall, ...calls]);
    broadcastDemoEvent('call_insert', newCall);
    return newCall;
  },

  async listClientCalls(mesaNumero, clientToken) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('listar_meus_chamados', {
        p_mesa_numero: Number(mesaNumero),
        p_client_token: clientToken,
      });
      if (error) throw error;
      return data || [];
    }

    const cutoff = Date.now() - 12 * 60 * 60 * 1000;
    return readDemoStore(DEMO_CALLS_KEY, [])
      .filter(
        (c) =>
          Number(c.mesa_numero) === Number(mesaNumero) &&
          c.client_token === clientToken &&
          new Date(c.created_at).getTime() >= cutoff
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async cancelClientCall(chamadoId, clientToken) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('cancelar_meu_chamado', {
        p_chamado_id: Number(chamadoId),
        p_client_token: clientToken,
      });
      if (error) throw error;
      sendSupabasePing('admin-live-sync', 'call_update', {
        id: data?.id,
        status: 'cancelado',
      });
      return data;
    }

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    let updated = null;
    const nextCalls = calls.map((c) => {
      if (
        Number(c.id) === Number(chamadoId) &&
        c.client_token === clientToken &&
        c.status === 'pendente'
      ) {
        updated = { ...c, status: 'cancelado' };
        return updated;
      }
      return c;
    });
    if (!updated) throw new Error('Chamado já atendido ou não encontrado.');
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);
    broadcastDemoEvent('call_update', updated);
    return updated;
  },

  async listAdminCalls({ onlyPending = false } = {}) {
    if (isSupabaseConfigured && supabase) {
      let query = supabase
        .from('chamados_mesa')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(60);

      if (onlyPending) {
        query = query.eq('status', 'pendente');
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    }

    const calls = readDemoStore(DEMO_CALLS_KEY, []).sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
    return onlyPending ? calls.filter((c) => c.status === 'pendente') : calls.slice(0, 60);
  },

  async markCallAttended(chamadoId, mesaNumero) {
    const nowIso = new Date().toISOString();
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('chamados_mesa')
        .update({ status: 'atendido', atendido_em: nowIso })
        .eq('id', chamadoId)
        .select()
        .single();
      if (error) throw error;
      const targetMesa = mesaNumero ?? data?.mesa_numero;
      if (targetMesa) {
        sendSupabasePing(`mesa-live-${targetMesa}`, 'call_updated', {
          id: data?.id,
          status: 'atendido',
        });
      }
      return data;
    }

    const calls = readDemoStore(DEMO_CALLS_KEY, []);
    let updated = null;
    const nextCalls = calls.map((c) => {
      if (Number(c.id) !== Number(chamadoId)) return c;
      updated = { ...c, status: 'atendido', atendido_em: nowIso };
      return updated;
    });
    writeDemoStore(DEMO_CALLS_KEY, nextCalls);
    if (updated) broadcastDemoEvent('call_update', updated);
    return updated;
  },
};
