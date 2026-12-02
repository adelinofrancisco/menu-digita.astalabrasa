import { isSupabaseConfigured, supabase } from './supabaseClient';

const STORAGE_BUCKET = 'menu-images';

function fileToImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function renderToCanvas(img, maxSide) {
  let { width, height } = img;
  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  // Fundo branco/neutro caso a foto seja PNG transparente convertido para JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function canvasToBlob(canvas, quality = 0.84) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Erro ao comprimir a imagem.'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Carrega uma foto escolhida na máquina/telemóvel do utilizador:
 * 1. Redimensiona e comprime automaticamente no navegador (rápido até em 4G).
 * 2. Tenta gravar no bucket público `menu-images` do Supabase Storage.
 * 3. Caso o bucket ainda não tenha sido criado (ou em Modo Demonstração),
 *    converte automaticamente para Data URL otimizado (~35 KB) para funcionar sem erros.
 */
export async function uploadMenuImage(file) {
  if (!file) throw new Error('Nenhum ficheiro selecionado.');
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Selecione um ficheiro de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('A imagem excede o limite de 15 MB. Escolha uma foto mais leve.');
  }

  const img = await fileToImage(file);

  if (isSupabaseConfigured && supabase) {
    try {
      const hiCanvas = renderToCanvas(img, 960);
      const blob = await canvasToBlob(hiCanvas, 0.85);
      const safeSlug = (file.name || 'foto')
        .toLowerCase()
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      const path = `pratos/${Date.now()}-${safeSlug || 'item'}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, blob, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        });

      if (!uploadError) {
        const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
        if (data?.publicUrl) {
          return { url: data.publicUrl, storage: 'supabase' };
        }
      }
    } catch {
      // Fallback transparente abaixo caso o bucket ainda não exista
    }
  }

  // Fallback otimizado (funciona de imediato sem precisar de configurar Storage antes)
  const compactCanvas = renderToCanvas(img, 540);
  const dataUrl = compactCanvas.toDataURL('image/jpeg', 0.78);
  return { url: dataUrl, storage: 'inline' };
}
