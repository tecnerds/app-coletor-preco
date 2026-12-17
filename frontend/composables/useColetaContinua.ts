import type { Ref } from 'vue'
import * as produtos from '~/servicos/produtos'
import type { DadosProduto } from '~/composables/useCadastrarProduto'
import type { DadosPreco } from '~/composables/useRegistrarPreco'
import type { ItemListaColeta, UltimoPreco } from '~/types/api'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'

/** O produto com o registro de preço aberto. */
export interface ProdutoEmColeta {
  id: number
  nome: string
  /** Último preço nesta loja. */
  ultimo: UltimoPreco | null
  /** O item da lista de coleta; null quando o produto está fora dela. */
  item: ItemListaColeta | null
}

export type EtapaLeitura = 'lendo' | 'consultando' | 'nao_cadastrado' | 'erro'

/**
 * Coleta da visita: tocar num item da lista, ou escanear um produto atrás do outro. Escaneando, a câmera
 * volta sozinha depois de cada produto (salvo ou não) e só para quando a pessoa a fecha.
 */
export function useColetaContinua(itens: Ref<ItemListaColeta[]>) {
  const { loja } = useLojaAtual()
  const registro = useRegistrarPreco()
  const cadastro = useCadastrarProduto()
  const emColeta = ref<ProdutoEmColeta | null>(null)
  const escaneando = ref(false)
  const leitura = ref<EtapaLeitura>('lendo')
  const erroLeitura = ref('')
  /** A câmera volta ainda apontada para este código, e não deve lê-lo de novo sozinha. */
  const ultimoCodigo = ref('')
  // Só a última leitura vale: fechar a câmera descarta a consulta que estiver no caminho.
  let numeroLeitura = 0

  // O registro e o cadastro entram na frente da câmera; fechados, ela volta.
  const leitorAberto = computed({
    get: () => escaneando.value && !registro.aberto.value && !cadastro.aberto.value,
    set: (aberto) => {
      if (aberto) return
      escaneando.value = false
      numeroLeitura++
    },
  })

  function escanear() {
    ultimoCodigo.value = ''
    leitura.value = 'lendo'
    escaneando.value = true
  }

  /** Volta a ler depois de um código que não deu em nada. */
  function continuar() {
    leitura.value = 'lendo'
  }

  function abrir(produto: ProdutoEmColeta) {
    emColeta.value = produto
    registro.abrir()
    leitura.value = 'lendo'
  }

  function abrirItem(item: ItemListaColeta) {
    const { id, nome } = item.produto
    const atual = loja.value
    const ultimo =
      atual && item.preco !== null && item.coletadoEm !== null
        ? {
            lojaId: atual.id,
            lojaNome: atual.nome,
            lojaRede: atual.rede,
            preco: item.preco,
            emPromocao: item.emPromocao,
            coletadoEm: item.coletadoEm,
          }
        : null
    abrir({ id, nome, ultimo, item })
  }

  async function lerCodigo(texto: string) {
    const codigo = texto.trim()
    const numero = ++numeroLeitura
    ultimoCodigo.value = codigo
    if (!eanValido(codigo)) {
      erroLeitura.value = 'Código de barras inválido'
      leitura.value = 'erro'
      return
    }
    // O que está na lista já tem o preço aqui: abre sem esperar a internet.
    const item = itens.value.find((i) => i.produto.ean === codigo)
    if (item) return abrirItem(item)

    leitura.value = 'consultando'
    try {
      const { produto, precos } = await produtos.consultarPrecoPorEan(useNuxtApp().$api, codigo)
      if (numero !== numeroLeitura) return
      const ultimo = precos.find((preco) => preco.lojaId === loja.value?.id) ?? null
      abrir({ id: produto.id, nome: produto.nome, ultimo, item: null })
    } catch (e) {
      if (numero !== numeroLeitura) return
      const { status, mensagem } = traduzirErroApi(e)
      erroLeitura.value = mensagem
      leitura.value = status === 404 ? 'nao_cadastrado' : 'erro'
    }
  }

  function cadastrar() {
    cadastro.abrir(ultimoCodigo.value)
    leitura.value = 'lendo'
  }

  /** Produto cadastrado: segue direto para o preço. */
  async function salvarCadastro(dados: DadosProduto) {
    // Entre o cadastro fechar e o registro abrir, a câmera não chega a ligar.
    leitura.value = 'consultando'
    const criado = await cadastro.salvar(dados)
    if (criado) abrir({ id: criado.id, nome: criado.nome, ultimo: null, item: null })
    else leitura.value = 'lendo'
  }

  /** Devolve o preço salvo; null se não salvou (o motivo fica no registro). */
  async function salvar(dados: DadosPreco): Promise<UltimoPreco | null> {
    return emColeta.value ? registro.salvar(emColeta.value.id, dados) : null
  }

  return {
    registro,
    cadastro,
    emColeta,
    escaneando,
    leitorAberto,
    leitura,
    erroLeitura,
    ultimoCodigo,
    escanear,
    continuar,
    lerCodigo,
    abrirItem,
    cadastrar,
    salvarCadastro,
    salvar,
    confirmar: registro.confirmar,
  }
}
