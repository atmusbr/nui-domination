/**
 * Mock do ambiente NUI/FiveM usado exclusivamente no navegador durante o dev.
 * Simula callbacks fetchNui, mensagens SendNUIMessage e o estado do server
 * (Zones/Settings/Dominations) — não há fluxo de jogador nesse resource, só
 * o painel admin (Zonas/Ao Vivo), então o mock cobre só isso.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {

  const notifyResult = (success, message, result = success) => {
    if (message) {
      window.postMessage({
        Action: "Notify",
        Payload: { Title: success ? "Sucesso" : "Atenção", Message: message, Type: success ? "verde" : "amarelo" },
      }, "*");
    }

    return result;
  };

  const RESOURCE = "domination";
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  // Grupos genéricos (Groups do vRP) + os 3 grupos de serviço territorial já
  // usados pelas zonas seed abaixo — mesmo espírito do mock de doors/crafting.
  const groups = {
    Admin: { Name: "Administração" },
    Police: { Name: "Polícia" },
    Mechanic: { Name: "Mecânicos" },
    Ballas: { Name: "Ballas" },
    Vagos: { Name: "Vagos" },
    Families: { Name: "Families" },
    Porto: { Name: "Porto" },
    CayoPerico: { Name: "Cayo Perico" },
    Fabrica: { Name: "Fábrica" },
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const send = (Action, Payload) => window.postMessage({ Action, Payload }, "*");

  let nextId = 4;
  let zones = [
    {
      Id: 1,
      Name: "Porto",
      Permission: "Porto",
      PolyWeight: 50,
      PolyDisplay: true,
      SurvivalDistance: 500,
      Blip: { x: 520.07, y: -3123.9, z: 6.72 },
      ScheduleEnabled: true,
      ExecuteHour: 21,
      ExecuteMinute: 0,
      ExecuteWeek: "Saturday",
      Poly: [
        { x: 468.53, y: -3389.22, z: 5.07 },
        { x: 509.98, y: -3389.4, z: 5.07 },
        { x: 510.56, y: -3129.03, z: 5.07 },
        { x: 544.24, y: -3128.99, z: 5.07 },
        { x: 585.86, y: -3129.01, z: 5.07 },
        { x: 620.96, y: -3045.5, z: 5.07 },
        { x: 441.58, y: -3046.32, z: 5.07 },
        { x: 458.5, y: -3245.7, z: 5.45 },
        { x: 467.61, y: -3386.96, z: 5.07 },
      ],
    },
    {
      Id: 2,
      Name: "CayoPerico",
      Permission: "CayoPerico",
      PolyWeight: 50,
      PolyDisplay: true,
      SurvivalDistance: 500,
      Blip: { x: 4931.69, y: -5109.86, z: 2.54 },
      ScheduleEnabled: true,
      ExecuteHour: 21,
      ExecuteMinute: 0,
      ExecuteWeek: "Thursday",
      Poly: [
        { x: 4931.69, y: -5109.86, z: 1.54 },
        { x: 4966.55, y: -5061.42, z: 0.84 },
        { x: 5026.46, y: -5057.05, z: 1.17 },
        { x: 5088.8, y: -5139.31, z: 1.21 },
        { x: 5100.94, y: -5255.51, z: 0.68 },
        { x: 5028.85, y: -5195.94, z: 1.68 },
        { x: 4952.11, y: -5154.54, z: 1.43 },
      ],
    },
    {
      Id: 3,
      Name: "Fábrica",
      Permission: "Fabrica",
      PolyWeight: 50,
      PolyDisplay: true,
      SurvivalDistance: 500,
      Blip: { x: 2724.23, y: 1550.29, z: 33.04 },
      ScheduleEnabled: true,
      ExecuteHour: 21,
      ExecuteMinute: 0,
      ExecuteWeek: "Tuesday",
      Poly: [
        { x: 2650.65, y: 1725.14, z: 23.48 },
        { x: 2651.66, y: 1325.48, z: 24.07 },
        { x: 2767.52, y: 1323.28, z: 23.3 },
        { x: 2844.65, y: 1729.71, z: 23.42 },
      ],
    },
  ];

  const settings = {
    PointSeconds: 20,
    DominationGoal: 1000,
    VehicleDelete: false,
    MaxPresenceMultiplier: 3,
    PresenceMultiplier: 0.25,
    PointsKillFeed: 5,
  };

  // Estado de disputas ativas — { [Id]: { Scoreboard, ActiveCount } }, formato conveniente pra
  // mutação aqui no mock. A zona "Porto" já nasce com uma disputa em andamento, pra Ao Vivo ter
  // algo pra mostrar sem precisar chamar nui.startZone() antes.
  let live = {
    1: { Scoreboard: { Ballas: 640, Vagos: 410, Families: 120 }, ActiveCount: 7 },
  };
  // No fio (send/callback) sempre vira ARRAY com Id explícito por entrada — igual ao server real
  // (server/core.lua LiveSnapshot): uma tabela Lua indexada só pelo Id numérico serializa como
  // array ou objeto dependendo de quais ids estão presentes, então o contrato usa sempre array.
  const liveArray = () =>
    Object.entries(live).map(([id, dom]) => ({ Id: Number(id), ...clone(dom) }));

  const adminPayload = (Form) => ({
    Zones: clone(zones),
    Settings: clone(settings),
    ...(Form ? { Form: clone(Form) } : {}),
  });

  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => RESOURCE;
  }

  const realFetch = window.fetch.bind(window);
  let themeCache = null;

  const getTheme = async () => {
    if (!themeCache) {
      try {
        const response = await realFetch(THEME_URL);
        themeCache = await response.json();
      } catch (error) {
        console.warn("[mock] Falha ao buscar o tema; usando defaults.", error);
        themeCache = { main: "#5865f2", mainText: "#ffffff" };
      }
    }
    return { ...themeCache, groups };
  };

  const callbacks = {
    Theme: getTheme,

    AdminClose: () => {
      console.log("[mock] AdminClose");
      return true;
    },

    SaveZone: (body) => {
      const name = (body.Name || "").trim();
      if (!name) return notifyResult(false, "Informe um nome para a zona.");
      if (!body.Permission)
        return notifyResult(false, "Selecione a permissão/grupo de recompensa da zona.");
      if (!body.Poly || body.Poly.length < 3)
        return notifyResult(false, "O polígono precisa de pelo menos 3 pontos.");

      const current = body.Id ? zones.find((zone) => zone.Id === body.Id) : null;
      // Blip não é mais enviado pelo form — sempre o centro (média aritmética
      // dos vértices) do polígono, igual ao server real.
      const centroid = body.Poly.reduce(
        (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y, z: acc.z + point.z }),
        { x: 0, y: 0, z: 0 },
      );
      const count = body.Poly.length;
      const saved = {
        Id: current ? current.Id : nextId++,
        Name: name,
        Permission: body.Permission,
        PolyWeight: Number(body.PolyWeight) || 50,
        PolyDisplay: Boolean(body.PolyDisplay),
        SurvivalDistance: Number(body.SurvivalDistance) || 500,
        Blip: { x: centroid.x / count, y: centroid.y / count, z: centroid.z / count },
        Poly: clone(body.Poly),
        ScheduleEnabled: Boolean(body.ScheduleEnabled),
        ExecuteHour: body.ScheduleEnabled ? Number(body.ExecuteHour) : null,
        ExecuteMinute: body.ScheduleEnabled ? Number(body.ExecuteMinute) : null,
        ExecuteWeek: body.ScheduleEnabled ? body.ExecuteWeek : null,
      };

      const index = zones.findIndex((zone) => zone.Id === saved.Id);
      if (index >= 0) zones.splice(index, 1, saved);
      else zones.push(saved);
      zones.sort((a, b) => a.Id - b.Id);

      return notifyResult(true, current ? "Zona atualizada." : "Zona criada.", clone(saved));
    },

    DeleteZone: ({ Id }) => {
      if (live[Id]) return notifyResult(false, "Finalize a disputa ativa antes de excluir a zona.");
      zones = zones.filter((zone) => zone.Id !== Id);
      return true;
    },

    GoToZone: ({ Id }) => {
      const zone = zones.find((item) => item.Id === Id);
      if (!zone) return false;
      console.log(`[mock] Teleporte simulado para a zona #${Id}.`);
      return { ...clone(zone.Blip), Heading: 0 };
    },

    SelectZonePoly: (body) => {
      const form = clone(body);
      form.Poly = form.Poly || [];
      const base = form.Poly[0] || { x: 0, y: 0, z: 30 };
      const captured = Math.floor(Math.random() * 3) + 3; // 3-5 pontos novos
      for (let i = 0; i < captured; i++) {
        const angle = (i / captured) * Math.PI * 2;
        form.Poly.push({
          x: base.x + Math.cos(angle) * 40,
          y: base.y + Math.sin(angle) * 40,
          z: base.z,
        });
      }
      setTimeout(() => send("AdminClose"), 10);
      setTimeout(() => send("AdminOpen", adminPayload(form)), 400);
      return true;
    },

    SaveSettings: (body) => {
      const pointSeconds = Number(body.PointSeconds);
      const dominationGoal = Number(body.DominationGoal);
      const maxPresenceMultiplier = Number(body.MaxPresenceMultiplier);
      const presenceMultiplier = Number(body.PresenceMultiplier);
      const pointsKillFeed = Number(body.PointsKillFeed);

      if (!pointSeconds || pointSeconds < 1)
        return notifyResult(false, "Informe um intervalo de pontuação válido.");
      if (!dominationGoal || dominationGoal < 1)
        return notifyResult(false, "Informe uma meta de pontos válida.");
      if (!maxPresenceMultiplier || maxPresenceMultiplier < 1)
        return notifyResult(false, "Informe um multiplicador máximo de presença válido.");
      if (Number.isNaN(presenceMultiplier) || presenceMultiplier < 0)
        return notifyResult(false, "Informe um multiplicador de presença válido.");
      if (Number.isNaN(pointsKillFeed) || pointsKillFeed < 0)
        return notifyResult(false, "Informe uma pontuação de kill-feed válida.");

      Object.assign(settings, {
        PointSeconds: pointSeconds,
        DominationGoal: dominationGoal,
        VehicleDelete: Boolean(body.VehicleDelete),
        MaxPresenceMultiplier: maxPresenceMultiplier,
        PresenceMultiplier: presenceMultiplier,
        PointsKillFeed: pointsKillFeed,
      });

      return notifyResult(true, "Configurações salvas.", clone(settings));
    },

    StartZone: ({ Id }) => {
      if (!zones.some((zone) => zone.Id === Id))
        return notifyResult(false, "Zona não encontrada.");
      if (live[Id]) return notifyResult(false, "Já existe uma dominação ativa nessa zona.");

      live[Id] = { Scoreboard: {}, ActiveCount: 0 };
      setTimeout(() => send("LiveUpdate", liveArray()), 20);
      return true;
    },

    FinishZone: ({ Id }) => {
      if (!live[Id]) return notifyResult(false, "Nenhuma dominação ativa nessa zona.");
      delete live[Id];
      setTimeout(() => send("LiveUpdate", liveArray()), 20);
      return true;
    },

    Live: () => liveArray(),
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:domination|vrp|nui-fallback)\/(.+)$/.exec(url);
    if (!match) return realFetch(input, init);

    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      // Corpo não-JSON: mantém objeto vazio.
    }

    const handler = callbacks[match[1]];
    const data = handler ? await handler(body) : {};
    console.log(`[mock] ${match[1]}`, body, data);
    return new Response(JSON.stringify(data ?? {}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;

    const style = document.body.style;
    style.backgroundImage = `url("${BACKGROUND_URL}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
    style.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  window.nui = {
    send,
    openAdmin: () => send("AdminOpen", adminPayload()),
    closeAdmin: () => send("AdminClose"),
    /** Abre o admin já com uma Zona em edição (1-3) */
    openZone: (id) => {
      const zone = zones.find((item) => item.Id === Number(id));
      if (!zone) {
        console.warn("[mock] zona não encontrada:", id);
        return;
      }
      send("AdminOpen", adminPayload(zone));
    },
    /** Simula ZoneUpdated/ZoneRemoved isolados (ex.: outro admin editando) */
    broadcastZone: (id) => {
      const zone = zones.find((item) => item.Id === Number(id));
      if (zone) send("ZoneUpdated", clone(zone));
    },
    removeZoneBroadcast: (id) => send("ZoneRemoved", Number(id)),
    /** Inicia/finaliza uma disputa e atualiza o placar ao vivo */
    startZone: (id) => {
      live[Number(id)] = { Scoreboard: {}, ActiveCount: 0 };
      send("LiveUpdate", liveArray());
    },
    finishZone: (id) => {
      delete live[Number(id)];
      send("LiveUpdate", liveArray());
    },
    /** Soma pontos a um grupo na disputa ativa da zona (testa o placar em tempo real) */
    scorePoints: (id, group, points = 25) => {
      const dom = live[Number(id)];
      if (!dom) {
        console.warn("[mock] nenhuma disputa ativa nessa zona:", id);
        return;
      }
      dom.Scoreboard[group] = (dom.Scoreboard[group] || 0) + points;
      dom.ActiveCount = Math.max(dom.ActiveCount, 1);
      send("LiveUpdate", liveArray());
    },
    reset: () => window.location.reload(),
  };

  setTimeout(() => {
    send("AdminOpen", adminPayload());
    console.log(
      [
        "%c[mock] domination pronto. Helpers disponíveis em window.nui:",
        "  nui.openAdmin()                     // reabre a lista de zonas",
        "  nui.openZone(1)                     // abre uma zona para edição",
        "  nui.closeAdmin()                    // fecha o painel",
        "  nui.broadcastZone(2)                // simula ZoneUpdated",
        "  nui.removeZoneBroadcast(3)          // simula ZoneRemoved",
        "  nui.startZone(2)                    // inicia uma disputa (Ao Vivo)",
        "  nui.finishZone(1)                   // finaliza a disputa do Porto",
        "  nui.scorePoints(1, 'Ballas', 50)    // soma pontos ao vivo",
        "  nui.send('AdminOpen', payload)      // envia qualquer evento",
        "  nui.reset()                         // restaura o seed",
      ].join("\n"),
      "font-weight:bold",
    );
  }, 50);
}
