import * as importacao from '~/servicos/importacao'
import type { ArquivoImportacao, Importacao, PreviaImportacao, ResultadoImportacao } from '~/types/estoque'
import { traduzirErroApi } from '~/utils/erros'

type Conflito = PreviaImportacao['conflitos'][number]

const ARQUIVO_INVALIDO = 'Arquivo inválido: não é um JSON de importação de vendas'

function ehArquivoImportacao(valor: unknown): valor is ArquivoImportacao {
  if (typeof valor !== 'object' || valor === null) return false
  const { produtos, vendas } = valor as Record<string, unknown>
  return Array.isArray(produtos) && Array.isArray(vendas)
}

/** Importação de vendas: lê o JSON no navegador, mostra a prévia, confirma e lista o histórico da loja. */
export function useImportacao() {
  const { loja } = useLojaAtual()
  const arquivo = ref<ArquivoImportacao | null>(null)
  const previa = ref<PreviaImportacao | null>(null)
  const resultado = ref<ResultadoImportacao | null>(null)
  const historico = ref<Importacao[]>([])
  const conflitos = ref<Conflito[]>([])
  const mensagemErro = ref('')
  const lojaNaoPropria = ref(false)
  const carregando = ref(false)

  function limpar() {
    arquivo.value = null
    previa.value = null
    resultado.value = null
    conflitos.value = []
    mensagemErro.value = ''
    lojaNaoPropria.value = false
  }

  function registrarErro(e: unknown) {
    const traduzido = traduzirErroApi(e)
    if (traduzido.status === 422 && traduzido.mensagem.includes('loja própria')) lojaNaoPropria.value = true
    mensagemErro.value = traduzido.mensagem
  }

  async function selecionarArquivo(file: File | null | undefined) {
    limpar()
    if (!file || !loja.value) return
    let conteudo: unknown
    try {
      conteudo = JSON.parse(await file.text())
    } catch {
      conteudo = null
    }
    if (!ehArquivoImportacao(conteudo)) {
      mensagemErro.value = ARQUIVO_INVALIDO
      return
    }
    carregando.value = true
    try {
      previa.value = await importacao.previaImportacao(useNuxtApp().$api, loja.value.id, conteudo)
      arquivo.value = conteudo
    } catch (e) {
      registrarErro(e)
    } finally {
      carregando.value = false
    }
  }

  async function carregarHistorico() {
    if (!loja.value) return
    try {
      historico.value = await importacao.listarImportacoes(useNuxtApp().$api, loja.value.id)
    } catch (e) {
      registrarErro(e)
    }
  }

  async function confirmar() {
    if (!arquivo.value || !loja.value) return
    mensagemErro.value = ''
    conflitos.value = []
    carregando.value = true
    try {
      resultado.value = await importacao.importarVendas(useNuxtApp().$api, loja.value.id, arquivo.value)
      await carregarHistorico()
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 409) {
        mensagemErro.value = 'Este arquivo já foi importado nesta loja'
      } else if (traduzido.status === 422 && Array.isArray((e as { data?: { conflitos?: unknown } }).data?.conflitos)) {
        conflitos.value = (e as { data: { conflitos: Conflito[] } }).data.conflitos
        mensagemErro.value = traduzido.mensagem
      } else {
        registrarErro(e)
      }
    } finally {
      carregando.value = false
    }
  }

  function reiniciar() {
    limpar()
  }

  return {
    previa, resultado, historico, conflitos, mensagemErro, lojaNaoPropria, carregando,
    selecionarArquivo, carregarHistorico, confirmar, reiniciar,
  }
}
