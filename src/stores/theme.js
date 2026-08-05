import { ref } from "vue";

/**
 * Estado reativo de tema, compartilhado por toda a aplicação. Preenchido por
 * `registerTheme` (cores dinâmicas, escala de cinza) e por `groups` (lido
 * direto de vRP.Theme.groups) — usado pelo Dropdown de Permissão da zona.
 */
export const theme = ref({
  grayscale: false,
  groups: {},
});
