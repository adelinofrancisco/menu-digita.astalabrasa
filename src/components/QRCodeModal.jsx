import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, QrCode, Wifi, X } from 'lucide-react';
import { RESTAURANT_INFO } from '../lib/formatters';
import {
  buildTableMenuUrl,
  formatTableNumber,
  getDefaultMenuOrigin,
} from '../lib/orderHelpers';

/* global __LAN_IP__ */

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function QRCodeModal({
  isOpen,
  onClose,
  tables = [],
  initialTableNumber = null,
}) {
  const qrContainerRef = useRef(null);
  const [baseOrigin, setBaseOrigin] = useState(getDefaultMenuOrigin);
  const [selectedTableNumber, setSelectedTableNumber] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setBaseOrigin(getDefaultMenuOrigin());
      setSelectedTableNumber(
        initialTableNumber ? String(initialTableNumber) : ''
      );
    }
  }, [isOpen, initialTableNumber]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedTable = useMemo(() => {
    if (!selectedTableNumber) return null;
    const found = tables.find(
      (t) => String(t.numero) === String(selectedTableNumber)
    );
    if (found) return found;
    return {
      numero: Number(selectedTableNumber),
      nome: `Mesa ${formatTableNumber(selectedTableNumber)}`,
    };
  }, [tables, selectedTableNumber]);

  const targetUrl = useMemo(
    () => buildTableMenuUrl(baseOrigin, selectedTable?.numero || null),
    [baseOrigin, selectedTable]
  );

  if (!isOpen) return null;

  const detectedLanIp = typeof __LAN_IP__ !== 'undefined' ? __LAN_IP__ : '';
  const isLocalNetworkUrl =
    targetUrl.includes('192.168.') ||
    targetUrl.includes('10.') ||
    (detectedLanIp && targetUrl.includes(detectedLanIp));

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  /**
   * Gera um cartão PNG de alta qualidade pronto para impressão nas mesas,
   * incluindo o logótipo oficial tratado do AST'LABRASA DO GRILL.
   */
  const handleDownloadPng = async () => {
    const qrCanvas = qrContainerRef.current?.querySelector('canvas');
    if (!qrCanvas) return;

    const logoImg = await loadImage(RESTAURANT_INFO.logoDark);

    const width = 900;
    const height = selectedTable ? 1320 : 1240;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d');

    // Fundo escuro elegante de brasa
    ctx.fillStyle = '#150d09';
    ctx.fillRect(0, 0, width, height);

    // Moldura laranja/dourada
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 8;
    ctx.strokeRect(32, 32, width - 64, height - 64);

    // Selo superior vermelho-brasa
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.roundRect(width / 2 - 205, 68, 410, 48, 24);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      selectedTable ? 'MENU DIGITAL • FAÇA O SEU PEDIDO' : 'MENU DIGITAL • QR CODE',
      width / 2,
      100
    );

    let nextY = 355;

    // Desenhar logótipo oficial AST'LABRASA DO GRILL
    if (logoImg) {
      const targetH = 215;
      const targetW = (logoImg.width / logoImg.height) * targetH;
      ctx.drawImage(logoImg, (width - targetW) / 2, 132, targetW, targetH);
      nextY = 385;
    } else {
      ctx.fillStyle = '#F5F5F4';
      ctx.font = '900 54px sans-serif';
      ctx.fillText(RESTAURANT_INFO.fullName, width / 2, 235);
      nextY = 285;
    }

    // Destaque grande com o número/nome da mesa
    if (selectedTable) {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(width / 2 - 180, nextY - 22, 360, 68, 20);
      ctx.fill();

      ctx.fillStyle = '#14110F';
      ctx.font = '900 38px sans-serif';
      ctx.fillText(selectedTable.nome.toUpperCase(), width / 2, nextY + 25);
      nextY += 86;
    }

    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(
      selectedTable
        ? 'Aponte a câmara para ver o cardápio e pedir direto da mesa'
        : 'Aponte a câmara para ver o Cardápio Digital',
      width / 2,
      nextY
    );

    // Caixa branca de alto contraste para o QR Code
    const boxSize = 530;
    const boxX = (width - boxSize) / 2;
    const boxY = nextY + 34;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxSize, boxSize, 28);
    ctx.fill();

    const padding = 40;
    ctx.drawImage(
      qrCanvas,
      boxX + padding,
      boxY + padding,
      boxSize - padding * 2,
      boxSize - padding * 2
    );

    // Rodapé informativo
    const footerStart = boxY + boxSize + 64;
    ctx.fillStyle = '#F5F5F4';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(
      `Faça a sua Reserva — ${RESTAURANT_INFO.reservationNumber}`,
      width / 2,
      footerStart
    );

    ctx.fillStyle = '#A8A29E';
    ctx.font = '500 21px sans-serif';
    ctx.fillText(RESTAURANT_INFO.tagline, width / 2, footerStart + 40);

    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 18px monospace';
    ctx.fillText(targetUrl, width / 2, footerStart + 88);

    const fileSuffix = selectedTable
      ? `mesa-${formatTableNumber(selectedTable.numero)}`
      : 'menu-geral';

    const link = document.createElement('a');
    link.download = `qrcode-${fileSuffix}-astlabrasa.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-stone-800 bg-[#191f1b] shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 id="qr-modal-title" className="text-base font-bold text-stone-50">
                QR Code das Mesas
              </h2>
              <p className="text-xs text-stone-400">
                Vincule a uma mesa específica ou gere o menu geral
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Seleção de mesa */}
        <div className="border-b border-stone-800/80 px-6 py-4">
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Vincular QR Code à Mesa
          </label>
          <select
            value={selectedTableNumber}
            onChange={(e) => setSelectedTableNumber(e.target.value)}
            className="w-full rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2.5 text-sm font-semibold text-stone-100 outline-none focus:border-amber-500"
          >
            <option value="">Menu Geral (apenas visualização, sem mesa)</option>
            {tables.map((table) => (
              <option key={table.id ?? table.numero} value={String(table.numero)}>
                {table.nome} {table.ativa ? '' : '(Inativa)'}
              </option>
            ))}
          </select>
        </div>

        {/* Cartão de pré-visualização */}
        <div className="p-6 text-center">
          <div className="mx-auto rounded-2xl border border-orange-500/35 bg-[#150d09] p-5">
            <span className="inline-block rounded-full bg-red-600 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
              {selectedTable ? 'Menu Digital • Pedidos' : 'Menu Digital'}
            </span>

            <img
              src={RESTAURANT_INFO.logoDark}
              alt={RESTAURANT_INFO.fullName}
              className="mx-auto mt-3 h-20 w-auto object-contain"
            />

            {selectedTable && (
              <div className="mt-2.5 inline-block rounded-xl bg-amber-500 px-4 py-1 text-sm font-black uppercase tracking-wider text-stone-950">
                {selectedTable.nome}
              </div>
            )}

            <p className="mb-4 mt-2 text-xs text-amber-400/90">
              {selectedTable
                ? 'Aponte a câmara para ver o cardápio e fazer o seu pedido'
                : 'Aponte a câmara para ver o cardápio'}
            </p>

            <div
              ref={qrContainerRef}
              className="mx-auto inline-block rounded-2xl bg-white p-4 shadow-lg"
            >
              <QRCodeCanvas
                value={targetUrl || window.location.origin}
                size={210}
                bgColor="#ffffff"
                fgColor="#150d09"
                level="H"
              />
            </div>

            {isLocalNetworkUrl && (
              <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  Endereço Wi-Fi local — ligue o telemóvel à mesma rede para testar.
                </span>
              </div>
            )}

            {/* Domínio base editável */}
            <div className="mt-3 text-left">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Endereço base do site
              </label>
              <input
                type="url"
                value={baseOrigin}
                onChange={(e) => setBaseOrigin(e.target.value)}
                className="w-full rounded-xl border border-stone-800 bg-stone-900/80 px-3 py-1.5 font-mono text-xs text-stone-200 outline-none focus:border-amber-500"
                placeholder="https://astlabrasa.vercel.app"
              />
            </div>

            {/* URL final gerada */}
            <div className="mt-2.5 text-left">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Link final do QR Code
              </label>
              <div className="flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-950/80 px-3 py-1.5">
                <span className="flex-1 truncate font-mono text-xs text-amber-300">
                  {targetUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="shrink-0 rounded-lg p-1.5 text-amber-400 transition hover:bg-stone-800"
                  title="Copiar link"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg p-1.5 text-stone-300 transition hover:bg-stone-800 hover:text-amber-300"
                  title="Testar link num novo separador"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-stone-950 shadow-lg shadow-amber-900/20 transition hover:bg-amber-400 active:scale-[0.98]"
          >
            <Download className="h-4 w-4" />
            <span>
              Descarregar PNG {selectedTable ? `(${selectedTable.nome})` : '(Geral)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
