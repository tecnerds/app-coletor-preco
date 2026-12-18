<script setup lang="ts">
import { mdiCamera, mdiFlashlight, mdiFlashlightOff, mdiKeyboard } from '@mdi/js'
import type { BarcodeFormat, DetectedBarcode } from 'vue-qrcode-reader'
import { cameraAoVivoDisponivel, mensagemErroCamera } from '~/utils/camera'

const props = defineProps<{
  /** O código que acabou de ser lido: com a câmera ainda nele, não é lido de novo sozinho. */
  ignorar?: string
}>()

const emit = defineEmits<{
  detectado: [codigo: string]
  'usar-manual': []
}>()

const formatos: BarcodeFormat[] = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
// Pede a maior resolução que a câmera der (ideal, nunca exact, para não falhar quando não houver):
// o EAN-13 tem barras finas que borram num vídeo de 640×480, a resolução padrão de muitos celulares.
const restricoes: MediaTrackConstraints = {
  facingMode: 'environment',
  width: { ideal: 1920 },
  height: { ideal: 1080 },
}

const luz = ref(false)
const temLanterna = ref(false)

/**
 * Desenha a mira no código localizado. Por existir, faz a biblioteca varrer o vídeo com mais
 * frequência, o que ajuda a ler o EAN-13. Função pura: roda várias vezes por segundo e não toca em estado reativo.
 */
function destacar(codigos: DetectedBarcode[], ctx: CanvasRenderingContext2D) {
  ctx.lineWidth = 3
  ctx.strokeStyle = '#4ade80'
  for (const codigo of codigos) {
    const { x, y, width, height } = codigo.boundingBox
    ctx.strokeRect(x, y, width, height)
  }
}

// `torch` é uma capacidade fora da tipagem padrão (existe no Chrome/Android, não no lib.dom).
function aoLigarCamera(capacidades: Partial<MediaTrackCapabilities>) {
  temLanterna.value = (capacidades as { torch?: boolean }).torch === true
}

// Só no cliente e sob demanda. O wasm do zxing sai do próprio app (não da CDN padrão da biblioteca).
async function carregarBiblioteca() {
  const [biblioteca, { default: urlWasm }] = await Promise.all([
    import('vue-qrcode-reader'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  biblioteca.setZXingModuleOverrides({
    locateFile: (caminho, prefixo) => (caminho.endsWith('.wasm') ? urlWasm : prefixo + caminho),
  })
  return biblioteca
}
const QrcodeStream = defineAsyncComponent(async () => (await carregarBiblioteca()).QrcodeStream)
// Modo foto: <input type="file" capture> abre a câmera do aparelho e funciona sem HTTPS.
const QrcodeCapture = defineAsyncComponent(async () => (await carregarBiblioteca()).QrcodeCapture)

const aoVivo = cameraAoVivoDisponivel()
const mensagemErro = ref('')
const mensagemFoto = ref('')
const caixaCaptura = ref<HTMLElement | null>(null)
const modoFoto = computed(() => !aoVivo || !!mensagemErro.value)
const repetido = ref(false)
let jaDetectou = false

function detectar(codigo: string | undefined) {
  if (jaDetectou || !codigo) return
  jaDetectou = true
  emit('detectado', codigo)
}

/**
 * Na câmera ao vivo, o código repetido só é aberto a pedido. Não dá para só esperar um tempo: a biblioteca
 * avisa uma vez por código, e a câmera parada nele não avisaria mais nada.
 */
function aoDetectar(codigos: { rawValue: string }[]) {
  const novo = codigos.find((codigo) => codigo.rawValue !== props.ignorar)
  if (novo) detectar(novo.rawValue)
  else repetido.value = codigos.length > 0
}

function aoFotografar(codigos: { rawValue: string }[]) {
  if (!codigos[0]?.rawValue) {
    mensagemFoto.value = 'Nenhum código encontrado na foto. Aproxime o celular, enquadre só o código e tente de novo.'
    return
  }
  mensagemFoto.value = ''
  detectar(codigos[0]?.rawValue)
}

function fotografar() {
  mensagemFoto.value = ''
  caixaCaptura.value?.querySelector('input')?.click()
}

function aoErrar(erro: unknown) {
  mensagemErro.value = mensagemErroCamera(erro)
}
</script>

<template>
  <div class="leitor">
    <v-alert v-if="mensagemErro" type="warning" variant="tonal" class="mb-4">{{ mensagemErro }}</v-alert>
    <ClientOnly>
      <div v-if="!modoFoto" class="leitor__video">
        <QrcodeStream
          :formats="formatos"
          :constraints="restricoes"
          :track="destacar"
          :torch="luz"
          @detect="aoDetectar"
          @camera-on="aoLigarCamera"
          @error="aoErrar"
        />
        <div class="leitor__moldura" aria-hidden="true" />
        <v-btn
          v-if="temLanterna"
          class="leitor__luz"
          variant="flat"
          size="small"
          color="white"
          :prepend-icon="luz ? mdiFlashlightOff : mdiFlashlight"
          @click="luz = !luz"
        >
          {{ luz ? 'Apagar luz' : 'Acender luz' }}
        </v-btn>
        <div v-if="repetido" class="leitor__repetido" role="status">
          <span>Você acabou de ler este código.</span>
          <v-btn variant="flat" color="white" size="small" @click="detectar(ignorar)">Abrir de novo</v-btn>
        </div>
      </div>
      <template v-else>
        <p v-if="!mensagemErro" class="text-medium-emphasis mb-4">
          Sem HTTPS o navegador não libera a câmera ao vivo. Tire uma foto do código de barras.
        </p>
        <v-btn color="primary" size="x-large" block :prepend-icon="mdiCamera" @click="fotografar">
          Fotografar o código
        </v-btn>
        <v-alert v-if="mensagemFoto" type="info" variant="tonal" class="mt-4">{{ mensagemFoto }}</v-alert>
        <div ref="caixaCaptura" class="leitor__captura">
          <QrcodeCapture :formats="formatos" @detect="aoFotografar" />
        </div>
      </template>
    </ClientOnly>
    <v-btn
      variant="tonal"
      size="large"
      block
      class="mt-4"
      :prepend-icon="mdiKeyboard"
      @click="emit('usar-manual')"
    >
      Digitar o código
    </v-btn>
  </div>
</template>

<style scoped>
.leitor__video {
  position: relative;
  min-height: 240px;
  overflow: hidden;
  border-radius: 8px;
  background: #000;
}
.leitor__moldura {
  position: absolute;
  inset: 25% 10%;
  border: 3px solid rgba(255, 255, 255, 0.85);
  border-radius: 12px;
  pointer-events: none;
}
.leitor__luz {
  position: absolute;
  top: 8px;
  right: 8px;
}
.leitor__repetido {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(0, 0, 0, 0.75);
  color: #fff;
  font-size: 0.875rem;
}
/* Escondido só visualmente (sem display: none), para o click() do botão abrir a câmera do aparelho com segurança. */
.leitor__captura {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}
</style>
