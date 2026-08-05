<script setup>
/**
 * Tela "Ao Vivo": lista de zonas com status + placar em tempo real. Substitui
 * o antigo menu de teclado do comando /domination — Iniciar/Finalizar viram
 * botões, o placar chega via broadcast (AdminLiveUpdate) sem polling.
 */
import { computed, onMounted, ref, watch } from "vue";
import Empty from "@components/Empty.vue";
import Dialog from "@components/Dialog.vue";
import ActionButton from "@components/ActionButton.vue";
import SettingsDialog from "@components/SettingsDialog.vue";
import Flag from "@icons/Flag.vue";
import Play from "@icons/Play.vue";
import Warning from "@icons/Warning.vue";
import PlayersLine from "@icons/PlayersLine.vue";
import SettingsIcon from "@icons/Settings.vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { admin, pushDialog, popDialog, setLive } from "@stores/admin";

const TABS = [
  { key: "zones", label: "Zonas", icon: Flag },
  { key: "live", label: "Ao Vivo", icon: Play },
];

const selectedId = ref();
const starting = ref(false);
const finishing = ref(false);
const showFinish = ref(false);
const showSettings = ref(false);

const groupName = (group) => theme.value.groups?.[group]?.Name || group;

const selectedZone = computed(
  () => admin.zones.find((zone) => zone.Id === selectedId.value) || null,
);
const selectedLive = computed(() =>
  selectedZone.value ? admin.live[selectedZone.value.Id] : null,
);
const scoreboardEntries = computed(() => {
  if (!selectedLive.value?.Scoreboard) return [];
  return Object.entries(selectedLive.value.Scoreboard)
    .map(([group, points]) => ({ group, points }))
    .sort((a, b) => b.points - a.points);
});
const leaderGroup = computed(() => scoreboardEntries.value[0]?.group);

function selectZone(zone) {
  selectedId.value = zone.Id;
}

async function startZone() {
  if (!selectedZone.value) return;
  starting.value = true;
  try {
    const response = await fetchNui("StartZone", { Id: selectedZone.value.Id });
    if (!response?.Success) {
      notify({
        type: "vermelho",
        title: "Atenção",
        text: response?.Message || "Não foi possível iniciar a disputa.",
      });
    }
  } finally {
    starting.value = false;
  }
}

async function confirmFinish() {
  if (!selectedZone.value) return;
  finishing.value = true;
  try {
    const response = await fetchNui("FinishZone", { Id: selectedZone.value.Id });
    if (!response?.Success) {
      notify({
        type: "vermelho",
        title: "Atenção",
        text: response?.Message || "Não foi possível finalizar a disputa.",
      });
      return;
    }
    showFinish.value = false;
    notify({ type: "verde", title: "Tudo certo", text: "Disputa finalizada." });
  } finally {
    finishing.value = false;
  }
}

watch(showFinish, (value) => (value ? pushDialog() : popDialog()));
watch(showSettings, (value) => (value ? pushDialog() : popDialog()));

onMounted(async () => {
  const live = await fetchNui("Live", {});
  setLive(live);
});
</script>

<template>
  <div class="size-full flex items-stretch gap-10">
    <div class="w-80 min-w-80 flex flex-col gap-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div
            :class="[
              'size-11 min-w-11 rounded-lg flex items-center justify-center ring-1',
              theme.grayscale
                ? 'bg-white/10 text-white ring-white/20'
                : 'bg-main/10 text-main ring-main/20',
            ]"
          >
            <Flag class="size-5" />
          </div>
          <div class="min-w-0">
            <h1 class="text-lg font-bold leading-4">DOMINAÇÃO</h1>
            <span class="text-xs text-white/40 font-bold leading-4">
              PAINEL ADMINISTRATIVO
            </span>
          </div>
        </div>
        <ActionButton
          type="primary"
          size="md"
          :icon="SettingsIcon"
          tooltip="Configurações"
          @click="showSettings = true"
        />
      </div>

      <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide">
        <Empty v-if="admin.zones.length === 0" text="Nenhuma zona cadastrada ainda." />
        <div v-else class="space-y-2">
          <button
            v-for="zone in admin.zones"
            :key="zone.Id"
            type="button"
            :class="[
              'w-full flex items-center gap-3 py-3 px-4 rounded-md text-left ring-1 transition',
              selectedId === zone.Id
                ? theme.grayscale
                  ? 'bg-white text-from'
                  : 'bg-main text-mainText'
                : 'bg-white/5 ring-white/10 hover:bg-white/10',
            ]"
            :disabled="selectedId === zone.Id"
            @click="selectZone(zone)"
          >
            <span class="min-w-0 flex-1 flex flex-col gap-0.5">
              <p class="truncate">{{ zone.Name }}</p>
              <p class="text-xs opacity-50">
                {{ admin.live[zone.Id] ? "Disputa ativa" : "Inativa" }}
              </p>
            </span>
            <span
              :class="[
                'size-2 min-w-2 rounded-full',
                admin.live[zone.Id] ? 'bg-emerald-400' : 'bg-red-500',
              ]"
            />
          </button>
        </div>
      </div>
    </div>

    <section class="flex-1 flex flex-col gap-4 overflow-hidden">
      <div class="flex items-start justify-between gap-4 shrink-0">
        <div v-if="selectedZone" class="space-y-1 min-w-0">
          <span
            :class="[
              'text-xs uppercase tracking-widest font-bold',
              theme.grayscale ? 'text-white/40' : 'text-main',
            ]"
          >
            {{ selectedLive ? "DISPUTA ATIVA" : "ZONA INATIVA" }}
          </span>
          <h2 class="text-2xl font-semibold">{{ selectedZone.Name }}</h2>
          <p class="text-white/40 text-sm">
            {{ groupName(selectedZone.Permission) }}
          </p>
        </div>
        <div v-else />

        <nav class="flex items-center gap-2 shrink-0">
          <button
            v-for="tab in TABS"
            :key="tab.key"
            type="button"
            :class="[
              'flex items-center gap-2 py-2.5 px-4 rounded-md text-sm font-bold transition-colors',
              admin.screen === tab.key
                ? theme.grayscale
                  ? 'bg-white text-from'
                  : 'bg-main text-mainText'
                : 'text-white/50 bg-white/5 hover:bg-white/10 hover:text-white',
            ]"
            @click="admin.screen = tab.key"
          >
            <component :is="tab.icon" class="size-4 min-w-4" />
            <span>{{ tab.label }}</span>
          </button>
        </nav>
      </div>

      <div v-if="!selectedZone" class="flex-1">
        <Empty text="Selecione uma zona na lista para ver o status." />
      </div>

      <div v-else class="flex-1 flex flex-col gap-4 overflow-hidden">
        <div v-if="!selectedLive" class="flex-1 flex items-center justify-center">
          <Empty text="Nenhuma disputa ativa nesta zona.">
            <button
              type="button"
              :class="[
                'rounded-md flex items-center justify-center gap-2 transition-colors text-sm font-bold py-2 px-4 disabled:opacity-50',
                theme.grayscale
                  ? 'bg-white text-from hover:bg-neutral-300'
                  : 'bg-main text-mainText hover:bg-mainHover',
              ]"
              :disabled="starting"
              @click="startZone"
            >
              <Play class="size-4 min-w-4" />
              <span>{{ starting ? "Iniciando" : "Iniciar disputa" }}</span>
            </button>
          </Empty>
        </div>

        <div v-else class="flex-1 flex flex-col gap-4 overflow-hidden">
          <div class="flex items-center gap-2 py-3 px-5 rounded-md ring-1 ring-white/5 bg-white/5 shrink-0">
            <PlayersLine class="size-4 min-w-4 text-white/50" />
            <span class="text-sm text-white/70">
              {{ selectedLive.ActiveCount }}
              {{ selectedLive.ActiveCount === 1 ? "jogador ativo" : "jogadores ativos" }}
            </span>
          </div>

          <Empty
            v-if="scoreboardEntries.length === 0"
            class="flex-1"
            text="Ainda ninguém pontuou nesta disputa."
          />
          <div v-else class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-2">
            <div
              v-for="entry in scoreboardEntries"
              :key="entry.group"
              :class="[
                'flex items-center gap-3 py-3 px-5 rounded-md ring-1 transition-colors',
                entry.group === leaderGroup
                  ? theme.grayscale
                    ? 'ring-white/25 bg-white/10'
                    : 'ring-main/25 bg-main/5'
                  : 'ring-white/5 bg-white/5',
              ]"
            >
              <span class="min-w-0 flex-1 truncate font-semibold">{{ groupName(entry.group) }}</span>
              <span class="text-sm text-white/50">{{ entry.points }} / {{ admin.settings.DominationGoal }}</span>
            </div>
          </div>

          <button
            type="button"
            class="shrink-0 py-3 px-4 rounded-md flex items-center justify-center gap-2 text-sm font-bold text-red-500 bg-red-500/10 ring-1 ring-red-500/20 hover:bg-red-500 hover:text-white transition-colors"
            @click="showFinish = true"
          >
            <span>Finalizar</span>
          </button>
        </div>
      </div>
    </section>

    <Dialog
      :show="showFinish"
      title="Finalizar disputa"
      :icon="Warning"
      confirm-text="Finalizar"
      :loading="finishing"
      @close="showFinish = false"
      @confirm="confirmFinish"
    >
      <p class="text-sm text-white/60 text-center">
        Finalizar a disputa em "{{ selectedZone?.Name }}" sem vencedor? Todos os jogadores ativos
        serão notificados. Essa ação não pode ser desfeita.
      </p>
    </Dialog>

    <SettingsDialog :show="showSettings" @close="showSettings = false" />
  </div>
</template>
