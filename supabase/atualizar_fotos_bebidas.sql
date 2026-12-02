-- ============================================================================
-- AST'LABRASA DO GRILL — ATUALIZAÇÃO DE FOTOS DE BEBIDAS E TAMANHOS
-- Script seguro e não-destrutivo: atualiza APENAS o campo `imagem_url`
-- preservando preços, disponibilidade e quaisquer itens novos já cadastrados.
-- Execute no SQL Editor do Supabase (projeto astlabrasa-menu).
-- ============================================================================

begin;

update public.menu_items set imagem_url = '/images/pratos/t-bone-individual.jpg' where nome = 'T-Bone à Nossa Moda (Individual)';
update public.menu_items set imagem_url = '/images/pratos/t-bone-grande.jpg' where nome = 'T-Bone à Nossa Moda (Grande)';
update public.menu_items set imagem_url = '/images/pratos/t-bone-individual.jpg' where nome = 'T-Bone Grelhado (Individual)';
update public.menu_items set imagem_url = '/images/pratos/t-bone-grande.jpg' where nome = 'T-Bone Grelhado (Grande)';
update public.menu_items set imagem_url = '/images/pratos/frango-quarto.jpg' where nome = 'Um Quarto de Frango';
update public.menu_items set imagem_url = '/images/pratos/frango-meio.jpg' where nome = 'Meio Frango';
update public.menu_items set imagem_url = '/images/pratos/frango-inteiro.jpg' where nome = 'Frango Inteiro';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-pequena.jpg' where nome = 'Pizza Ast''Labrasa (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-grande.jpg' where nome = 'Pizza Ast''Labrasa (Grande)';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-pequena.jpg' where nome = 'Pizza Meat Lovers (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-grande.jpg' where nome = 'Pizza Meat Lovers (Grande)';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-pequena.jpg' where nome = 'Pizza Mexicana (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-carnes-grande.jpg' where nome = 'Pizza Mexicana (Grande)';
update public.menu_items set imagem_url = '/images/pratos/pizza-margarida-pequena.jpg' where nome = 'Pizza Margarida (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-margarida-grande.jpg' where nome = 'Pizza Margarida (Grande)';
update public.menu_items set imagem_url = '/images/pratos/pizza-vegetariana-pequena.jpg' where nome = 'Pizza Vegetariana (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-vegetariana-grande.jpg' where nome = 'Pizza Vegetariana (Grande)';
update public.menu_items set imagem_url = '/images/pratos/pizza-frango-pequena.jpg' where nome = 'Pizza Frango (Pequena)';
update public.menu_items set imagem_url = '/images/pratos/pizza-frango-grande.jpg' where nome = 'Pizza Frango (Grande)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-fino-200ml.jpg' where nome = 'Lambreta 200ml';
update public.menu_items set imagem_url = '/images/bebidas/bebida-fino-330ml.jpg' where nome = 'Copo Pequeno 330ml';
update public.menu_items set imagem_url = '/images/bebidas/bebida-fino-450ml.jpg' where nome = 'Copo Médio 450ml';
update public.menu_items set imagem_url = '/images/bebidas/bebida-fino-500ml.jpg' where nome = 'Caneca 500ml';
update public.menu_items set imagem_url = '/images/bebidas/bebida-fino-800ml.jpg' where nome = 'Copo Grande 800ml';
update public.menu_items set imagem_url = '/images/bebidas/bebida-eka.jpg' where nome = 'Eka';
update public.menu_items set imagem_url = '/images/bebidas/bebida-cuca.jpg' where nome = 'Cuca';
update public.menu_items set imagem_url = '/images/bebidas/bebida-ngola.jpg' where nome = 'N''gola';
update public.menu_items set imagem_url = '/images/bebidas/bebida-doppel.jpg' where nome = 'Doppel';
update public.menu_items set imagem_url = '/images/bebidas/bebida-heineken-nacional.jpg' where nome = 'Heineken Nacional';
update public.menu_items set imagem_url = '/images/bebidas/bebida-pedras.jpg' where nome = 'Pedras';
update public.menu_items set imagem_url = '/images/bebidas/bebida-heineken-importada.jpg' where nome = 'Heineken Importada';
update public.menu_items set imagem_url = '/images/bebidas/bebida-hunter-gold.jpg' where nome = 'Hunter Gold';
update public.menu_items set imagem_url = '/images/bebidas/bebida-corona.jpg' where nome = 'Corona';
update public.menu_items set imagem_url = '/images/bebidas/bebida-stella-artois.jpg' where nome = 'Stella Artois';
update public.menu_items set imagem_url = '/images/bebidas/bebida-carling.jpg' where nome = 'Carling (Black Label)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-savana.jpg' where nome = 'Savana';
update public.menu_items set imagem_url = '/images/bebidas/bebida-sumol.jpg' where nome = 'Sumol';
update public.menu_items set imagem_url = '/images/bebidas/bebida-compal.jpg' where nome = 'Compal';
update public.menu_items set imagem_url = '/images/bebidas/bebida-pepsi.jpg' where nome = 'Pepsi';
update public.menu_items set imagem_url = '/images/bebidas/bebida-xxl.jpg' where nome = 'XXL';
update public.menu_items set imagem_url = '/images/bebidas/bebida-cocacola.jpg' where nome = 'Coca-Cola';
update public.menu_items set imagem_url = '/images/bebidas/bebida-sprite.jpg' where nome = 'Sprite';
update public.menu_items set imagem_url = '/images/bebidas/bebida-smirnoff-ice.jpg' where nome = 'Smirnoff';
update public.menu_items set imagem_url = '/images/bebidas/bebida-schweppes.jpg' where nome = 'Schweppes';
update public.menu_items set imagem_url = '/images/bebidas/bebida-reboost-spike.jpg' where nome = 'Reboost Spike';
update public.menu_items set imagem_url = '/images/bebidas/bebida-reboost-preta.jpg' where nome = 'Reboost Preta';
update public.menu_items set imagem_url = '/images/bebidas/bebida-flying-fish.jpg' where nome = 'Flying Fish';
update public.menu_items set imagem_url = '/images/bebidas/bebida-belgravia.jpg' where nome = 'Belgravia (Gin e Tonic)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-black-label-dose.jpg' where nome = 'Black Label (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-black-label-garrafa.jpg' where nome = 'Black Label (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-chivas-regal-dose.jpg' where nome = 'Chivas Regal (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-chivas-regal-garrafa.jpg' where nome = 'Chivas Regal (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jagermeister-dose.jpg' where nome = 'Jägermeister (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jagermeister-garrafa.jpg' where nome = 'Jägermeister (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jameson-dose.jpg' where nome = 'Jameson (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jameson-garrafa.jpg' where nome = 'Jameson (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-beirao-dose.jpg' where nome = 'Beirão (Licor) — Dose';
update public.menu_items set imagem_url = '/images/bebidas/bebida-beirao-garrafa.jpg' where nome = 'Beirão (Licor) — Garrafa';
update public.menu_items set imagem_url = '/images/bebidas/bebida-amarula-dose.jpg' where nome = 'Amarula (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-amarula-garrafa.jpg' where nome = 'Amarula (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-cinzano-dose.jpg' where nome = 'Cinzano (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-cinzano-garrafa.jpg' where nome = 'Cinzano (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-gordons-tradicional-dose.jpg' where nome = 'Gordon''s Gin Tradicional (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-gordons-tradicional-garrafa.jpg' where nome = 'Gordon''s Gin Tradicional (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-gordons-pink-dose.jpg' where nome = 'Gordon''s Pink (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-gordons-pink-garrafa.jpg' where nome = 'Gordon''s Pink (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-hennessy.jpg' where nome = 'Hennessy (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-glenfiddich.jpg' where nome = 'Glenfiddich (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-glenmorangie.jpg' where nome = 'Glenmorangie (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-marco-selado.jpg' where nome = 'Marco Selado (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-bacardi.jpg' where nome = 'Bacardí (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-absolut.jpg' where nome = 'Absolut Vodka (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-1920.jpg' where nome = '1920 (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-malibu.jpg' where nome = 'Malibu (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-martini.jpg' where nome = 'Martini (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-red-label.jpg' where nome = 'Red Label (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-constantino.jpg' where nome = 'Constantino (Dose)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-vodka-sabores.jpg' where nome = 'Vodka (Branca, Preta ou Chocolate)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-ballantines.jpg' where nome = 'Ballantine''s';
update public.menu_items set imagem_url = '/images/bebidas/bebida-beevok.jpg' where nome = 'Beevok';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jb.jpg' where nome = 'J&B';
update public.menu_items set imagem_url = '/images/bebidas/bebida-passport.jpg' where nome = 'Passport';
update public.menu_items set imagem_url = '/images/bebidas/bebida-silk-spice.jpg' where nome = 'Silk & Spice (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-papa-figos.jpg' where nome = 'Papa Figo (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-mariana.jpg' where nome = 'Mariana (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-moscato.jpg' where nome = 'Moscato Espumante (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-marques-borba.jpg' where nome = 'Marquês de Borba (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-gazela.jpg' where nome = 'Gazela (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-street-vinho.jpg' where nome = 'Street (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-porta-tapada.jpg' where nome = 'Porta da Tapada (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-folha-larga.jpg' where nome = 'Folha Larga (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-jc-espumante.jpg' where nome = 'J.C. Espumante (Garrafa)';
update public.menu_items set imagem_url = '/images/bebidas/bebida-nederburg.jpg' where nome = 'Nederburg (Garrafa)';

commit;

-- Verificação rápida: quantos itens já usam as novas fotos oficiais
select count(*) as total_bebidas_atualizadas from public.menu_items where imagem_url like '/images/bebidas/%';
