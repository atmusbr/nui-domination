<script setup>
/**
 * Tela "Zonas" do painel admin: lista + formulário. Poly (polígono de
 * pontuação) é capturado andando no mundo — SelectZonePoly (N pontos,
 * acumula na lista) fecha a NUI, captura via client/admin.lua e reabre com o
 * rascunho atualizado (mesmo padrão PendingForm de crafting/lscustoms). Blip
 * não é editado aqui — é sempre o centro do polígono, calculado no server.
 */
import { computed, reactive, ref, watch } from "vue";
import Empty from "@components/Empty.vue";
import Input from "@components/Input.vue";
import SearchInput from "@components/SearchInput.vue";
import Dropdown from "@components/Dropdown.vue";
import Checkbox from "@components/Checkbox.vue";
import Dialog from "@components/Dialog.vue";
import Container from "@components/Container.vue";
import ActionButton from "@components/ActionButton.vue";
import SettingsDialog from "@components/SettingsDialog.vue";
import ChevronDown from "@icons/ChevronDown.vue";
import MapPin from "@icons/MapPin.vue";
import Plus from "@icons/Plus.vue";
import Trash from "@icons/Trash.vue";
import Flag from "@icons/Flag.vue";
import Play from "@icons/Play.vue";
import SettingsIcon from "@icons/Settings.vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { theme } from "@stores/theme";
import { admin, upsertZone, removeZoneLocal, pushDialog, popDialog } from "@stores/admin";

const TABS = [
  { key: "zones", label: "Zonas", icon: Flag },
  { key: "live", label: "Ao Vivo", icon: Play },
];

const WEEKDAYS = [
  { value: "Sunday", label: "Domingo" },
  { value: "Monday", label: "Segunda-feira" },
  { value: "Tuesday", label: "Terça-feira" },
  { value: "Wednesday", label: "Quarta-feira" },
  { value: "Thursday", label: "Quinta-feira" },
  { value: "Friday", label: "Sexta-feira" },
  { value: "Saturday", label: "Sábado" },
];

const newForm = () => ({
  Id: null,
  Name: "",
  Permission: "",
  PolyWeight: 50,
  PolyDisplay: false,
  SurvivalDistance: 500,
  Poly: [],
  ScheduleEnabled: false,
  ExecuteHour: 21,
  ExecuteMinute: 0,
  ExecuteWeek: "Saturday",
});

const editing = ref(false);
const selectedId = ref();
const search = ref("");
const form = reactive(newForm());
const saving = ref(false);
const deleting = ref(false);
const showDelete = ref(false);
const showSettings = ref(false);
const formKey = ref(0);

const groupName = (group) => theme.value.groups?.[group]?.Name || group;
const allGroups = computed(() =>
  Object.keys(theme.value.groups || {}).sort((a, b) =>
    groupName(a).toLowerCase().localeCompare(groupName(b).toLowerCase()),
  ),
);
const permissionSearch = ref("");
const filteredGroupOptions = computed(() => {
  const q = permissionSearch.value.toLowerCase().trim();
  return allGroups.value.filter(
    (group) => !q || group.toLowerCase().includes(q) || groupName(group).toLowerCase().includes(q),
  );
});
const weekdayLabel = (value) =>
  WEEKDAYS.find((day) => day.value === value)?.label || value;

const filteredZones = computed(() => {
  const q = search.value.toLowerCase().trim();
  return admin.zones.filter(
    (zone) =>
      !q ||
      zone.Name.toLowerCase().includes(q) ||
      groupName(zone.Permission).toLowerCase().includes(q),
  );
});

function setForm(value) {
  Object.assign(form, newForm(), value || {}, {
    Poly: [...(value?.Poly || [])].map((point) => ({ ...point })),
  });
  selectedId.value = value?.Id ?? undefined;
  editing.value = true;
  formKey.value++;
}

function cancel() {
  Object.assign(form, newForm());
  selectedId.value = undefined;
  editing.value = false;
}

async function selectPoly() {
  await fetchNui("SelectZonePoly", JSON.parse(JSON.stringify(form)));
}

function removePolyPoint(index) {
  form.Poly.splice(index, 1);
}

// Clampa ao vivo (a cada tecla) em vez de só validar no Salvar — o input
// number nativo não impede digitar além do min/max, só marca :invalid.
// Só reatribui quando o valor numérico realmente estourou o intervalo, pra
// não trocar o tipo string→number do v-model a cada tecla válida.
function outOfRange(value, min, max) {
  const num = Number(value);
  if (Number.isNaN(num)) return null;
  const clamped = Math.min(max, Math.max(min, num));
  return clamped !== num ? clamped : null;
}
watch(() => form.ExecuteHour, (value) => {
  const clamped = outOfRange(value, 0, 23);
  if (clamped !== null) form.ExecuteHour = clamped;
});
watch(() => form.ExecuteMinute, (value) => {
  const clamped = outOfRange(value, 0, 59);
  if (clamped !== null) form.ExecuteMinute = clamped;
});

async function save() {
  if (!form.Name.trim()) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe um nome para a zona." });
    return;
  }
  if (!form.Permission) {
    notify({ type: "vermelho", title: "Atenção", text: "Selecione a permissão de recompensa da zona." });
    return;
  }
  if (form.Poly.length < 3) {
    notify({ type: "vermelho", title: "Atenção", text: "O polígono precisa de pelo menos 3 pontos." });
    return;
  }
  if (form.ScheduleEnabled && (form.ExecuteHour === "" || form.ExecuteMinute === "" || !form.ExecuteWeek)) {
    notify({ type: "vermelho", title: "Atenção", text: "Preencha hora, minuto e dia da semana do agendamento." });
    return;
  }

  saving.value = true;
  try {
    const response = await fetchNui("SaveZone", JSON.parse(JSON.stringify(form)));
    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível salvar." });
      return;
    }
    upsertZone(response.Zone);
    setForm(response.Zone);
    notify({ type: "verde", title: "Tudo certo", text: response.Message });
  } finally {
    saving.value = false;
  }
}

async function removeZone() {
  if (!form.Id) return;
  deleting.value = true;
  try {
    const response = await fetchNui("DeleteZone", { Id: form.Id });
    if (!response?.Success) {
      notify({ type: "vermelho", title: "Atenção", text: response?.Message || "Não foi possível excluir a zona." });
      return;
    }
    removeZoneLocal(form.Id);
    showDelete.value = false;
    cancel();
    notify({ type: "verde", title: "Tudo certo", text: "Zona excluída." });
  } finally {
    deleting.value = false;
  }
}

async function goToZone() {
  if (!form.Id) return;
  const response = await fetchNui("GoToZone", { Id: form.Id });
  if (!response) notify({ type: "vermelho", title: "Atenção", text: "Não foi possível localizar a zona." });
}

watch(showDelete, (value) => (value ? pushDialog() : popDialog()));
watch(showSettings, (value) => (value ? pushDialog() : popDialog()));

watch(
  () => admin.pendingZoneForm,
  (value) => {
    if (value) setForm(value);
  },
  { immediate: true },
);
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

      <SearchInput v-model="search" placeholder="Buscar..." />
      <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide">
        <Empty
          v-if="filteredZones.length === 0"
          text="Nenhuma zona encontrada. Crie uma nova."
        />
        <div v-else class="space-y-2">
          <button
            v-for="zone in filteredZones"
            :key="zone.Id"
            type="button"
            :class="[
              'w-full flex items-center gap-2 py-3 px-4 rounded-md text-left ring-1 transition',
              selectedId === zone.Id
                ? theme.grayscale
                  ? 'bg-white text-from'
                  : 'bg-main text-mainText'
                : 'bg-white/5 ring-white/10 hover:bg-white/10',
            ]"
            :disabled="selectedId === zone.Id"
            @click="setForm(zone)"
          >
            <span class="min-w-0 flex flex-col gap-0.5">
              <p class="truncate">{{ zone.Name }}</p>
              <p class="text-xs opacity-50">
                #{{ String(zone.Id).padStart(3, "0") }} · {{ groupName(zone.Permission) }}
              </p>
            </span>
          </button>
        </div>
      </div>
      <button
        type="button"
        :class="[
          'w-full rounded-md flex items-center justify-center gap-2 transition-colors text-sm font-bold p-3',
          theme.grayscale
            ? 'bg-white text-from hover:bg-neutral-300'
            : 'bg-main text-mainText hover:bg-mainHover',
        ]"
        @click="setForm()"
      >
        <Plus class="size-4 min-w-4" />
        <span>Adicionar</span>
      </button>
    </div>

    <section class="flex-1 flex flex-col gap-4 overflow-hidden">
      <div class="flex items-start justify-between gap-4 shrink-0">
        <div v-if="editing" class="space-y-1 min-w-0">
          <span
            :class="[
              'text-xs uppercase tracking-widest font-bold',
              theme.grayscale ? 'text-white/40' : 'text-main',
            ]"
          >
            {{ form.Id ? `ZONA #${String(form.Id).padStart(3, "0")}` : "NOVA ZONA" }}
          </span>
          <h2 class="text-2xl font-semibold">
            {{ form.Id ? form.Name || "Editar zona" : "Criar zona" }}
          </h2>
          <p class="text-white/40 text-sm">
            Defina o território, o polígono de pontuação e o agendamento desta zona.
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

      <Transition name="fade-fast" mode="out-in">
        <div
          v-if="editing"
          :key="formKey"
          class="flex-1 flex flex-col gap-4 overflow-hidden"
        >
          <div class="flex-1 overflow-hidden overflow-y-auto scrollbar-hide space-y-6">
            <Input v-model="form.Name" label="Nome da zona" :max="80" />

            <div class="relative">
              <Dropdown @update:show="(open) => { if (!open) permissionSearch = ''; }">
                <template #trigger="{ isOpen }">
                  <Container
                    :class="[
                      'relative z-0 w-full pl-5 pr-5 pt-7 pb-3 transition',
                      isOpen ? (theme.grayscale ? '!ring-white' : '!ring-main') : '',
                    ]"
                  >
                    <label class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none">
                      Permissão (recompensa)
                    </label>
                    <div class="flex items-center gap-2">
                      <p class="flex-1 truncate">
                        {{ form.Permission ? groupName(form.Permission) : "Selecione um grupo" }}
                      </p>
                      <ChevronDown class="text-white/50 size-4 min-w-4" />
                    </div>
                  </Container>
                </template>
                <template #content="{ close: closeDropdown }">
                  <div class="bg-from ring-1 p-2 ring-white/5 rounded-lg mt-1 space-y-2">
                    <SearchInput v-model="permissionSearch" placeholder="Buscar grupo..." />
                    <div class="space-y-0.5 max-h-48 overflow-hidden overflow-y-auto scrollbar-hide">
                      <Empty
                        v-if="filteredGroupOptions.length === 0"
                        :text="allGroups.length === 0 ? 'Nenhum grupo cadastrado ainda.' : 'Nenhum grupo encontrado.'"
                      />
                      <button
                        v-for="group in filteredGroupOptions"
                        :key="group"
                        type="button"
                        :class="[
                          'w-full text-left rounded py-1.5 px-3 cursor-pointer ring-1 transition text-sm',
                          form.Permission === group
                            ? theme.grayscale
                              ? 'bg-white text-from ring-white'
                              : 'bg-main text-mainText ring-main'
                            : 'text-white/60 ring-transparent hover:bg-white/10 hover:text-white',
                        ]"
                        @click="
                          () => {
                            form.Permission = group;
                            closeDropdown();
                          }
                        "
                      >
                        {{ groupName(group) }}
                      </button>
                    </div>
                  </div>
                </template>
              </Dropdown>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <Input v-model="form.PolyWeight" label="Espessura do polígono" number step="1" />
              <Input v-model="form.SurvivalDistance" label="Raio de presença (m)" number step="1" />
            </div>
            <small class="block text-white/40 text-xs px-1 -mt-3">
              O raio de presença é medido a partir do centro do polígono (calculado
              automaticamente ao salvar).
            </small>
            <Checkbox v-model="form.PolyDisplay" label="Exibir polígono em debug" />

            <div class="flex items-center justify-between gap-4 border-b border-white/10 pb-2">
              <p class="text-lg font-semibold text-white/50">
                Polígono <span class="text-sm font-normal text-white/40">({{ form.Poly.length }} pontos)</span>
              </p>
              <button
                type="button"
                :class="[
                  'py-2 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors',
                  theme.grayscale
                    ? 'text-white bg-white/10 ring-white/20 hover:bg-white hover:text-from'
                    : 'text-main bg-main/10 ring-main/20 hover:bg-main hover:text-mainText',
                ]"
                @click="selectPoly"
              >
                <MapPin class="size-4 min-w-4" />
                <span>Editar pontos no mapa</span>
              </button>
            </div>
            <div
              v-if="form.Poly.length === 0"
              class="flex items-center gap-2 py-3 px-5 rounded-md ring-1 ring-white/5 bg-white/5"
            >
              <span class="text-sm text-white/40">Nenhum ponto capturado ainda.</span>
            </div>
            <div v-else class="grid grid-cols-3 gap-2">
              <div
                v-for="(point, index) in form.Poly"
                :key="index"
                class="flex items-center gap-2 py-3 px-4 rounded-md ring-1 ring-white/5 bg-white/5"
              >
                <span class="min-w-0 flex-1 text-sm text-white/70 truncate">
                  {{ Number(point.x).toFixed(2) }}, {{ Number(point.y).toFixed(2) }},
                  {{ Number(point.z).toFixed(2) }}
                </span>
                <ActionButton type="destroy" tooltip="Remover ponto" @click="removePolyPoint(index)" />
              </div>
            </div>

            <div class="flex items-center justify-between gap-4 border-b border-white/10 pb-2">
              <p class="text-lg font-semibold text-white/50">Agendamento</p>
              <Checkbox v-model="form.ScheduleEnabled" label="Automático" />
            </div>
            <template v-if="form.ScheduleEnabled">
              <div class="grid grid-cols-2 gap-3">
                <Input
                  v-model="form.ExecuteHour"
                  label="Hora (0-23)"
                  number
                  step="1"
                  :number-min="0"
                  :number-max="23"
                />
                <Input
                  v-model="form.ExecuteMinute"
                  label="Minuto (0-59)"
                  number
                  step="1"
                  :number-min="0"
                  :number-max="59"
                />
              </div>
              <div class="relative">
                <Dropdown>
                  <template #trigger="{ isOpen }">
                    <Container
                      :class="[
                        'relative z-0 w-full pl-5 pr-5 pt-7 pb-3 transition',
                        isOpen ? (theme.grayscale ? '!ring-white' : '!ring-main') : '',
                      ]"
                    >
                      <label class="absolute top-3 left-5 text-white/50 text-xs pointer-events-none">
                        Dia da semana
                      </label>
                      <div class="flex items-center gap-2">
                        <p class="flex-1 truncate">{{ weekdayLabel(form.ExecuteWeek) }}</p>
                        <ChevronDown class="text-white/50 size-4 min-w-4" />
                      </div>
                    </Container>
                  </template>
                  <template #content="{ close: closeDropdown }">
                    <div class="bg-from ring-1 p-2 ring-white/5 space-y-0.5 rounded-lg mt-1 max-h-56 overflow-hidden overflow-y-auto scrollbar-hide">
                      <button
                        v-for="day in WEEKDAYS"
                        :key="day.value"
                        type="button"
                        :class="[
                          'w-full text-left rounded py-1.5 px-3 cursor-pointer ring-1 transition text-sm',
                          form.ExecuteWeek === day.value
                            ? theme.grayscale
                              ? 'bg-white text-from ring-white'
                              : 'bg-main text-mainText ring-main'
                            : 'text-white/60 ring-transparent hover:bg-white/10 hover:text-white',
                        ]"
                        @click="
                          () => {
                            form.ExecuteWeek = day.value;
                            closeDropdown();
                          }
                        "
                      >
                        {{ day.label }}
                      </button>
                    </div>
                  </template>
                </Dropdown>
              </div>
            </template>
          </div>

          <div class="flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2">
              <button
                v-if="form.Id"
                type="button"
                class="py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold text-red-500 bg-red-500/10 ring-1 ring-red-500/20 hover:bg-red-500 hover:text-white transition-colors"
                @click="showDelete = true"
              >
                <Trash class="size-4 min-w-4" />
                <span>Excluir</span>
              </button>
              <button
                v-if="form.Id"
                type="button"
                :class="[
                  'py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors',
                  theme.grayscale
                    ? 'text-white bg-white/10 ring-white/20 hover:bg-white hover:text-from'
                    : 'text-main bg-main/10 ring-main/20 hover:bg-main hover:text-mainText',
                ]"
                @click="goToZone"
              >
                <MapPin class="size-4 min-w-4" />
                <span>Ir até o local</span>
              </button>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold ring-1 transition-colors text-white/50 bg-white/5 ring-white/10 hover:bg-white/10 hover:text-white/75"
                @click="cancel"
              >
                Cancelar
              </button>
              <button
                type="button"
                :class="[
                  'py-3 px-4 rounded-md flex items-center gap-2 text-sm font-bold transition disabled:opacity-50',
                  theme.grayscale
                    ? 'bg-white text-from hover:bg-neutral-300'
                    : 'bg-main text-mainText hover:bg-mainHover',
                ]"
                :disabled="saving"
                @click="save"
              >
                {{ saving ? "Salvando" : "Salvar" }}
              </button>
            </div>
          </div>
        </div>

        <div v-else class="flex-1">
          <Empty text="Selecione uma zona na lista para editar ou crie uma nova.">
            <button
              :class="[
                'rounded-md flex items-center justify-center gap-2 transition-colors text-sm font-bold py-2 px-4',
                theme.grayscale
                  ? 'bg-white text-from hover:bg-neutral-300'
                  : 'bg-main text-mainText hover:bg-mainHover',
              ]"
              @click="setForm()"
            >
              <Plus class="size-4 min-w-4" />
              <span>Adicionar</span>
            </button>
          </Empty>
        </div>
      </Transition>
    </section>

    <Dialog
      :show="showDelete"
      title="Excluir zona"
      :icon="Trash"
      confirm-text="Excluir"
      :loading="deleting"
      @close="showDelete = false"
      @confirm="removeZone"
    >
      <p class="text-sm text-white/60 text-center">
        Excluir a zona "{{ form.Name }}"? Ela deixará de existir imediatamente. Essa ação não
        pode ser desfeita.
      </p>
    </Dialog>

    <SettingsDialog :show="showSettings" @close="showSettings = false" />
  </div>
</template>
