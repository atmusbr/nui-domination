<script setup>
/**
 * Dialog de "Configurações" globais do resource. Aberto pelo botão de
 * engrenagem fixo no cabeçalho de Zonas/Ao Vivo — mesmo padrão do
 * SettingsDialog de crafting.
 */
import { reactive, ref, watch } from "vue";
import Dialog from "@components/Dialog.vue";
import Input from "@components/Input.vue";
import Checkbox from "@components/Checkbox.vue";
import SettingsIcon from "@icons/Settings.vue";
import fetchNui from "@utils/fetchNui";
import { notify } from "@stores/notifications";
import { admin } from "@stores/admin";

const props = defineProps({
  show: { type: Boolean },
});
const emit = defineEmits(["close"]);

const form = reactive({
  PointSeconds: 20,
  DominationGoal: 1000,
  VehicleDelete: false,
  MaxPresenceMultiplier: 3,
  PresenceMultiplier: 0.25,
  PointsKillFeed: 5,
});
const saving = ref(false);

watch(
  () => props.show,
  (value) => {
    if (!value) return;
    Object.assign(form, admin.settings);
  },
);

async function save() {
  const pointSeconds = Number(form.PointSeconds);
  const dominationGoal = Number(form.DominationGoal);
  const maxPresenceMultiplier = Number(form.MaxPresenceMultiplier);
  const presenceMultiplier = Number(form.PresenceMultiplier);
  const pointsKillFeed = Number(form.PointsKillFeed);

  if (!pointSeconds || pointSeconds < 1) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe um intervalo de pontuação válido." });
    return;
  }
  if (!dominationGoal || dominationGoal < 1) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe uma meta de pontos válida." });
    return;
  }
  if (!maxPresenceMultiplier || maxPresenceMultiplier < 1) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe um multiplicador máximo de presença válido." });
    return;
  }
  if (Number.isNaN(presenceMultiplier) || presenceMultiplier < 0) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe um multiplicador de presença válido." });
    return;
  }
  if (Number.isNaN(pointsKillFeed) || pointsKillFeed < 0) {
    notify({ type: "vermelho", title: "Atenção", text: "Informe uma pontuação de kill-feed válida." });
    return;
  }

  saving.value = true;
  try {
    const response = await fetchNui("SaveSettings", {
      PointSeconds: pointSeconds,
      DominationGoal: dominationGoal,
      VehicleDelete: form.VehicleDelete,
      MaxPresenceMultiplier: maxPresenceMultiplier,
      PresenceMultiplier: presenceMultiplier,
      PointsKillFeed: pointsKillFeed,
    });
    if (!response?.Success) {
      notify({
        type: "vermelho",
        title: "Atenção",
        text: response?.Message || "Não foi possível salvar as configurações.",
      });
      return;
    }
    admin.settings = response.Settings || admin.settings;
    notify({ type: "verde", title: "Tudo certo", text: response.Message });
    emit("close");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Dialog
    :show="show"
    title="Configurações"
    :icon="SettingsIcon"
    confirm-text="Salvar"
    :loading="saving"
    @close="emit('close')"
    @confirm="save"
  >
    <div class="space-y-4">
      <div class="grid grid-cols-2 gap-3">
        <Input v-model="form.PointSeconds" label="Intervalo de pontuação (s)" number step="1" />
        <Input v-model="form.DominationGoal" label="Meta de pontos" number step="1" />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <Input v-model="form.MaxPresenceMultiplier" label="Multiplicador máx. de presença" number step="0.1" />
        <Input v-model="form.PresenceMultiplier" label="Multiplicador por jogador" number step="0.05" />
      </div>

      <Input v-model="form.PointsKillFeed" label="Pontos por kill dentro da zona" number step="1" />

      <Checkbox v-model="form.VehicleDelete" label="Deletar veículo ao entrar na zona" />
    </div>
  </Dialog>
</template>
