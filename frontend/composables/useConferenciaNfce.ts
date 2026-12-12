import * as nfce from '~/servicos/nfce'
import type { ConferenciaNfce } from '~/types/nfce'
import { traduzirErroApi } from '~/utils/erros'

const PLANILHA_GRANDE_DEMAIS = 'Planilha grande demais (máx. 10 MB)'
const FALHA_AO_COPIAR = 'Não foi possível copiar automaticamente: selecione as chaves abaixo e copie.'

/** Conferência da planilha (.xls) do Gerenciador de XML com as NFC-e já importadas na loja. */
export function useConferenciaNfce() {
  const { loja } = useLojaAtual()
  const resultado = ref<ConferenciaNfce | null>(null)
  const mensagemErro = ref('')
  const lojaNaoPropria = ref(false)
  const carregando = ref(false)
  const copiado = ref(false)
  const copiaFalhou = ref(false)

  function reiniciar() {
    resultado.value = null
    mensagemErro.value = ''
    lojaNaoPropria.value = false
    copiado.value = false
    copiaFalhou.value = false
  }

  async function conferir(planilha: File | null | undefined) {
    reiniciar()
    if (!planilha || !loja.value) return
    carregando.value = true
    try {
      resultado.value = await nfce.conferirRelatorioNfce(useNuxtApp().$api, loja.value.id, planilha)
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 413) {
        mensagemErro.value = PLANILHA_GRANDE_DEMAIS
      } else {
        if (traduzido.status === 422 && traduzido.mensagem.includes('loja própria')) lojaNaoPropria.value = true
        mensagemErro.value = traduzido.mensagem
      }
    } finally {
      carregando.value = false
    }
  }

  /** Copia as chaves que faltam, uma por linha, para colar no Gerenciador de XML. */
  async function copiarChaves() {
    copiado.value = false
    copiaFalhou.value = false
    const chaves = (resultado.value?.faltando ?? []).map((nota) => nota.chave)
    try {
      await navigator.clipboard.writeText(chaves.join('\n'))
      copiado.value = true
    } catch {
      copiaFalhou.value = true
      mensagemErro.value = FALHA_AO_COPIAR
    }
  }

  return { resultado, mensagemErro, lojaNaoPropria, carregando, copiado, copiaFalhou, conferir, copiarChaves, reiniciar }
}
