import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Receipt,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import PratoDoDiaCard from '../components/PratoDoDiaCard';
import MenuItemCard from '../components/MenuItemCard';
import GreenLeaf from '../components/GreenLeaf';
import TableCartModal from '../components/TableCartModal';
import TableOrdersModal from '../components/TableOrdersModal';
import TableCallModal from '../components/TableCallModal';
import { isSupabaseConfigured, menuService } from '../lib/supabaseClient';
import { callsService, ordersService, tablesService } from '../lib/ordersService';
import {
  getOrCreateClientToken,
  isMissingOrdersSchemaError,
  ORDER_STATUS_META,
  resetClientToken,
} from '../lib/orderHelpers';
import { playClientUpdateSound, unlockAudio } from '../lib/soundAlert';
import { formatKwanza, MENU_CATEGORIES, RESTAURANT_INFO } from '../lib/formatters';

const DIAS_DA_SEMANA = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

const CUSTOMER_NAME_KEY = 'astlabrasa_customer_name_v1';

function readStoredCart(mesaNumero) {
  if (!mesaNumero) return [];
  try {
    const raw = localStorage.getItem(`astlabrasa_cart_mesa_${mesaNumero}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function PublicMenu() {
  const { mesaNumero: mesaParam } = useParams();
  const [searchParams] = useSearchParams();
  const rawMesa = mesaParam || searchParams.get('mesa');
  const parsedMesaNumber = useMemo(() => {
    if (!rawMesa) return null;
    const n = Number(rawMesa);
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [rawMesa]);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [searchTerm, setSearchTerm] = useState('');

  // Estado da mesa (quando acedido via QR Code da mesa)
  const [activeTable, setActiveTable] = useState(null);
  const [tableStatus, setTableStatus] = useState('none'); // none | loading | active | inactive | not_found | schema_missing
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState(() => {
    try {
      return localStorage.getItem(CUSTOMER_NAME_KEY) || '';
    } catch {
      return '';
    }
  });

  const [clientOrders, setClientOrders] = useState([]);
  const [clientCalls, setClientCalls] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callModalType, setCallModalType] = useState('garcom');
  const [toast, setToast] = useState(null);

  const prevStatusMapRef = useRef(new Map());
  const prevCallStatusMapRef = useRef(new Map());
  const toastTimerRef = useRef(null);

  const [clientToken, setClientToken] = useState(() =>
    parsedMesaNumber ? getOrCreateClientToken(parsedMesaNumber) : null
  );

  useEffect(() => {
    setClientToken(
      parsedMesaNumber ? getOrCreateClientToken(parsedMesaNumber) : null
    );
  }, [parsedMesaNumber]);

  const canOrder = tableStatus === 'active' && Boolean(activeTable);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      message,
      type = 'success',
      { subtitle = '', actionLabel = '', openOrders = false, duration = 4200 } = {}
    ) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ message, type, subtitle, actionLabel, openOrders });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, duration);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const diaDaSemanaAtual = useMemo(() => {
    const hoje = new Date().getDay();
    return DIAS_DA_SEMANA[hoje] || 'hoje';
  }, []);

  // Carregar cardápio público
  const loadMenu = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await menuService.listItems({ onlyAvailable: true });
      setItems(data);
    } catch (err) {
      setError(
        err?.message || 'Não foi possível carregar o menu neste momento.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  // Reconcilia o carrinho guardado com o cardápio atual (atualiza preços e remove esgotados)
  useEffect(() => {
    if (loading || !canOrder || items.length === 0) return;

    const liveMap = new Map(items.map((item) => [Number(item.id), item]));
    let removedNames = [];

    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = [];

      for (const entry of prev) {
        const live = liveMap.get(Number(entry.id));
        if (!live || !live.disponivel || Number(live.preco) <= 0) {
          removedNames.push(entry.nome);
          changed = true;
          continue;
        }
        const livePrice = Number(live.preco);
        if (
          entry.preco !== livePrice ||
          entry.nome !== live.nome ||
          entry.imagem_url !== (live.imagem_url || null)
        ) {
          changed = true;
          next.push({
            ...entry,
            nome: live.nome,
            preco: livePrice,
            imagem_url: live.imagem_url || null,
          });
        } else {
          next.push(entry);
        }
      }

      return changed ? next : prev;
    });

    if (removedNames.length > 0) {
      showToast(
        `Removido do carrinho (esgotado): ${removedNames.join(', ')}`,
        'error',
        { duration: 6000 }
      );
    }
  }, [items, loading, canOrder, showToast]);

  // Carregar pedidos e chamados da sessão do cliente na mesa
  const refreshClientActivity = useCallback(
    async ({ notifyChanges = false } = {}) => {
      if (!parsedMesaNumber || !clientToken) return;
      try {
        setOrdersLoading(true);
        const [ordersData, callsData] = await Promise.all([
          ordersService.listClientOrders(parsedMesaNumber, clientToken),
          callsService.listClientCalls(parsedMesaNumber, clientToken),
        ]);

        if (notifyChanges && prevStatusMapRef.current.size > 0) {
          for (const ord of ordersData) {
            const prevStatus = prevStatusMapRef.current.get(ord.id);
            if (prevStatus && prevStatus !== ord.status) {
              const meta = ORDER_STATUS_META[ord.status];
              playClientUpdateSound();
              showToast(
                `Pedido #${ord.id}: ${meta?.label || ord.status}`,
                ord.status === 'cancelado' ? 'error' : 'success',
                {
                  subtitle:
                    meta?.description ||
                    'Toque aqui para acompanhar o progresso do seu pedido',
                  actionLabel: 'Ver progresso',
                  openOrders: true,
                  duration: 7500,
                }
              );
            }
          }
        }

        if (notifyChanges && prevCallStatusMapRef.current.size > 0) {
          for (const call of callsData) {
            const prevCallStatus = prevCallStatusMapRef.current.get(call.id);
            if (prevCallStatus === 'pendente' && call.status === 'atendido') {
              playClientUpdateSound();
              showToast(
                call.tipo === 'conta'
                  ? 'Pedido de conta atendido!'
                  : 'Empregado a caminho da sua mesa!',
                'success',
                {
                  subtitle: 'A nossa equipa já recebeu o seu chamado.',
                  actionLabel: 'Ver mesa',
                  openOrders: true,
                  duration: 6500,
                }
              );
            }
          }
        }

        const nextMap = new Map();
        ordersData.forEach((o) => nextMap.set(o.id, o.status));
        prevStatusMapRef.current = nextMap;

        const nextCallMap = new Map();
        callsData.forEach((c) => nextCallMap.set(c.id, c.status));
        prevCallStatusMapRef.current = nextCallMap;

        setClientOrders(ordersData);
        setClientCalls(callsData);
      } catch {
        // Silencioso em refreshes em background
      } finally {
        setOrdersLoading(false);
      }
    },
    [parsedMesaNumber, clientToken, showToast]
  );

  // Validar mesa do QR Code + carregar carrinho guardado
  useEffect(() => {
    let mounted = true;
    prevStatusMapRef.current = new Map();
    prevCallStatusMapRef.current = new Map();

    if (!rawMesa) {
      setActiveTable(null);
      setTableStatus('none');
      setCart([]);
      setClientOrders([]);
      setClientCalls([]);
      return;
    }

    if (!parsedMesaNumber) {
      setActiveTable(null);
      setTableStatus('not_found');
      return;
    }

    setCart(readStoredCart(parsedMesaNumber));

    async function loadTable() {
      try {
        setTableStatus('loading');
        const mesa = await tablesService.getTableByNumber(parsedMesaNumber);
        if (!mounted) return;
        if (!mesa) {
          setActiveTable(null);
          setTableStatus('not_found');
          return;
        }
        setActiveTable(mesa);
        if (!mesa.ativa) {
          setTableStatus('inactive');
          return;
        }
        setTableStatus('active');
        refreshClientActivity({ notifyChanges: false });
      } catch (err) {
        if (!mounted) return;
        setActiveTable(null);
        if (isMissingOrdersSchemaError(err)) {
          setTableStatus('schema_missing');
        } else {
          setTableStatus('not_found');
        }
      }
    }

    loadTable();
    return () => {
      mounted = false;
    };
  }, [rawMesa, parsedMesaNumber, refreshClientActivity]);

  // Subscrição em tempo real para atualizações da cozinha/gerência nesta mesa
  useEffect(() => {
    if (!canOrder || !parsedMesaNumber) return;

    const unsubscribe = ordersService.subscribeTableLive(
      parsedMesaNumber,
      (eventType, payload) => {
        if (eventType === 'bill_closed') {
          const closedToken = payload?.client_token;
          // Só encerra/renova a sessão deste telemóvel se a conta fechada for a dele (ou a mesa inteira)
          if (!closedToken || closedToken === clientToken) {
            showToast(
              'A sua conta foi fechada. Obrigado pela visita!',
              'success',
              { duration: 6000 }
            );
            prevStatusMapRef.current = new Map();
            prevCallStatusMapRef.current = new Map();
            setClientOrders([]);
            setClientCalls([]);
            setClientToken(resetClientToken(parsedMesaNumber));
          }
          return;
        }
        if (
          eventType === 'order_updated' &&
          payload?.partial_payment &&
          (!payload?.client_token || payload.client_token === clientToken)
        ) {
          showToast(
            'Pagamento parcial confirmado!',
            'success',
            {
              subtitle: 'Os restantes pedidos continuam em acompanhamento.',
              actionLabel: 'Ver pedidos',
              openOrders: true,
              duration: 6500,
            }
          );
        }
        refreshClientActivity({ notifyChanges: true });
      }
    );

    // Fallback leve a cada 12s + sincronização imediata ao regressar ao separador ou recuperar rede
    const pollId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshClientActivity({ notifyChanges: true });
      }
    }, 12000);

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        refreshClientActivity({ notifyChanges: true });
      }
    };
    const handleOnline = () => {
      refreshClientActivity({ notifyChanges: true });
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);

    return () => {
      unsubscribe();
      clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
    };
  }, [canOrder, parsedMesaNumber, clientToken, refreshClientActivity, showToast]);

  // Persistir carrinho por mesa
  useEffect(() => {
    if (!parsedMesaNumber || !canOrder) return;
    try {
      localStorage.setItem(
        `astlabrasa_cart_mesa_${parsedMesaNumber}`,
        JSON.stringify(cart)
      );
    } catch {
      // Ignorar erro de quota
    }
  }, [cart, parsedMesaNumber, canOrder]);

  const handleCustomerNameChange = (value) => {
    setCustomerName(value);
    try {
      localStorage.setItem(CUSTOMER_NAME_KEY, value);
    } catch {
      // Ignorar
    }
  };

  // Ações do carrinho
  const cartQtyMap = useMemo(() => {
    const map = new Map();
    cart.forEach((item) => map.set(item.id, item.quantidade));
    return map;
  }, [cart]);

  const cartSummary = useMemo(() => {
    const count = cart.reduce((sum, item) => sum + item.quantidade, 0);
    const total = cart.reduce(
      (sum, item) => sum + Number(item.preco) * item.quantidade,
      0
    );
    return { count, total };
  }, [cart]);

  const activeOrders = useMemo(
    () =>
      clientOrders.filter(
        (o) => !['entregue', 'cancelado'].includes(o.status)
      ),
    [clientOrders]
  );

  const activeOrdersCount = activeOrders.length;
  const latestActiveOrder = activeOrders[0] || null;
  const hasFloatingBottomBar =
    canOrder && (cartSummary.count > 0 || (Boolean(latestActiveOrder) && !ordersModalOpen));

  const openOrdersTracker = useCallback(() => {
    unlockAudio();
    dismissToast();
    refreshClientActivity({ notifyChanges: false });
    setOrdersModalOpen(true);
  }, [dismissToast, refreshClientActivity]);

  const runningTableTotal = useMemo(
    () =>
      clientOrders
        .filter((o) => o.status !== 'cancelado')
        .reduce((sum, o) => sum + Number(o.total || 0), 0),
    [clientOrders]
  );

  const hasPendingCall = useMemo(
    () => clientCalls.some((c) => c.status === 'pendente'),
    [clientCalls]
  );

  const handleAddToCart = (item) => {
    unlockAudio();
    setCart((prev) => {
      const existing = prev.find((entry) => entry.id === item.id);
      if (existing) {
        return prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, quantidade: Math.min(99, entry.quantidade + 1) }
            : entry
        );
      }
      return [
        ...prev,
        {
          id: item.id,
          nome: item.nome,
          preco: Number(item.preco),
          imagem_url: item.imagem_url || null,
          quantidade: 1,
          observacao: '',
        },
      ];
    });
  };

  const handleDecreaseFromCart = (item) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.id === item.id
            ? { ...entry, quantidade: entry.quantidade - 1 }
            : entry
        )
        .filter((entry) => entry.quantidade > 0)
    );
  };

  const handleUpdateCartQty = (itemId, nextQty) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((entry) => entry.id !== itemId));
      return;
    }
    setCart((prev) =>
      prev.map((entry) =>
        entry.id === itemId
          ? { ...entry, quantidade: Math.min(99, nextQty) }
          : entry
      )
    );
  };

  const handleUpdateCartItemNote = (itemId, note) => {
    setCart((prev) =>
      prev.map((entry) =>
        entry.id === itemId ? { ...entry, observacao: note } : entry
      )
    );
  };

  const handleRemoveCartItem = (itemId) => {
    setCart((prev) => prev.filter((entry) => entry.id !== itemId));
  };

  const handleSubmitOrder = async ({ clienteNome, observacoes }) => {
    const created = await ordersService.createOrder({
      mesaNumero: activeTable.numero,
      clientToken,
      itens: cart.map((entry) => ({
        menu_item_id: entry.id,
        quantidade: entry.quantidade,
        observacao: entry.observacao,
      })),
      clienteNome,
      observacoes,
    });

    setCart([]);
    setCartModalOpen(false);
    await refreshClientActivity({ notifyChanges: false });
    setOrdersModalOpen(true);
    showToast(
      `Pedido #${created.id} enviado para a cozinha!`,
      'success',
      {
        subtitle: 'Aguardando confirmação da gerência',
        actionLabel: 'Ver progresso',
        openOrders: true,
        duration: 5000,
      }
    );
  };

  const handleCancelOrder = async (pedidoId, motivo) => {
    await ordersService.cancelClientOrder(pedidoId, clientToken, motivo);
    await refreshClientActivity({ notifyChanges: false });
    showToast(`Pedido #${pedidoId} cancelado.`);
  };

  const handleSendCall = async ({ tipo, observacao }) => {
    await callsService.createCall({
      mesaNumero: activeTable.numero,
      clientToken,
      tipo,
      observacao,
    });
    await refreshClientActivity({ notifyChanges: false });
    showToast(
      tipo === 'conta'
        ? 'Pedido de conta enviado à equipa!'
        : 'Empregado chamado à sua mesa!'
    );
  };

  const handleCancelCall = async (chamadoId) => {
    await callsService.cancelClientCall(chamadoId, clientToken);
    await refreshClientActivity({ notifyChanges: false });
    showToast('Chamado cancelado.');
  };

  const pratoDoDia = useMemo(
    () => items.find((item) => item.prato_do_dia && item.disponivel) || null,
    [items]
  );

  const categories = useMemo(() => {
    const present = new Set(items.map((item) => item.categoria).filter(Boolean));
    const ordered = MENU_CATEGORIES.filter((cat) => present.has(cat));
    const extras = Array.from(present).filter((cat) => !MENU_CATEGORIES.includes(cat));
    return ['Todos', ...ordered, ...extras];
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return items.filter((item) => {
      const matchesCategory =
        selectedCategory === 'Todos' || item.categoria === selectedCategory;
      const matchesSearch =
        !query ||
        item.nome.toLowerCase().includes(query) ||
        (item.descricao || '').toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [items, selectedCategory, searchTerm]);

  const groupedItems = useMemo(() => {
    if (selectedCategory !== 'Todos') {
      return [{ category: selectedCategory, list: filteredItems }];
    }

    const groups = new Map();
    const orderList = categories.filter((c) => c !== 'Todos');
    orderList.forEach((cat) => groups.set(cat, []));

    filteredItems.forEach((item) => {
      if (!groups.has(item.categoria)) groups.set(item.categoria, []);
      groups.get(item.categoria).push(item);
    });

    return Array.from(groups.entries())
      .filter(([, list]) => list.length > 0)
      .map(([category, list]) => ({ category, list }));
  }, [filteredItems, selectedCategory, categories]);

  return (
    <div className="min-h-screen bg-rustic-wood text-[#f7ede2]">
      {/* Toast flutuante clicável para feedback e atualização de estado do pedido */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-3 z-[60] flex justify-center px-3 sm:px-4"
        >
          {toast.openOrders ? (
            <div
              className={`flex w-full max-w-md items-center gap-2 rounded-2xl border shadow-2xl backdrop-blur-md transition ${
                toast.type === 'error'
                  ? 'border-red-500/60 bg-red-950/95 text-red-100'
                  : 'border-amber-400/60 bg-[#1a130c]/95 text-amber-50 ring-1 ring-amber-400/20'
              }`}
            >
              <button
                type="button"
                onClick={openOrdersTracker}
                className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5 active:scale-[0.99]"
              >
                {toast.type === 'error' ? (
                  <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold sm:text-sm">
                    {toast.message}
                  </p>
                  {toast.subtitle && (
                    <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-stone-300">
                      {toast.subtitle}
                    </p>
                  )}
                </div>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-xl bg-amber-500 px-2.5 py-1.5 text-[11px] font-black text-stone-950 shadow">
                  <span>{toast.actionLabel || 'Ver progresso'}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={dismissToast}
                aria-label="Fechar notificação"
                className="mr-2 shrink-0 rounded-lg p-1.5 text-stone-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div
              className={`flex max-w-[92vw] items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl sm:text-sm ${
                toast.type === 'error'
                  ? 'border-red-500/50 bg-red-950/95 text-red-100'
                  : 'border-emerald-500/50 bg-[#14261c]/95 text-emerald-100'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{toast.message}</span>
            </div>
          )}
        </div>
      )}

      <Navbar />

      <main
        className={`relative mx-auto max-w-2xl px-4 pt-5 sm:px-6 sm:pt-7 ${
          hasFloatingBottomBar ? 'pb-36' : 'pb-20'
        }`}
      >
        {/* Barra de Mesa Ativa (quando o cliente abriu via QR Code da mesa) */}
        {canOrder && (
          <div className="mb-5 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-[#28160c]/95 via-[#21120a]/95 to-[#1a130b]/95 p-3.5 shadow-xl shadow-black/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/35">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
                    Pedido Digital Ativo
                  </p>
                  <p className="text-sm font-black text-white sm:text-base">
                    {activeTable.nome}
                    {runningTableTotal > 0 && (
                      <span className="ml-2 text-xs font-bold text-amber-300">
                        • Conta: {formatKwanza(runningTableTotal)}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    refreshClientActivity({ notifyChanges: false });
                    setOrdersModalOpen(true);
                  }}
                  className="relative inline-flex items-center gap-1.5 rounded-xl border border-amber-600/45 bg-[#2a170d] px-3 py-2 text-xs font-bold text-amber-100 transition hover:border-amber-400 hover:bg-[#351e12]"
                >
                  <ClipboardList className="h-3.5 w-3.5 text-amber-400" />
                  <span>Meus Pedidos</span>
                  {clientOrders.length > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-black ${
                        activeOrdersCount > 0
                          ? 'bg-amber-400 text-stone-950'
                          : 'bg-stone-700 text-stone-200'
                      }`}
                    >
                      {activeOrdersCount > 0 ? activeOrdersCount : clientOrders.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    setCallModalType('garcom');
                    setCallModalOpen(true);
                  }}
                  className="relative inline-flex items-center gap-1.5 rounded-xl border border-amber-800/60 bg-[#1a0e08] px-3 py-2 text-xs font-bold text-amber-200 transition hover:border-amber-500/60 hover:text-white"
                >
                  {hasPendingCall ? (
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  <span>Empregado / Conta</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Avisos caso o QR Code da mesa esteja inativo ou inválido */}
        {tableStatus === 'inactive' && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-600/40 bg-[#25150c]/90 px-4 py-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>{activeTable?.nome || `Mesa ${parsedMesaNumber}`}</strong> está
              temporariamente inativa para pedidos digitais. Pode consultar o cardápio
              normalmente e pedir ao empregado.
            </span>
          </div>
        )}

        {(tableStatus === 'not_found' || tableStatus === 'schema_missing') && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-700/40 bg-[#23140b]/90 px-4 py-3 text-xs text-amber-200/90">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {tableStatus === 'schema_missing'
                ? 'O módulo de pedidos ainda está a ser ativado na base de dados. Pode consultar o cardápio normalmente.'
                : 'Mesa não reconhecida. Pode consultar todo o cardápio abaixo.'}
            </span>
          </div>
        )}

        {/* Aviso de Modo Demonstração */}
        {!isSupabaseConfigured && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-900/40 bg-[#21130a]/80 px-4 py-2.5 text-xs text-amber-200/90 backdrop-blur">
            <span>
              <strong>Modo Demonstração:</strong>{' '}
              {canOrder
                ? `a simular pedidos em tempo real para ${activeTable?.nome}.`
                : 'a exibir o cardápio local.'}
            </span>
            <div className="flex items-center gap-3">
              {!canOrder && (
                <Link
                  to="/?mesa=1"
                  className="font-bold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
                >
                  Simular Mesa 01
                </Link>
              )}
              <Link
                to="/admin"
                className="font-bold text-amber-300 underline underline-offset-2 hover:text-amber-200"
              >
                Painel Admin →
              </Link>
            </div>
          </div>
        )}

        {/* Título com toque gastronómico caloroso e harmonioso */}
        <div className="mb-7 text-center">
          <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-orange-400/90">
            {RESTAURANT_INFO.fullName}
          </span>
          <h2 className="mt-1 font-sans text-3xl font-black uppercase tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] sm:text-5xl">
            Cardápio de
          </h2>
          <p className="font-sans text-2xl font-black capitalize tracking-tight text-amber-300/95 drop-shadow-md sm:text-4xl">
            {selectedCategory === 'Todos' ? diaDaSemanaAtual : selectedCategory}
          </p>
        </div>

        {/* Prato do Dia (mantido no topo) */}
        {!loading && !error && pratoDoDia && !searchTerm && (
          <div className="mb-9">
            <PratoDoDiaCard
              item={pratoDoDia}
              canOrder={canOrder}
              cartQty={cartQtyMap.get(pratoDoDia.id) || 0}
              onAdd={handleAddToCart}
              onDecrease={handleDecreaseFromCart}
            />
          </div>
        )}

        {/* Barra de Pesquisa + Abas de Categorias com botões em tom quente suave */}
        <section className="sticky top-0 z-30 -mx-4 mb-8 border-b border-amber-900/40 bg-[#170e08]/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
          <div className="relative mx-auto max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300/50" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar prato, bebida ou café..."
              aria-label="Pesquisar no cardápio"
              className="w-full rounded-2xl border border-amber-900/40 bg-[#22130b]/90 py-2.5 pl-10 pr-10 text-sm text-stone-100 placeholder-stone-400 outline-none transition focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/20"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar pesquisa"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            className="no-scrollbar mx-auto mt-2.5 flex max-w-xl items-center gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Categorias do menu"
          >
            {categories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold tracking-wide transition sm:text-sm ${
                    active
                      ? 'border border-amber-500/50 bg-[#8c4b21] text-amber-50 shadow-sm ring-1 ring-amber-400/20'
                      : 'border border-amber-900/35 bg-[#20120a] text-stone-300 hover:border-amber-700/50 hover:text-amber-200'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </section>

        {/* Estados de carregamento / erro / vazio */}
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-amber-200/60">
            <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
            <p className="text-sm font-medium">A carregar o cardápio...</p>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-md rounded-2xl border border-red-500/40 bg-red-950/40 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
            <h3 className="mt-3 text-base font-bold text-red-100">
              Erro ao carregar o menu
            </h3>
            <p className="mt-1 text-sm text-red-200/80">{error}</p>
            <button
              type="button"
              onClick={loadMenu}
              className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400"
            >
              Tentar novamente
            </button>
          </div>
        ) : groupedItems.length === 0 ? (
          <div className="mx-auto max-w-md rounded-3xl border border-amber-900/40 bg-[#22130b]/90 p-10 text-center">
            <UtensilsCrossed className="mx-auto h-10 w-10 text-amber-400/60" />
            <h3 className="mt-4 text-lg font-bold text-white">
              Nenhum item encontrado
            </h3>
            <p className="mt-1 text-sm text-[#baa99b]">
              Tente outra pesquisa ou explore as categorias.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('Todos');
              }}
              className="mt-5 rounded-xl border border-amber-600/40 bg-[#2a170d] px-4 py-2 text-sm font-bold text-amber-300 shadow hover:bg-[#341d10]"
            >
              Ver todo o cardápio
            </button>
          </div>
        ) : (
          <div className="space-y-12">
            {groupedItems.map(({ category, list }) => (
              <section key={category} aria-label={category} className="relative">
                <div className="mb-2 flex items-center justify-between border-b border-amber-900/40 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-1 rounded-full bg-amber-400/80" />
                    <h3 className="font-sans text-lg font-black uppercase tracking-wider text-amber-100 sm:text-xl">
                      {category}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70">
                    {list.length} {list.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>

                <div className="divide-y divide-amber-950/35">
                  {list.map((item, index) => (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      align={index % 2 === 0 ? 'left' : 'right'}
                      canOrder={canOrder}
                      cartQty={cartQtyMap.get(item.id) || 0}
                      onAdd={handleAddToCart}
                      onDecrease={handleDecreaseFromCart}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Barras flutuantes inferiores: Progresso do Pedido Ativo + Carrinho */}
      {hasFloatingBottomBar && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4 pt-2 sm:px-6">
          <div className="mx-auto max-w-xl space-y-2">
            {/* Pílula ao vivo do pedido em andamento (sempre acessível caso o modal seja fechado) */}
            {latestActiveOrder && !ordersModalOpen && (() => {
              const latestMeta =
                ORDER_STATUS_META[latestActiveOrder.status] ||
                ORDER_STATUS_META.pendente;
              return (
                <button
                  type="button"
                  onClick={openOrdersTracker}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-[#1f120a]/95 px-4 py-2.5 text-left text-amber-50 shadow-2xl shadow-black/80 backdrop-blur-md transition hover:border-amber-400 hover:bg-[#2a170c] active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${latestMeta.dotClass}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                        Pedido #{latestActiveOrder.id} • {latestMeta.label}
                        {activeOrdersCount > 1 && (
                          <span className="ml-1.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            +{activeOrdersCount - 1}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-amber-200/75">
                        Toque para acompanhar o progresso em tempo real
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-300">
                    <span>Acompanhar</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })()}

            {/* Barra flutuante do Carrinho da Mesa */}
            {cartSummary.count > 0 && (
              <button
                type="button"
                onClick={() => setCartModalOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-400/60 bg-amber-500 px-4 py-3.5 text-stone-950 shadow-2xl shadow-black/80 transition hover:bg-amber-400 active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-stone-950/15 font-black">
                    {cartSummary.count}
                  </span>
                  <div className="text-left">
                    <span className="block text-sm font-black leading-tight">
                      Ver Pedido • {activeTable.nome}
                    </span>
                    <span className="block text-[11px] font-bold text-stone-900/75">
                      Toque para rever e enviar à cozinha
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-right">
                  <span className="text-base font-black">
                    {formatKwanza(cartSummary.total)}
                  </span>
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* RODAPÉ: A MESA DE MADEIRA RÚSTICA E ACOLHEDORA */}
      <footer className="relative mt-12">
        <div className="bg-wood-tabletop relative px-4 pb-12 pt-10 sm:px-6 sm:pb-14">
          <div className="pointer-events-none absolute left-6 top-3 hidden sm:block">
            <GreenLeaf className="h-9 w-9" rotate={-45} />
          </div>
          <div className="pointer-events-none absolute right-8 top-4">
            <GreenLeaf className="h-11 w-11" rotate={35} />
          </div>

          <div className="mx-auto max-w-xl">
            <div className="relative rounded-3xl border border-[#ded0c1] bg-[#fbf7f2] p-5 text-center text-[#22130a] shadow-2xl shadow-black/80 sm:p-6">
              <div className="absolute -right-2 -top-3">
                <GreenLeaf className="h-7 w-7" rotate={20} />
              </div>

              <img
                src={RESTAURANT_INFO.logoLight}
                alt={RESTAURANT_INFO.fullName}
                className="mx-auto h-24 w-auto object-contain sm:h-28"
              />

              <p className="mt-2 text-xs font-bold uppercase tracking-[0.16em] text-[#963821]">
                {RESTAURANT_INFO.tagline}
              </p>

              <div className="mt-3 flex flex-col items-center justify-center gap-1.5 text-xs font-semibold text-[#543b2d] sm:text-sm">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#963821]" />
                  <span>{RESTAURANT_INFO.location}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#7c4d29]" />
                  <span>{RESTAURANT_INFO.hours}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#1a0f0a] sm:text-base">
                  <Phone className="h-4 w-4 text-[#2f5e36]" />
                  <span>{RESTAURANT_INFO.phoneDisplay}</span>
                </div>
              </div>

              {canOrder && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-[#e2d5c5] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCallModalType('conta');
                      setCallModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#963821] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#7d2e1b]"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Pedir a Conta ({activeTable.nome})</span>
                  </button>
                </div>
              )}

              <div className="mt-4 border-t border-[#e2d5c5] pt-3 text-[11px] text-[#735a49]">
                Preços e pratos sujeitos a confirmação no atendimento presencial
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2">
              <Link
                to="/admin"
                title="Área Administrativa"
                aria-label="Aceder à área administrativa"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-900/50 bg-[#1c1109]/80 px-3 py-1 text-[11px] font-semibold text-amber-200/70 transition hover:border-amber-600/50 hover:text-white"
              >
                <Lock className="h-3 w-3" />
                <span>Gestão</span>
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Modais do Modo Mesa */}
      <TableCartModal
        isOpen={cartModalOpen}
        onClose={() => setCartModalOpen(false)}
        table={activeTable}
        cart={cart}
        customerName={customerName}
        onCustomerNameChange={handleCustomerNameChange}
        onUpdateQty={handleUpdateCartQty}
        onUpdateItemNote={handleUpdateCartItemNote}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        onSubmitOrder={handleSubmitOrder}
      />

      <TableOrdersModal
        isOpen={ordersModalOpen}
        onClose={() => setOrdersModalOpen(false)}
        table={activeTable}
        orders={clientOrders}
        calls={clientCalls}
        loading={ordersLoading}
        onRefresh={() => refreshClientActivity({ notifyChanges: false })}
        onCancelOrder={handleCancelOrder}
        onOpenCallModal={(type) => {
          setOrdersModalOpen(false);
          setCallModalType(type);
          setCallModalOpen(true);
        }}
        onCancelCall={handleCancelCall}
      />

      <TableCallModal
        isOpen={callModalOpen}
        initialType={callModalType}
        onClose={() => setCallModalOpen(false)}
        table={activeTable}
        runningTotal={runningTableTotal}
        inProgressOrdersCount={
          clientOrders.filter((o) =>
            ['pendente', 'confirmado', 'em_preparacao'].includes(o.status)
          ).length
        }
        onSendCall={handleSendCall}
      />
    </div>
  );
}
