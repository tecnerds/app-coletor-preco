import * as produtos from '~/servicos/produtos'
import type { Produto, UltimoPreco } from '~/types/api'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'

export type EtapaConsulta = 'inicial' | 'buscando' | 'encontrado' | 'nao_cadastrado'

/** Consulta de preço ao bipar: inicial → buscando → encontrado | nao_cadastrado. Não registra coleta. */
export function useConsultaPreco() {
  const etapa = ref<EtapaConsulta>('inicial')
  const ean = ref('')
  const produto = ref<Produto | null>(null)
  const precos = ref<UltimoPreco[]>([])
  const erroEan = ref('')
  const mensagemErro = ref('')
  // Leitor USB pode bipar vários códigos em sequência: só a resposta da última consulta é aplicada.
  let ultimaConsulta = 0

  function limparResultado() {
    produto.value = null
    precos.value = []
  }

  async function consultar(texto: string) {
    const numero = ++ultimaConsulta
    erroEan.value = ''
    mensagemErro.value = ''
    limparResultado()
    const codigo = texto.trim()
    if (!eanValido(codigo)) {
      etapa.value = 'inicial'
      erroEan.value = 'Código de barras inválido'
      return
    }
    ean.value = codigo
    etapa.value = 'buscando'
    try {
      const consulta = await produtos.consultarPrecoPorEan(useNuxtApp().$api, codigo)
      if (numero !== ultimaConsulta) return
      produto.value = consulta.produto
      precos.value = consulta.precos
      etapa.value = 'encontrado'
    } catch (e) {
      if (numero !== ultimaConsulta) return
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 404) {
        etapa.value = 'nao_cadastrado'
      } else {
        mensagemErro.value = traduzido.mensagem
        etapa.value = 'inicial'
      }
    }
  }

  function reiniciar() {
    ++ultimaConsulta
    etapa.value = 'inicial'
    ean.value = ''
    erroEan.value = ''
    mensagemErro.value = ''
    limparResultado()
  }

  return { etapa, ean, produto, precos, erroEan, mensagemErro, consultar, reiniciar }
}
