import * as nfce from '~/servicos/nfce'
import type { LoteNfce, PreviaNfce, ResultadoNfce } from '~/types/nfce'
import { traduzirErroApi } from '~/utils/erros'

const LOTE_GRANDE_DEMAIS = 'Lote grande demais: importe uma pasta menor, por exemplo um mês por vez'
const SEM_XML = 'Nenhum arquivo .xml encontrado nesta pasta'

export interface OpcoesImportacaoNfce {
  /** Chamado depois de importar (a página recarrega o histórico de importações). */
  aoImportar?: () => void | Promise<void>
}

/** Importação da pasta de XML da NFC-e: lê os XML no navegador, mostra a prévia e importa o lote. */
export function useImportacaoNfce({ aoImportar }: OpcoesImportacaoNfce = {}) {
  const { loja } = useLojaAtual()
  const lote = ref<LoteNfce | null>(null)
  const totalXml = ref(0)
  const previa = ref<PreviaNfce | null>(null)
  const resultado = ref<ResultadoNfce | null>(null)
  const mensagemErro = ref('')
  const lojaNaoPropria = ref(false)
  const carregando = ref(false)
  const importando = ref(false)

  const podeImportar = computed(() => {
    const notas = previa.value?.notas
    return !!notas && notas.novas + notas.canceladas + notas.cancelamentosDeImportadas > 0
  })

  function limpar() {
    lote.value = null
    totalXml.value = 0
    previa.value = null
    resultado.value = null
    mensagemErro.value = ''
    lojaNaoPropria.value = false
  }

  function registrarErro(e: unknown) {
    const traduzido = traduzirErroApi(e)
    if (traduzido.status === 413) {
      mensagemErro.value = LOTE_GRANDE_DEMAIS
      return
    }
    if (traduzido.status === 422 && traduzido.mensagem.includes('loja própria')) lojaNaoPropria.value = true
    mensagemErro.value = traduzido.mensagem
  }

  async function selecionarPasta(arquivos: Iterable<File>) {
    limpar()
    if (!loja.value) return
    const xmls = Array.from(arquivos).filter((f) => f.name.toLowerCase().endsWith('.xml'))
    if (xmls.length === 0) {
      mensagemErro.value = SEM_XML
      return
    }
    carregando.value = true
    try {
      const lido: LoteNfce = {
        arquivos: await Promise.all(
          xmls.map(async (f) => ({ nome: f.webkitRelativePath || f.name, conteudo: await f.text() })),
        ),
      }
      totalXml.value = lido.arquivos.length
      previa.value = await nfce.previaNfce(useNuxtApp().$api, loja.value.id, lido)
      lote.value = lido
    } catch (e) {
      registrarErro(e)
    } finally {
      carregando.value = false
    }
  }

  async function importar() {
    if (!lote.value || !loja.value || !podeImportar.value) return
    mensagemErro.value = ''
    importando.value = true
    try {
      resultado.value = await nfce.importarNfce(useNuxtApp().$api, loja.value.id, lote.value)
      await aoImportar?.()
    } catch (e) {
      registrarErro(e)
    } finally {
      importando.value = false
    }
  }

  return {
    totalXml, previa, resultado, mensagemErro, lojaNaoPropria, carregando, importando, podeImportar,
    selecionarPasta, importar, reiniciar: limpar,
  }
}
