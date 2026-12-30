/* Violão 3D CCB — gancho do Pro preparado, SEM trava por enquanto:
 * preço e divisão grátis/Pro serão decididos por W depois, como nos
 * outros aplicativos novos da linha 3D. Nada é bloqueado. */
(function (G) {
  'use strict';
  const DHPro = {
    isPro: () => true,
    isFreeMode: () => true,
    guard: () => true,
    refresh: () => {},
    price: null,
    productId: 'pro_modos'
  };
  G.DHPro = DHPro;
})(typeof window !== 'undefined' ? window : globalThis);
