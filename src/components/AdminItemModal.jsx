import { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Image as ImageIcon,
  Link2,
  Loader2,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MENU_CATEGORIES } from '../lib/formatters';
import { LOCAL_PHOTO_PRESETS } from '../data/seedMenu';
import { uploadMenuImage } from '../lib/imageUpload';

const INITIAL_FORM = {
  nome: '',
  preco: '',
  categoria: MENU_CATEGORIES[0],
  descricao: '',
  imagem_url: '',
  prato_do_dia: false,
  disponivel: true,
};

export default function AdminItemModal({
  isOpen,
  onClose,
  onSave,
  editingItem = null,
  existingCategories = [],
}) {
  const fileInputRef = useRef(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [customCategory, setCustomCategory] = useState('');
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadHint, setUploadHint] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const allCategories = Array.from(
    new Set([...MENU_CATEGORIES, ...existingCategories].filter(Boolean))
  );

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setShowGallery(false);
    setShowUrlField(false);
    setUploadHint('');
    setUploadingPhoto(false);
    setIsDraggingFile(false);

    if (editingItem) {
      const knownCat = allCategories.includes(editingItem.categoria);
      setForm({
        nome: editingItem.nome || '',
        preco: String(editingItem.preco ?? ''),
        categoria: knownCat ? editingItem.categoria : allCategories[0],
        descricao: editingItem.descricao || '',
        imagem_url: editingItem.imagem_url || '',
        prato_do_dia: Boolean(editingItem.prato_do_dia),
        disponivel: editingItem.disponivel !== false,
      });
      setUseCustomCategory(!knownCat && Boolean(editingItem.categoria));
      setCustomCategory(!knownCat ? editingItem.categoria || '' : '');
    } else {
      setForm(INITIAL_FORM);
      setUseCustomCategory(false);
      setCustomCategory('');
    }
  }, [isOpen, editingItem]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving && !uploadingPhoto) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, uploadingPhoto, onClose]);

  if (!isOpen) return null;

  const processSelectedFile = async (file) => {
    if (!file) return;
    setError('');
    setUploadHint('');
    setUploadingPhoto(true);
    try {
      const { url, storage } = await uploadMenuImage(file);
      setForm((prev) => ({ ...prev, imagem_url: url }));
      setShowGallery(false);
      setUploadHint(
        storage === 'supabase'
          ? 'Foto enviada para o Supabase Storage!'
          : 'Foto carregada e otimizada com sucesso!'
      );
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar a imagem.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processSelectedFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const finalCategory = useCustomCategory ? customCategory.trim() : form.categoria;
    const numericPrice = Number(form.preco);

    if (!form.nome.trim()) {
      setError('O nome do item é obrigatório.');
      return;
    }
    if (!finalCategory) {
      setError('Selecione ou indique uma categoria.');
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setError('Introduza um preço válido em Kwanzas.');
      return;
    }

    try {
      setSaving(true);
      await onSave({
        ...form,
        preco: numericPrice,
        categoria: finalCategory,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Erro ao guardar o item. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !uploadingPhoto) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-item-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-stone-800 bg-[#191f1b] shadow-2xl">
        {/* Cabeçalho do Modal */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-800 bg-[#191f1b]/95 px-6 py-4 backdrop-blur">
          <div>
            <h2
              id="admin-item-modal-title"
              className="text-lg font-bold text-stone-50"
            >
              {editingItem ? 'Editar Item do Cardápio' : 'Adicionar Novo Item'}
            </h2>
            <p className="text-xs text-stone-400">
              Carregue a foto diretamente do computador ou telemóvel.
            </p>
          </div>
          <button
            type="button"
            disabled={saving || uploadingPhoto}
            onClick={onClose}
            className="rounded-xl p-2 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
            aria-label="Fechar janela"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-300">
                Nome do Prato ou Bebida *
              </label>
              <input
                type="text"
                required
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                placeholder="Ex: Bitoque, Cuca, T-Bone Grelhado..."
                className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-4 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-300">
                Preço (KZ) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={form.preco}
                onChange={(e) => setForm({ ...form, preco: e.target.value })}
                placeholder="Ex: 1500"
                className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-4 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                  Categoria *
                </label>
                <button
                  type="button"
                  onClick={() => setUseCustomCategory((prev) => !prev)}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                >
                  {useCustomCategory ? 'Usar lista' : '+ Nova categoria'}
                </button>
              </div>

              {useCustomCategory ? (
                <input
                  type="text"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Nome da nova categoria"
                  className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-4 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              ) : (
                <select
                  value={form.categoria}
                  onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                  className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-4 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                >
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-300">
              Descrição (Opcional)
            </label>
            <textarea
              rows={2}
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              placeholder="Breve descrição dos ingredientes, volume ou acompanhamentos..."
              className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-4 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {/* Upload direto de foto da máquina + Galeria local + URL opcional */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                Foto do Produto
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowGallery((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{showGallery ? 'Ocultar galeria' : 'Galeria pronta'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowUrlField((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-stone-400 hover:text-stone-200"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{showUrlField ? 'Ocultar link' : 'Usar link'}</span>
                </button>
              </div>
            </div>

            {/* Input oculto de ficheiro */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {/* Zona interativa de Upload (clique ou arrastar e soltar) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-4 transition ${
                isDraggingFile
                  ? 'border-amber-400 bg-amber-500/10'
                  : 'border-stone-700 bg-stone-900/60 hover:border-amber-500/50'
              }`}
            >
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                {/* Pré-visualização circular (como aparece no menu) */}
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 border-amber-500/50 bg-stone-950 shadow-lg">
                  {uploadingPhoto ? (
                    <div className="flex h-full w-full items-center justify-center bg-stone-950/90">
                      <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                    </div>
                  ) : form.imagem_url ? (
                    <img
                      src={form.imagem_url}
                      alt={form.nome || 'Pré-visualização'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-stone-500">
                      <Upload className="h-6 w-6" />
                      <span className="mt-1 text-[10px] font-semibold">Sem foto</span>
                    </div>
                  )}
                </div>

                {/* Botões de upload */}
                <div className="flex-1 text-center sm:text-left">
                  <p className="text-sm font-bold text-stone-100">
                    {form.imagem_url
                      ? 'Alterar foto do produto'
                      : 'Carregar foto do computador ou telemóvel'}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-400">
                    Arraste uma imagem para aqui ou clique no botão abaixo (JPG, PNG ou WebP).
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-stone-950 shadow transition hover:bg-amber-400 disabled:opacity-60"
                    >
                      {uploadingPhoto ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>A carregar...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-3.5 w-3.5" />
                          <span>Escolher Ficheiro</span>
                        </>
                      )}
                    </button>

                    {form.imagem_url && (
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, imagem_url: '' }));
                          setUploadHint('');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-700 bg-stone-950/70 px-3 py-2 text-xs font-semibold text-stone-300 transition hover:border-red-500/50 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remover</span>
                      </button>
                    )}
                  </div>

                  {uploadHint && (
                    <p className="mt-2 text-xs font-semibold text-emerald-400">
                      {uploadHint}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Campo opcional de URL manual */}
            {showUrlField && (
              <div className="mt-2.5">
                <input
                  type="text"
                  value={form.imagem_url?.startsWith('data:') ? '' : form.imagem_url}
                  onChange={(e) => {
                    setForm({ ...form, imagem_url: e.target.value });
                    setUploadHint('');
                  }}
                  placeholder="https://... ou /images/pratos/..."
                  className="w-full rounded-xl border border-stone-700 bg-stone-900/90 px-3.5 py-2 text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* Galeria pronta de fotos locais */}
            {showGallery && (
              <div className="mt-3 grid max-h-52 grid-cols-3 gap-2 overflow-y-auto rounded-2xl border border-stone-800 bg-stone-950/70 p-2.5 sm:grid-cols-4">
                {LOCAL_PHOTO_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, imagem_url: preset.url });
                      setUploadHint('');
                      setShowGallery(false);
                    }}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      form.imagem_url === preset.url
                        ? 'border-amber-400 ring-2 ring-amber-400/30'
                        : 'border-stone-800 hover:border-amber-500/50'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      loading="lazy"
                      className={`h-16 w-full ${
                        preset.url.includes('/bebidas/')
                          ? 'bg-[#fbf8f3] object-contain p-0.5'
                          : 'object-cover'
                      }`}
                    />
                    <span className="block truncate px-1.5 py-1 text-[10px] font-medium text-stone-300">
                      {preset.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interruptores rápidos */}
          <div className="grid gap-3 rounded-2xl border border-stone-800 bg-stone-900/50 p-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <span className="block text-sm font-semibold text-stone-100">
                  Disponível em Stock
                </span>
                <span className="text-xs text-stone-400">
                  Visível para clientes no menu
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.disponivel}
                onChange={(e) => setForm({ ...form, disponivel: e.target.checked })}
                className="h-5 w-5 accent-amber-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-300">
                  <Flame className="h-4 w-4 text-red-500" />
                  Prato do Dia
                </span>
                <span className="block text-xs text-stone-400">
                  Destaca no topo (exclusivo)
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.prato_do_dia}
                onChange={(e) =>
                  setForm({
                    ...form,
                    prato_do_dia: e.target.checked,
                    disponivel: e.target.checked ? true : form.disponivel,
                  })
                }
                className="h-5 w-5 accent-red-600"
              />
            </label>
          </div>

          {/* Botões de Ação */}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving || uploadingPhoto}
              onClick={onClose}
              className="rounded-xl border border-stone-700 px-5 py-2.5 text-sm font-semibold text-stone-300 transition hover:bg-stone-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>A guardar...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{editingItem ? 'Guardar Alterações' : 'Adicionar ao Menu'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
