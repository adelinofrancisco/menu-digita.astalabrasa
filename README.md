# Menu Digital — AST'LABRASA DO GRILL

Aplicação web **Mobile-First** de Menu Digital acessível via QR Code por mesa, com gestão de pedidos em tempo real e Painel Administrativo protegido, desenvolvida em **React (Vite)**, **Tailwind CSS** e **Supabase** para o **AST'LABRASA DO GRILL** (Reservas: **922-871-100**).

## Funcionalidades Principais

- **Menu Público (`/`) e Modo Mesa (`/?mesa=5` ou `/mesa/5`)**:
  - Destaque automático para o **Prato do Dia** (ocultado automaticamente quando nenhum prato está ativo).
  - Filtros rápidos por categoria (*Pratos Principais*, *Pequeno Almoço*, *Café & Chás*, *Sumos Naturais*, *Aperitivos*, *Sobremesas* e *Bebidas*) e barra de pesquisa em tempo real.
  - Preços formatados em Kwanzas (`1.500,00 KZ`).
  - **Pedido Digital por Mesa via QR Code**: carrinho com observações por prato, nome opcional, envio validado no servidor (PostgreSQL RPC), acompanhamento do estado do pedido em tempo real, **cancelamento pelo cliente enquanto pendente**, resumo da conta acumulada e botões **Chamar Empregado** / **Pedir a Conta**.
- **Painel Administrativo (`/admin` e `/login`)**:
  - Autenticação protegida com **Supabase Auth**.
  - **Pedidos ao Vivo (Realtime)**: notificações instantâneas com alerta sonoro e desktop, gestão completa do fluxo (*Pendente → Confirmado → Em preparação → Pronto → Entregue / Cancelado*), chamados de mesa e fecho de conta por mesa.
  - **Gestão de Mesas & QR Codes**: criação individual ou em lote de mesas, estado ativo/inativo, consumo em aberto por mesa, exportação de cartão PNG por mesa e impressão em lote.
  - **Gestão do Cardápio**: toggle exclusivo de Prato do Dia, controlo rápido de stock e CRUD completo com galeria de fotos locais.

---

## 1. Executar Localmente

```bash
npm install
npm run dev
```

> **Modo Demonstração:** Se ainda não configurou o ficheiro `.env`, a aplicação arranca automaticamente com o cardápio e 12 mesas de demonstração guardados em `localStorage`, permitindo testar pedidos em tempo real entre dois separadores (ex.: `/?mesa=1` e `/admin`).

---

## 2. Configurar o Supabase

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No menu **SQL Editor**, execute:
   - **Instalação nova:** `supabase/schema.sql` e em seguida `supabase/orders_schema.sql`.
   - **Atualização de projeto já existente:** execute `supabase/migrar_astlabrasa.sql` (substitui o cardápio antigo pelos 150 itens do AST'LABRASA DO GRILL) e `supabase/orders_schema.sql` (caso ainda não tenha criado as tabelas de mesas/pedidos).
3. Em **Authentication → Users**, clique em **Add User** e crie a conta de e-mail e senha da gerência para aceder a `/login`.
4. Em **Project Settings → API**, copie o **Project URL** e a chave **anon / public**.
5. Crie o ficheiro `.env` na raiz do projeto com base no `.env.example`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-publica-anon-aqui
```

6. Reinicie o servidor (`npm run dev`).

---

## 3. Deploy Gratuito (Vercel ou Netlify)

### Opção A — Vercel (Recomendado)
1. Envie o repositório para o GitHub.
2. Aceda a [vercel.com](https://vercel.com), clique em **Add New → Project** e importe o repositório.
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Clique em **Deploy**. O ficheiro `vercel.json` já garante o funcionamento das rotas `/login` e `/admin`.

### Opção B — Netlify
1. Aceda a [netlify.com](https://www.netlify.com) → **Add new site → Import an existing project**.
2. Defina:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
3. Em **Site configuration → Environment variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. O ficheiro `public/_redirects` já está incluído para suportar o React Router DOM sem erros 404.
