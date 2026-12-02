-- ============================================================================
-- AST'LABRASA DO GRILL — MENU DIGITAL
-- Script SQL completo para Supabase (Tabela, Índices, RLS e Cardápio Oficial)
-- Reservas: 922-871-100 (+244 922 871 100)
-- ============================================================================

-- 1. Criação da tabela principal de itens do menu
create table if not exists public.menu_items (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  nome text not null,
  descricao text,
  preco numeric(12, 2) not null check (preco >= 0),
  categoria text not null,
  imagem_url text,
  prato_do_dia boolean not null default false,
  disponivel boolean not null default true
);

-- Índices úteis para filtragem rápida no menu público e no painel admin
create index if not exists idx_menu_items_categoria on public.menu_items (categoria);
create index if not exists idx_menu_items_disponivel on public.menu_items (disponivel);
create index if not exists idx_menu_items_prato_do_dia on public.menu_items (prato_do_dia) where prato_do_dia = true;

-- 2. Ativar Row Level Security (RLS) e permissões explícitas (GRANT)
grant usage on schema public to anon, authenticated;
grant select on table public.menu_items to anon, authenticated;
grant insert, update, delete on table public.menu_items to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.menu_items enable row level security;

drop policy if exists "Leitura pública do menu" on public.menu_items;
drop policy if exists "Inserção restrita a utilizadores autenticados" on public.menu_items;
drop policy if exists "Atualização restrita a utilizadores autenticados" on public.menu_items;
drop policy if exists "Exclusão restrita a utilizadores autenticados" on public.menu_items;

create policy "Leitura pública do menu"
  on public.menu_items
  for select
  to anon, authenticated
  using (true);

create policy "Inserção restrita a utilizadores autenticados"
  on public.menu_items
  for insert
  to authenticated
  with check (true);

create policy "Atualização restrita a utilizadores autenticados"
  on public.menu_items
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Exclusão restrita a utilizadores autenticados"
  on public.menu_items
  for delete
  to authenticated
  using (true);

-- 3. Cardápio Oficial AST'LABRASA DO GRILL (150 itens)
-- Seguro para reexecutar: só insere se a tabela estiver vazia.
-- Nota: Para substituir o cardápio existente no Supabase, use supabase/migrar_astlabrasa.sql
do $$
begin
  if not exists (select 1 from public.menu_items limit 1) then
    insert into public.menu_items (nome, descricao, preco, categoria, imagem_url, prato_do_dia, disponivel) values
  -- CARNES DE VACA
  ('Grelhado Misto (Tábua)', 'Tábua especial AST''LABRASA na brasa com seleção nobre de carnes grelhadas e acompanhamentos da casa, ideal para partilhar.', 25000, 'Carnes de Vaca', '/images/pratos/grelhado-misto.jpg', true, true),
  ('Picanha com Tudo', 'Suculenta picanha fatiada grelhada na brasa servida com guarnição completa da casa.', 14500, 'Carnes de Vaca', '/images/pratos/picanha.jpg', false, true),
  ('T-Bone à Nossa Moda (Individual)', 'Corte nobre de T-Bone preparado à moda AST''LABRASA com tempero especial do chef (dose individual).', 10000, 'Carnes de Vaca', '/images/pratos/t-bone-individual.jpg', false, true),
  ('T-Bone à Nossa Moda (Grande)', 'Corte generoso de T-Bone preparado à moda AST''LABRASA com tempero especial do chef (dose grande).', 17000, 'Carnes de Vaca', '/images/pratos/t-bone-grande.jpg', false, true),
  ('T-Bone Grelhado (Individual)', 'T-Bone de vaca grelhado no ponto na brasa, servido com acompanhamentos (dose individual).', 10000, 'Carnes de Vaca', '/images/pratos/t-bone-individual.jpg', false, true),
  ('T-Bone Grelhado (Grande)', 'T-Bone de vaca grelhado no ponto na brasa, corte grande para os verdadeiros apreciadores.', 17000, 'Carnes de Vaca', '/images/pratos/t-bone-grande.jpg', false, true),
  ('Beef à Milanesa', 'Bife de vaca panado dourado e estaladiço servido com acompanhamentos frescos.', 9000, 'Carnes de Vaca', '/images/pratos/beef-milanesa.jpg', false, true),
  ('Beef com Natas e Cogumelos', 'Bife tenro de vaca envolvido em molho cremoso de natas e cogumelos salteados.', 9000, 'Carnes de Vaca', '/images/pratos/bife-a-casa.jpg', false, true),
  ('Bitoque', 'Clássico bife grelhado coroado com ovo estrelado, batatas fritas douradas, arroz e salada.', 7000, 'Carnes de Vaca', '/images/pratos/bitoque.jpg', false, true),
  ('Fitas de Vaca', 'Tiras tenras de carne de vaca salteadas com alho e temperos da casa.', 5000, 'Carnes de Vaca', '/images/pratos/bifana.jpg', false, true),
  ('Prego no Prato', 'Bife de vaca grelhado na chapa com alho e acompanhamentos tradicionais.', 5000, 'Carnes de Vaca', '/images/pratos/prego-no-prato.jpg', false, true),

  -- CARNES SUÍNAS
  ('Costeleta de Porco', 'Costeleta suculenta de porco grelhada na brasa com tempero aromático e guarnições.', 12000, 'Carnes Suínas', '/images/pratos/costeleta-porco.jpg', false, true),
  ('Entrecostos', 'Entrecostos de porco grelhados lentamente no carvão até ficarem dourados e suculentos.', 11000, 'Carnes Suínas', '/images/pratos/entrecosto.jpg', false, true),
  ('Entremeadas', 'Fatias de entremeada de porco assadas na brasa, crocantes por fora e macias por dentro.', 10000, 'Carnes Suínas', '/images/pratos/entremeada.jpg', false, true),
  ('Chouriço Composto', 'Chouriço grelhado na brasa servido no prato com acompanhamentos completos.', 9000, 'Carnes Suínas', '/images/pratos/chourico-caseiro.jpg', false, true),
  ('Pincho', 'Espetada de carne bem temperada e grelhada na brasa ao estilo tradicional.', 5000, 'Carnes Suínas', '/images/pratos/pincho.jpg', false, true),

  -- AVES
  ('Frango Inteiro', 'Frango inteiro aberto na brasa com molho especial AST''LABRASA, ideal para partilhar.', 12000, 'Aves', '/images/pratos/frango-inteiro.jpg', false, true),
  ('Meio Frango', 'Meio frango grelhado no carvão, suculento e bem temperado com ervas e limão.', 6000, 'Aves', '/images/pratos/frango-meio.jpg', false, true),
  ('Um Quarto de Frango', 'Um quarto de frango assado na brasa servido bem quente com tempero da casa.', 5500, 'Aves', '/images/pratos/frango-quarto.jpg', false, true),
  ('Filé de Frango Panado', 'Peito de frango empanado dourado e crocante servido com guarnições.', 4500, 'Aves', '/images/pratos/file-frango-panado.jpg', false, true),

  -- MARISCOS & PEIXES
  ('Camarão Grelhado', 'Camarões selecionados grelhados na brasa com manteiga de alho, ervas e limão.', 16000, 'Mariscos & Peixes', '/images/pratos/camarao-grelhado.jpg', false, true),
  ('Camarão ao Alho / Anamulio', 'Camarões salteados em azeite, alho dourado e toque de limão ou molho especial.', 16000, 'Mariscos & Peixes', '/images/pratos/camarao-grelhado.jpg', false, true),
  ('Camarão Panado', 'Camarões crocantes panados na hora, servidos bem dourados com molho da casa.', 16000, 'Mariscos & Peixes', '/images/pratos/camarao-panado.jpg', false, true),
  ('Garoupinha Grelhada', 'Garoupinha fresca grelhada no carvão com azeite, alho e limão.', 9000, 'Mariscos & Peixes', '/images/pratos/peixe-grelhado.jpg', false, true),
  ('Peixe na Canoa (Caxuxu)', 'Caxuxu fresco grelhado na brasa e servido na canoa com acompanhamentos tradicionais.', 8000, 'Mariscos & Peixes', '/images/pratos/peixe-grelhado.jpg', false, true),
  ('Lulas Grelhadas', 'Lulas frescas grelhadas na chapa com azeite, alho e salsa fresca.', 8000, 'Mariscos & Peixes', '/images/pratos/lulas-grelhadas.jpg', false, true),
  ('Lulas Salteadas', 'Lulas macias salteadas com alho, azeite e temperos aromáticos.', 8000, 'Mariscos & Peixes', '/images/pratos/lulas-grelhadas.jpg', false, true),
  ('Carapau Frito', 'Carapau frito dourado e estaladiço servido com limão e acompanhamentos.', 7000, 'Mariscos & Peixes', '/images/pratos/carapau-frito.jpg', false, true),
  ('Posta de Sera', 'Posta generosa de peixe sera fresca grelhada na brasa com tempero caseiro.', 6500, 'Mariscos & Peixes', '/images/pratos/peixe-grelhado.jpg', false, true),

  -- PIZZAS
  ('Pizza Ast''Labrasa (Pequena)', 'Especialidade da casa: carne moída, frango, ovos, pimento verde e cebola (tamanho pequeno).', 4500, 'Pizzas', '/images/pratos/pizza-carnes-pequena.jpg', false, true),
  ('Pizza Ast''Labrasa (Grande)', 'Especialidade da casa: carne moída, frango, ovos, pimento verde e cebola (tamanho grande).', 15000, 'Pizzas', '/images/pratos/pizza-carnes-grande.jpg', false, true),
  ('Pizza Meat Lovers (Pequena)', 'Molho de tomate, queijo mozzarella, bacon, fiambre e salame (tamanho pequeno).', 5000, 'Pizzas', '/images/pratos/pizza-carnes-pequena.jpg', false, true),
  ('Pizza Meat Lovers (Grande)', 'Molho de tomate, queijo mozzarella, bacon, fiambre e salame (tamanho grande).', 12000, 'Pizzas', '/images/pratos/pizza-carnes-grande.jpg', false, true),
  ('Pizza Mexicana (Pequena)', 'Molho de tomate, mozzarella, carne moída, azeitonas, pimenta verde e orégãos (tamanho pequeno).', 4000, 'Pizzas', '/images/pratos/pizza-carnes-pequena.jpg', false, true),
  ('Pizza Mexicana (Grande)', 'Molho de tomate, mozzarella, carne moída, azeitonas, pimenta verde e orégãos (tamanho grande).', 13000, 'Pizzas', '/images/pratos/pizza-carnes-grande.jpg', false, true),
  ('Pizza Margarida (Pequena)', 'Molho de tomate, queijo mozzarella, orégãos e basílico fresco (tamanho pequeno).', 4500, 'Pizzas', '/images/pratos/pizza-margarida-pequena.jpg', false, true),
  ('Pizza Margarida (Grande)', 'Molho de tomate, queijo mozzarella, orégãos e basílico fresco (tamanho grande).', 10000, 'Pizzas', '/images/pratos/pizza-margarida-grande.jpg', false, true),
  ('Pizza Vegetariana (Pequena)', 'Molho de tomate, azeitonas, pimenta verde, cebola e cogumelos frescos (tamanho pequeno).', 4000, 'Pizzas', '/images/pratos/pizza-vegetariana-pequena.jpg', false, true),
  ('Pizza Vegetariana (Grande)', 'Molho de tomate, azeitonas, pimenta verde, cebola e cogumelos frescos (tamanho grande).', 10000, 'Pizzas', '/images/pratos/pizza-vegetariana-grande.jpg', false, true),
  ('Pizza Frango (Pequena)', 'Molho de tomate, mozzarella, frango temperado, pimenta verde e orégãos (tamanho pequeno).', 3000, 'Pizzas', '/images/pratos/pizza-frango-pequena.jpg', false, true),
  ('Pizza Frango (Grande)', 'Molho de tomate, mozzarella, frango temperado, pimenta verde e orégãos (tamanho grande).', 11000, 'Pizzas', '/images/pratos/pizza-frango-grande.jpg', false, true),

  -- PETISCOS
  ('Pica-Pau', 'Cubos suculentos de carne de vaca salteados em molho de alho e cerveja com pickles.', 6000, 'Petiscos', '/images/pratos/pica-pau.jpg', false, true),
  ('Asinhas Grelhadas / Panadas', 'Asinhas de frango bem temperadas à escolha: grelhadas na brasa ou panadas crocantes.', 6000, 'Petiscos', '/images/pratos/asinhas-frango.jpg', false, true),
  ('Chouriço Caseiro', 'Chouriço artesanal assado na brasa e fatiado para petiscar à mesa.', 5500, 'Petiscos', '/images/pratos/chourico-caseiro.jpg', false, true),
  ('Tchutchu de Rabo de Vaca', 'Petisco tradicional de rabo de vaca cozinhado lentamente em molho apurado.', 5500, 'Petiscos', '/images/pratos/tchutchu.jpg', false, true),
  ('Camarão Alhinho', 'Porção de camarão salteado no alho, azeite e coentros, perfeito para acompanhar um fino.', 5500, 'Petiscos', '/images/pratos/camarao-grelhado.jpg', false, true),
  ('Russian', 'Salsicha russian fumada grelhada na brasa, servida fatiada com molho da casa.', 5000, 'Petiscos', '/images/pratos/russian-sausage.jpg', false, true),
  ('Chouriço Importado', 'Chouriço selecionado importado assado no ponto ideal para partilhar.', 4700, 'Petiscos', '/images/pratos/chourico-caseiro.jpg', false, true),
  ('Mão de Vaca', 'Mão de vaca estufada lentamente à moda tradicional com temperos ricos.', 4500, 'Petiscos', '/images/pratos/mao-de-vaca.jpg', false, true),
  ('Frango à Passarinho', 'Pedaços de frango fritos estaladiços salteados com alho dourado e salsa fresca.', 4500, 'Petiscos', '/images/pratos/frango-passarinho.jpg', false, true),
  ('Dobradinha', 'Dobradinha tradicional bem apurada com especiarias aromáticas.', 4250, 'Petiscos', '/images/pratos/dobradinhas.jpg', false, true),
  ('Tchutchu de Cabrito', 'Carne de cabrito guisada e bem temperada ao estilo caseiro.', 3500, 'Petiscos', '/images/pratos/tchutchu.jpg', false, true),
  ('Tchutchu de Frango', 'Petisco saboroso de frango estufado em molho aromático da casa.', 2000, 'Petiscos', '/images/pratos/tchutchu.jpg', false, true),

  -- ENTRADAS
  ('Spring Roll de Peixe', 'Rolinhos primavera crocantes recheados com peixe temperado, servidos com molho.', 9000, 'Entradas', '/images/pratos/spring-roll.jpg', false, true),
  ('Sopa de Feijão', 'Sopa cremosa e reconfortante de feijão caseiro preparada no dia.', 2000, 'Entradas', '/images/pratos/sopa-feijao.jpg', false, true),
  ('Caldo Verde', 'Clássico caldo verde tradicional com couve fina, batata e fio de azeite.', 2000, 'Entradas', '/images/pratos/caldo-verde.jpg', false, true),
  ('Chamuça de Carne Moída (Unid.)', 'Chamuça estaladiça acabada de fritar com recheio aromático de carne moída (unidade).', 900, 'Entradas', '/images/pratos/chamuca.jpg', false, true),

  -- PEQUENO-ALMOÇO & LANCHES
  ('Omelete Composto', 'Omelete fofa recheada com queijo, fiambre e vegetais frescos.', 4000, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Hambúrguer de Carne', 'Hambúrguer suculento de carne de vaca grelhado servido em pão macio tostado.', 3750, 'Pequeno-Almoço & Lanches', '/images/pratos/hamburguer-composto.jpg', false, true),
  ('Omelete de Atum', 'Omelete leve preparada com ovos frescos e recheio generoso de atum.', 3500, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Prego no Pão', 'Pão fresco estaladiço recheado com bife tenro grelhado na chapa com alho.', 3000, 'Pequeno-Almoço & Lanches', '/images/pratos/prego-pao.jpg', false, true),
  ('Hambúrguer de Frango', 'Hambúrguer de peito de frango bem temperado em pão fresco com salada.', 2750, 'Pequeno-Almoço & Lanches', '/images/pratos/hamburguer-frango.jpg', false, true),
  ('Sandes de Queijo', 'Pão fresco do dia com fatias generosas de queijo.', 2600, 'Pequeno-Almoço & Lanches', '/images/pratos/sandes-mista.jpg', false, true),
  ('Omelete de Queijo', 'Omelete dourada recheada com queijo derretido.', 2500, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Omelete de Fiambre', 'Omelete fofa preparada na hora com fiambre selecionado.', 2500, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Tosta Composta', 'Pão torrado dourado na chapa com queijo derretido, fiambre e acompanhamento.', 2500, 'Pequeno-Almoço & Lanches', '/images/pratos/tosta.jpg', false, true),
  ('Cachorro Quente', 'Cachorro quente grelhado em pão macio com molhos tradicionais.', 2250, 'Pequeno-Almoço & Lanches', '/images/pratos/cachorro-quente.jpg', false, true),
  ('Sandes Mista', 'Pão fresco recheado com queijo e fiambre.', 2000, 'Pequeno-Almoço & Lanches', '/images/pratos/sandes-mista.jpg', false, true),
  ('Omelete Simples', 'Omelete leve e dourada preparada com ovos frescos.', 2000, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Tosta de Queijo', 'Pão torrado crocante com queijo derretido na chapa.', 2000, 'Pequeno-Almoço & Lanches', '/images/pratos/tosta.jpg', false, true),
  ('Omelete Vegetariano', 'Omelete leve recheada com legumes frescos salteados.', 1700, 'Pequeno-Almoço & Lanches', '/images/pratos/omelete.jpg', false, true),
  ('Sandes de Ovo', 'Pão fresco recheado com ovo preparado na hora.', 1100, 'Pequeno-Almoço & Lanches', '/images/pratos/sandes-mista.jpg', false, true),

  -- CHÁ & CAFÉ
  ('Expresso', 'Café expresso encorpado e aromático tirado na hora.', 900, 'Chá & Café', '/images/pratos/cafe.jpg', false, true),
  ('Chá Natural', 'Infusão quente de ervas ou especiarias naturais frescas.', 900, 'Chá & Café', '/images/pratos/cha-gengibre.jpg', false, true),
  ('Descafeinado', 'Café descafeinado suave e aromático tirado na hora.', 700, 'Chá & Café', '/images/pratos/cafe.jpg', false, true),
  ('Chá em Pacote', 'Chá quente clássico preparado na hora.', 700, 'Chá & Café', '/images/pratos/cha-limao.jpg', false, true),

  -- FINOS
  ('Lambreta 200ml', 'Fino bem gelado tirado à pressão (200ml).', 600, 'Finos', '/images/bebidas/bebida-fino-200ml.jpg', false, true),
  ('Copo Pequeno 330ml', 'Fino gelado cremoso servido em copo de 330ml.', 800, 'Finos', '/images/bebidas/bebida-fino-330ml.jpg', false, true),
  ('Copo Médio 450ml', 'Fino tirado à pressão em copo médio de 450ml.', 1300, 'Finos', '/images/bebidas/bebida-fino-450ml.jpg', false, true),
  ('Caneca 500ml', 'Caneca gelada de cerveja à pressão (500ml).', 1500, 'Finos', '/images/bebidas/bebida-fino-500ml.jpg', false, true),
  ('Copo Grande 800ml', 'Copo grande de fino super gelado (800ml).', 2000, 'Finos', '/images/bebidas/bebida-fino-800ml.jpg', false, true),

  -- CERVEJAS & CIDRAS
  ('Eka', 'Cerveja Eka servida bem gelada.', 600, 'Cervejas & Cidras', '/images/bebidas/bebida-eka.jpg', false, true),
  ('Cuca', 'Cerveja angolana Cuca servida bem gelada.', 600, 'Cervejas & Cidras', '/images/bebidas/bebida-cuca.jpg', false, true),
  ('N''gola', 'Cerveja tradicional N''gola bem gelada.', 600, 'Cervejas & Cidras', '/images/bebidas/bebida-ngola.jpg', false, true),
  ('Doppel', 'Cerveja preta encorpada Doppel bem fresca.', 600, 'Cervejas & Cidras', '/images/bebidas/bebida-doppel.jpg', false, true),
  ('Heineken Nacional', 'Cerveja Heineken Nacional bem gelada.', 800, 'Cervejas & Cidras', '/images/bebidas/bebida-heineken-nacional.jpg', false, true),
  ('Pedras', 'Água mineral natural com gás Pedras bem fresca.', 2000, 'Cervejas & Cidras', '/images/bebidas/bebida-pedras.jpg', false, true),
  ('Heineken Importada', 'Cerveja Heineken Importada em garrafa bem gelada.', 2500, 'Cervejas & Cidras', '/images/bebidas/bebida-heineken-importada.jpg', false, true),
  ('Hunter Gold', 'Cidra refrescante Hunter''s Gold servida bem gelada.', 2500, 'Cervejas & Cidras', '/images/bebidas/bebida-hunter-gold.jpg', false, true),
  ('Corona', 'Cerveja Corona Extra servida gelada com rodela de limão.', 2500, 'Cervejas & Cidras', '/images/bebidas/bebida-corona.jpg', false, true),
  ('Stella Artois', 'Cerveja belga premium Stella Artois bem gelada.', 2500, 'Cervejas & Cidras', '/images/bebidas/bebida-stella-artois.jpg', false, true),
  ('Carling (Black Label)', 'Cerveja Carling Black Label servida bem gelada.', 2500, 'Cervejas & Cidras', '/images/bebidas/bebida-carling.jpg', false, true),
  ('Savana', 'Cidra premium Savana Dry bem fresca com limão.', 3000, 'Cervejas & Cidras', '/images/bebidas/bebida-savana.jpg', false, true),

  -- BEBIDAS EM LATA
  ('Sumol', 'Refrigerante Sumol em lata bem fresco.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-sumol.jpg', false, true),
  ('Compal', 'Sumo néctar Compal em lata bem fresco.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-compal.jpg', false, true),
  ('Pepsi', 'Refrigerante Pepsi em lata bem gelado.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-pepsi.jpg', false, true),
  ('XXL', 'Bebida energética XXL em lata bem gelada.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-xxl.jpg', false, true),
  ('Coca-Cola', 'Refrigerante Coca-Cola em lata bem gelado.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-cocacola.jpg', false, true),
  ('Sprite', 'Refrigerante Sprite lima-limão em lata bem fresco.', 1200, 'Bebidas em Lata', '/images/bebidas/bebida-sprite.jpg', false, true),
  ('Smirnoff', 'Smirnoff Ice em lata bem gelada.', 1500, 'Bebidas em Lata', '/images/bebidas/bebida-smirnoff-ice.jpg', false, true),
  ('Schweppes', 'Água tónica / refrigerante Schweppes em lata bem gelado.', 1600, 'Bebidas em Lata', '/images/bebidas/bebida-schweppes.jpg', false, true),
  ('Reboost Spike', 'Energético Reboost Spike em lata bem gelado.', 2100, 'Bebidas em Lata', '/images/bebidas/bebida-reboost-spike.jpg', false, true),
  ('Reboost Preta', 'Energético Reboost Preta em lata bem gelado.', 2100, 'Bebidas em Lata', '/images/bebidas/bebida-reboost-preta.jpg', false, true),
  ('Flying Fish', 'Cerveja aromatizada Flying Fish em lata bem gelada.', 2500, 'Bebidas em Lata', '/images/bebidas/bebida-flying-fish.jpg', false, true),
  ('Belgravia (Gin e Tonic)', 'Cocktail pronto Belgravia Gin & Tonic em lata bem fresco.', 3000, 'Bebidas em Lata', '/images/bebidas/bebida-belgravia.jpg', false, true),

  -- WHISKYS & ESPIRITUOSAS
  ('Black Label (Dose)', 'Whisky escocês Johnnie Walker Black Label (dose).', 6000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-black-label-dose.jpg', false, true),
  ('Black Label (Garrafa)', 'Garrafa de Whisky Johnnie Walker Black Label para mesa.', 85000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-black-label-garrafa.jpg', false, true),
  ('Chivas Regal (Dose)', 'Whisky escocês Chivas Regal servido com gelo (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-chivas-regal-dose.jpg', false, true),
  ('Chivas Regal (Garrafa)', 'Garrafa de Whisky Chivas Regal para mesa.', 70000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-chivas-regal-garrafa.jpg', false, true),
  ('Jägermeister (Dose)', 'Licor alemão de ervas Jägermeister bem gelado (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-jagermeister-dose.jpg', false, true),
  ('Jägermeister (Garrafa)', 'Garrafa de Jägermeister servida bem gelada para mesa.', 73000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-jagermeister-garrafa.jpg', false, true),
  ('Jameson (Dose)', 'Whisky irlandês Jameson suave servido com gelo (dose).', 3000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-jameson-dose.jpg', false, true),
  ('Jameson (Garrafa)', 'Garrafa de Whisky irlandês Jameson para mesa.', 45000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-jameson-garrafa.jpg', false, true),
  ('Beirão (Licor) — Dose', 'Clássico Licor Beirão servido com gelo e limão (dose).', 3000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-beirao-dose.jpg', false, true),
  ('Beirão (Licor) — Garrafa', 'Garrafa de Licor Beirão para mesa.', 40000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-beirao-garrafa.jpg', false, true),
  ('Amarula (Dose)', 'Licor cremoso africano Amarula servido com gelo (dose).', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-amarula-dose.jpg', false, true),
  ('Amarula (Garrafa)', 'Garrafa de licor cremoso Amarula para mesa.', 35000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-amarula-garrafa.jpg', false, true),
  ('Cinzano (Dose)', 'Vermute italiano Cinzano servido fresco com gelo (dose).', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-cinzano-dose.jpg', false, true),
  ('Cinzano (Garrafa)', 'Garrafa de Cinzano para mesa.', 35000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-cinzano-garrafa.jpg', false, true),
  ('Gordon''s Gin Tradicional (Dose)', 'Gin Gordon''s London Dry servido com gelo e limão (dose).', 2000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-gordons-tradicional-dose.jpg', false, true),
  ('Gordon''s Gin Tradicional (Garrafa)', 'Garrafa de Gin Gordon''s Tradicional para mesa.', 28000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-gordons-tradicional-garrafa.jpg', false, true),
  ('Gordon''s Pink (Dose)', 'Gin Gordon''s Pink de frutos vermelhos com gelo (dose).', 2000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-gordons-pink-dose.jpg', false, true),
  ('Gordon''s Pink (Garrafa)', 'Garrafa de Gin Gordon''s Pink para mesa.', 28000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-gordons-pink-garrafa.jpg', false, true),
  ('Hennessy (Dose)', 'Cognac francês Hennessy servido em copo balão (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-hennessy.jpg', false, true),
  ('Glenfiddich (Dose)', 'Single Malt Scotch Whisky Glenfiddich (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-glenfiddich.jpg', false, true),
  ('Glenmorangie (Dose)', 'Single Malt Scotch Whisky Glenmorangie (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-glenmorangie.jpg', false, true),
  ('Marco Selado (Dose)', 'Aguardente / destilado selecionado Marco Selado (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-marco-selado.jpg', false, true),
  ('Bacardí (Dose)', 'Rum Bacardí servido com gelo e lima (dose).', 5000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-bacardi.jpg', false, true),
  ('Absolut Vodka (Dose)', 'Vodka sueca Absolut servida bem gelada (dose).', 3500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-absolut.jpg', false, true),
  ('1920 (Dose)', 'Aguardente tradicional 1920 servida em dose.', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-1920.jpg', false, true),
  ('Malibu (Dose)', 'Rum caribenho com coco natural Malibu servido com gelo (dose).', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-malibu.jpg', false, true),
  ('Martini (Dose)', 'Vermute Martini servido bem fresco com gelo e azeitona ou limão (dose).', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-martini.jpg', false, true),
  ('Red Label (Dose)', 'Whisky escocês Johnnie Walker Red Label (dose).', 2500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-red-label.jpg', false, true),
  ('Constantino (Dose)', 'Brandy tradicional Constantino (dose).', 2000, 'Whiskys & Espirituosas', '/images/bebidas/bebida-constantino.jpg', false, true),
  ('Vodka (Branca, Preta ou Chocolate)', 'Dose de vodka à escolha: Branca, Preta ou Chocolate (indique nas observações).', 1500, 'Whiskys & Espirituosas', '/images/bebidas/bebida-vodka-sabores.jpg', false, true),
  ('Ballantine''s', 'Whisky Ballantine''s — defina o preço no painel administrativo para ativar.', 0, 'Whiskys & Espirituosas', '/images/bebidas/bebida-ballantines.jpg', false, false),
  ('Beevok', 'Espirituosa Beevok — defina o preço no painel administrativo para ativar.', 0, 'Whiskys & Espirituosas', '/images/bebidas/bebida-beevok.jpg', false, false),
  ('J&B', 'Whisky J&B — defina o preço no painel administrativo para ativar.', 0, 'Whiskys & Espirituosas', '/images/bebidas/bebida-jb.jpg', false, false),
  ('Passport', 'Whisky Passport — defina o preço no painel administrativo para ativar.', 0, 'Whiskys & Espirituosas', '/images/bebidas/bebida-passport.jpg', false, false),

  -- VINHOS & ESPUMANTES
  ('Silk & Spice (Garrafa)', 'Vinho tinto português Silk & Spice intenso e aromático (garrafa).', 24000, 'Vinhos & Espumantes', '/images/bebidas/bebida-silk-spice.jpg', false, true),
  ('Papa Figo (Garrafa)', 'Vinho tinto Papa Figos do Douro encorpado e elegante (garrafa).', 24000, 'Vinhos & Espumantes', '/images/bebidas/bebida-papa-figos.jpg', false, true),
  ('Mariana (Garrafa)', 'Vinho alentejano Mariana equilibrado e frutado (garrafa).', 20000, 'Vinhos & Espumantes', '/images/bebidas/bebida-mariana.jpg', false, true),
  ('Moscato Espumante (Garrafa)', 'Espumante Moscato doce e refrescante servido bem gelado (garrafa).', 20000, 'Vinhos & Espumantes', '/images/bebidas/bebida-moscato.jpg', false, true),
  ('Marquês de Borba (Garrafa)', 'Vinho alentejano clássico Marquês de Borba (garrafa).', 19000, 'Vinhos & Espumantes', '/images/bebidas/bebida-marques-borba.jpg', false, true),
  ('Gazela (Garrafa)', 'Vinho Verde Gazela leve, fresco e ligeiramente frisante (garrafa).', 13000, 'Vinhos & Espumantes', '/images/bebidas/bebida-gazela.jpg', false, true),
  ('Street (Garrafa)', 'Vinho Street servido na temperatura ideal (garrafa).', 13000, 'Vinhos & Espumantes', '/images/bebidas/bebida-street-vinho.jpg', false, true),
  ('Porta da Tapada (Garrafa)', 'Vinho tinto Porta da Tapada macio e harmonioso (garrafa).', 12000, 'Vinhos & Espumantes', '/images/bebidas/bebida-porta-tapada.jpg', false, true),
  ('Folha Larga (Garrafa)', 'Vinho Folha Larga ideal para acompanhar carnes na brasa (garrafa).', 12000, 'Vinhos & Espumantes', '/images/bebidas/bebida-folha-larga.jpg', false, true),
  ('J.C. Espumante (Garrafa)', 'Espumante J.C. — defina o preço no painel administrativo para ativar.', 0, 'Vinhos & Espumantes', '/images/bebidas/bebida-jc-espumante.jpg', false, false),
  ('Nederburg (Garrafa)', 'Vinho sul-africano Nederburg — defina o preço no painel administrativo para ativar.', 0, 'Vinhos & Espumantes', '/images/bebidas/bebida-nederburg.jpg', false, false);
  end if;
end $$;
