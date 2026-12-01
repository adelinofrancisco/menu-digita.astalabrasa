import { formatKwanza, RESTAURANT_INFO } from './formatters';
import { formatTimeHHMM } from './orderHelpers';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openPrintDocument(title, bodyHtml) {
  const popup = window.open('', '_blank', 'width=420,height=680');
  if (!popup) return false;

  popup.document.write(`<!doctype html>
<html lang="pt-AO">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { margin: 8mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      color: #111;
      margin: 0;
      padding: 12px;
      max-width: 340px;
      margin-inline: auto;
      font-size: 13px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .brand { font-size: 18px; font-weight: 900; letter-spacing: 1px; margin: 0; }
    .sub { font-size: 11px; margin: 2px 0 8px; }
    .badge {
      display: inline-block;
      border: 2px solid #111;
      padding: 4px 12px;
      font-size: 16px;
      font-weight: 900;
      margin: 6px 0;
    }
    hr { border: none; border-top: 1px dashed #333; margin: 10px 0; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; }
    .item-name { font-weight: 700; }
    .obs { font-size: 11px; font-style: italic; padding-left: 16px; margin-top: 1px; }
    .note-box {
      border: 1px solid #111;
      padding: 6px 8px;
      margin: 8px 0;
      font-weight: 700;
      font-size: 12px;
    }
    .total { font-size: 16px; font-weight: 900; }
    .muted { color: #555; font-size: 11px; }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`);
  popup.document.close();
  return true;
}

/**
 * Imprime uma comanda limpa (80mm / A4) de um pedido para a cozinha/bar
 */
export function printOrderTicket(order) {
  if (!order) return false;
  const dateStr = order.created_at
    ? new Date(order.created_at).toLocaleDateString('pt-AO')
    : new Date().toLocaleDateString('pt-AO');
  const timeStr = formatTimeHHMM(order.created_at);

  const itemsHtml = (order.itens || [])
    .map(
      (item) => `
      <div>
        <div class="row">
          <span class="item-name">${escapeHtml(item.quantidade)}x ${escapeHtml(item.nome)}</span>
          <span>${escapeHtml(formatKwanza(item.subtotal))}</span>
        </div>
        ${item.observacao ? `<div class="obs">Obs.: ${escapeHtml(item.observacao)}</div>` : ''}
      </div>`
    )
    .join('');

  const html = `
    <div class="center">
      <p class="brand">${escapeHtml(RESTAURANT_INFO.fullName)}</p>
      <p class="sub">COMANDA DE COZINHA • Reservas: ${escapeHtml(RESTAURANT_INFO.reservationNumber)}</p>
      <div class="badge">${escapeHtml(order.mesa_nome || `Mesa ${order.mesa_numero}`)}</div>
    </div>
    <hr />
    <div class="row"><span><strong>Pedido:</strong> #${escapeHtml(order.id)}</span><span>${escapeHtml(dateStr)} ${escapeHtml(timeStr)}</span></div>
    ${order.cliente_nome ? `<div><strong>Cliente:</strong> ${escapeHtml(order.cliente_nome)}</div>` : ''}
    <hr />
    ${itemsHtml}
    ${
      order.observacoes
        ? `<div class="note-box">OBS. GERAL: ${escapeHtml(order.observacoes)}</div>`
        : ''
    }
    <hr />
    <div class="row total">
      <span>TOTAL</span>
      <span>${escapeHtml(formatKwanza(order.total))}</span>
    </div>
    <hr />
    <p class="center muted">${escapeHtml(RESTAURANT_INFO.tagline)}</p>
  `;

  return openPrintDocument(`Comanda #${order.id} — ${order.mesa_nome}`, html);
}

/**
 * Imprime o resumo da conta aberta de uma mesa ou de uma sessão/cliente específico
 */
export function printTableBill(table, openOrders = [], { sessionLabel = '' } = {}) {
  if (!table || openOrders.length === 0) return false;

  const grouped = new Map();
  let grandTotal = 0;

  openOrders.forEach((order) => {
    if (order.status === 'cancelado' || order.conta_fechada) return;
    grandTotal += Number(order.total || 0);
    (order.itens || []).forEach((item) => {
      const key = `${item.nome}::${item.preco_unitario}`;
      const existing = grouped.get(key) || {
        nome: item.nome,
        quantidade: 0,
        subtotal: 0,
      };
      existing.quantidade += Number(item.quantidade || 0);
      existing.subtotal += Number(item.subtotal || 0);
      grouped.set(key, existing);
    });
  });

  const rowsHtml = Array.from(grouped.values())
    .map(
      (entry) => `
      <div class="row">
        <span class="item-name">${escapeHtml(entry.quantidade)}x ${escapeHtml(entry.nome)}</span>
        <span>${escapeHtml(formatKwanza(entry.subtotal))}</span>
      </div>`
    )
    .join('');

  const nowStr = new Date().toLocaleString('pt-AO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const titleSuffix = sessionLabel ? ` — ${sessionLabel}` : '';

  const html = `
    <div class="center">
      <p class="brand">${escapeHtml(RESTAURANT_INFO.fullName)}</p>
      <p class="sub">RESUMO DE CONTA • ${escapeHtml(RESTAURANT_INFO.reservationNumber)}</p>
      <div class="badge">${escapeHtml(table.nome)}</div>
      ${sessionLabel ? `<div class="item-name">${escapeHtml(sessionLabel)}</div>` : ''}
      <div class="muted">${escapeHtml(nowStr)}</div>
    </div>
    <hr />
    ${rowsHtml}
    <hr />
    <div class="row total">
      <span>TOTAL A PAGAR</span>
      <span>${escapeHtml(formatKwanza(grandTotal))}</span>
    </div>
    <hr />
    <p class="center muted">Documento de conferência de mesa (não serve de fatura fiscal).</p>
    <p class="center muted">Obrigado pela preferência!</p>
  `;

  return openPrintDocument(`Conta — ${table.nome}${titleSuffix}`, html);
}
