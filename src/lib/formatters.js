/**
 * Utilitários de formatação, categorias e identidade do AST'LABRASA DO GRILL
 */

export const RESTAURANT_INFO = {
  name: "AST'LABRASA",
  fullName: "AST'LABRASA DO GRILL",
  shortName: "AST'LABRASA",
  subtitle: 'DO GRILL',
  tagline: 'Grelhados na Brasa • Petiscos • Pizzas • Bar',
  location: 'Reservas & Atendimento Presencial',
  hours: 'Faça a sua Reserva: 922-871-100',
  phoneDisplay: '+244 922 871 100',
  reservationNumber: '922-871-100',
  whatsappNumber: '244922871100',
  socialHandle: '@AstLabrasaDoGrill',
  logoDark: '/images/logo-astlabrasa-dark.png',
  logoLight: '/images/logo-astlabrasa-light.png',
  logoIcon: '/images/logo-astlabrasa-icon.png',
};

export const MENU_CATEGORIES = [
  'Carnes de Vaca',
  'Carnes Suínas',
  'Aves',
  'Mariscos & Peixes',
  'Pizzas',
  'Petiscos',
  'Entradas',
  'Pequeno-Almoço & Lanches',
  'Chá & Café',
  'Finos',
  'Cervejas & Cidras',
  'Bebidas em Lata',
  'Whiskys & Espirituosas',
  'Vinhos & Espumantes',
];

/**
 * Formata um valor numérico em Kwanzas (Angola)
 * Ex: 1500 -> "1.500,00 KZ"
 */
export function formatKwanza(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return '0,00 KZ';

  const fixed = num.toFixed(2);
  const [integerPart, decimalPart] = fixed.split('.');
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${formattedInteger},${decimalPart} KZ`;
}

/**
 * Gera um link de WhatsApp pré-preenchido para reservas ou encomendas
 */
export function getWhatsAppUrl(itemName = null, itemPrice = null) {
  const base = `https://wa.me/${RESTAURANT_INFO.whatsappNumber}`;
  const message = itemName
    ? `Olá AST'LABRASA DO GRILL! Gostaria de pedir: ${itemName} (${formatKwanza(itemPrice)}).`
    : "Olá AST'LABRASA DO GRILL! Gostaria de fazer uma reserva a partir do Menu Digital.";

  return `${base}?text=${encodeURIComponent(message)}`;
}
