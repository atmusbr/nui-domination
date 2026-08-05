import { reactive } from "vue";

/**
 * Estado reativo do painel de administração (Zonas/Ao Vivo). Singleton
 * simples (mesmo padrão de theme.js/notifications.js) — sem Pinia. AdminPanel.vue
 * escreve aqui a partir dos eventos NUI; as telas (ZonesScreen/LiveScreen) leem
 * e mutam diretamente.
 */
export const admin = reactive({
  isOpen: false,
  screen: "zones", // 'zones' | 'live'
  zones: [],
  settings: {
    PointSeconds: 20,
    DominationGoal: 1000,
    VehicleDelete: false,
    MaxPresenceMultiplier: 3,
    PresenceMultiplier: 0.25,
    PointsKillFeed: 5,
  },
  live: {}, // { [Id]: { Scoreboard, ActiveCount } }
  pendingZoneForm: null,
  // Contador (não booleano) pra suportar dialogs aninhados: só permite o
  // Escape do AdminPanel fechar o painel quando nenhum dialog filho está aberto.
  openDialogs: 0,
});

export function pushDialog() {
  admin.openDialogs++;
}

export function popDialog() {
  admin.openDialogs = Math.max(0, admin.openDialogs - 1);
}

export function upsertZone(zone, merge = false) {
  const index = admin.zones.findIndex((item) => item.Id === zone.Id);
  if (index >= 0) {
    admin.zones.splice(
      index,
      1,
      merge ? { ...admin.zones[index], ...zone } : zone,
    );
  } else {
    admin.zones.push(zone);
  }
  admin.zones.sort((a, b) => a.Id - b.Id);
}

export function removeZoneLocal(id) {
  admin.zones = admin.zones.filter((zone) => zone.Id !== id);
  delete admin.live[id];
}

/**
 * O server manda `live` como ARRAY (`[{Id, Scoreboard, ActiveCount}, ...]`), de propósito — uma
 * tabela Lua indexada só pelo Id numérico (ex.: só a zona #1 ativa) serializa como array JSON, não
 * objeto, então um objeto indexado por Id quebraria de forma imprevisível dependendo de quais ids
 * estivessem ativos. Aqui, no limite entre NUI e o resto do app, convertemos pra objeto `{[Id]:
 * entry}` — mais prático pra lookup em `admin.live[zone.Id]` no resto do painel.
 */
export function setLive(entries) {
  admin.live = Object.fromEntries((entries || []).map((entry) => [entry.Id, entry]));
}
