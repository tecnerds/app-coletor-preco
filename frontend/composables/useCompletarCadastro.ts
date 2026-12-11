import * as identificacoes from '~/servicos/identificacoes'
import type { AlteracaoCadastro, CadastroProduto, CampoDaIa, PreviaCadastro, SituacaoCadastro } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'
import { LADO_FOTO_IDENTIFICACAO, reduzirFoto } from '~/utils/imagem'

export type PassoCadastro = 'foto' | 'codigo' | 'revisao' | 'concluido' | 'desfeito'

/**
 * Completar o cadastro do produto com dupla confirmação do repositor:
 * 1. a foto da frente ("é este produto"), que vira a foto de e-commerce;
 * 2. o código de barras lido pelo leitor, conferido pela API com o ERP e com os outros produtos;
 * 3. a revisão do que será preenchido (só campos vazios), com as sugestões da IA que podem ser recusadas.
 * Depois de salvar, dá para desfazer.
 */
export function useCompletarCadastro() {
  const { loja } = useLojaAtual()
  const situacao = ref<SituacaoCadastro | null>(null)
  const aberto = ref(false)
  const passo = ref<PassoCadastro>('foto')
  const produtoId = ref<number | null>(null)
  const identificacaoId = ref<number | null>(null)
  const aviso = ref('')
  const fotografando = ref(false)
  const imagemPrevia = ref<string | null>(null)
  const preparandoImagem = ref(false)
  const erroImagem = ref('')
  const ean = ref('')
  const previa = ref<PreviaCadastro | null>(null)
  const conferindo = ref(false)
  const recusados = ref<CampoDaIa[]>([])
  const salvando = ref(false)
  const resultado = ref<{ produto: CadastroProduto; alteracoes: AlteracaoCadastro[] } | null>(null)
  const desfazendo = ref(false)
  const erro = ref('')
  // Só a resposta do produto/assistente aberto por último vale.
  let ultimaSituacao = 0
  let rodada = 0

  async function carregarSituacao(id: number) {
    const numero = ++ultimaSituacao
    try {
      const encontrada = await identificacoes.obterSituacaoCadastro(useNuxtApp().$api, id)
      if (numero === ultimaSituacao) situacao.value = encontrada
    } catch {
      // Sem a situação, o cartão de cadastro incompleto só não aparece.
      if (numero === ultimaSituacao) situacao.value = null
    }
  }

  function limparSituacao() {
    ultimaSituacao++
    situacao.value = null
  }

  /** Abre o assistente; com a identificação que achou o produto, reaproveita a foto (sem chamar a IA de novo). */
  function iniciar(id: number, identificacao: number | null = null) {
    rodada++
    produtoId.value = id
    identificacaoId.value = identificacao
    aviso.value = ''
    fotografando.value = false
    imagemPrevia.value = null
    preparandoImagem.value = false
    erroImagem.value = ''
    lerDeNovo()
    recusados.value = []
    salvando.value = false
    resultado.value = null
    desfazendo.value = false
    erro.value = ''
    passo.value = 'foto'
    aberto.value = true
    if (identificacao !== null) void prepararImagem()
  }

  async function fotografar(arquivo: File) {
    if (produtoId.value === null || !loja.value) return
    const numero = rodada
    const api = useNuxtApp().$api
    erro.value = ''
    fotografando.value = true
    try {
      let foto: Blob
      try {
        foto = await reduzirFoto(arquivo, LADO_FOTO_IDENTIFICACAO)
      } catch {
        erro.value = 'Não foi possível ler a foto'
        return
      }
      const identificacao = await identificacoes.identificarPorFoto(api, loja.value.id, foto, produtoId.value)
      if (numero !== rodada) return
      identificacaoId.value = identificacao.id
      aviso.value = identificacao.aviso ?? ''
      imagemPrevia.value = null
      await prepararImagem()
    } catch (e) {
      if (numero === rodada) erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === rodada) fotografando.value = false
    }
  }

  /** Recorta o fundo e monta a foto de e-commerce; sem ela, o cadastro segue sem a foto. */
  async function prepararImagem() {
    if (identificacaoId.value === null) return
    const numero = rodada
    erroImagem.value = ''
    preparandoImagem.value = true
    try {
      const { imagem } = await identificacoes.prepararImagemEcommerce(useNuxtApp().$api, identificacaoId.value)
      if (numero === rodada) imagemPrevia.value = imagem
    } catch (e) {
      if (numero === rodada) erroImagem.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === rodada) preparandoImagem.value = false
    }
  }

  /** Primeira confirmação: a foto é deste produto. */
  function confirmarFoto() {
    if (identificacaoId.value === null || preparandoImagem.value) return
    passo.value = 'codigo'
  }

  /** O código lido é conferido na API: dígito verificador, ERP, outro produto e o número impresso na foto. */
  async function lerEan(codigo: string) {
    if (identificacaoId.value === null || produtoId.value === null) return
    const numero = rodada
    ean.value = codigo.trim()
    previa.value = null
    erro.value = ''
    conferindo.value = true
    try {
      const conferida = await identificacoes.previaCadastro(useNuxtApp().$api, identificacaoId.value, {
        produtoId: produtoId.value,
        ean: ean.value,
      })
      if (numero === rodada) previa.value = conferida
    } catch (e) {
      if (numero === rodada) erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === rodada) conferindo.value = false
    }
  }

  function lerDeNovo() {
    ean.value = ''
    previa.value = null
    conferindo.value = false
  }

  /** Segunda confirmação: o código de barras lido é o deste produto. */
  function confirmarCodigo() {
    if (!previa.value || previa.value.bloqueio) return
    passo.value = 'revisao'
  }

  function alternarSugestao(campo: CampoDaIa) {
    recusados.value = recusados.value.includes(campo)
      ? recusados.value.filter((recusado) => recusado !== campo)
      : [...recusados.value, campo]
  }

  async function salvar() {
    if (identificacaoId.value === null || produtoId.value === null || !ean.value) return
    const numero = rodada
    const id = produtoId.value
    erro.value = ''
    salvando.value = true
    try {
      const salvo = await identificacoes.confirmarCadastro(useNuxtApp().$api, identificacaoId.value, {
        produtoId: id,
        ean: ean.value,
        recusados: recusados.value,
      })
      if (numero !== rodada) return
      resultado.value = salvo
      passo.value = 'concluido'
      await carregarSituacao(id)
    } catch (e) {
      if (numero === rodada) erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === rodada) salvando.value = false
    }
  }

  async function desfazer() {
    if (identificacaoId.value === null || produtoId.value === null) return
    const numero = rodada
    const id = produtoId.value
    erro.value = ''
    desfazendo.value = true
    try {
      await identificacoes.desfazerCadastro(useNuxtApp().$api, identificacaoId.value)
      if (numero !== rodada) return
      passo.value = 'desfeito'
      await carregarSituacao(id)
    } catch (e) {
      if (numero === rodada) erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === rodada) desfazendo.value = false
    }
  }

  function fechar() {
    aberto.value = false
  }

  return {
    situacao,
    aberto,
    passo,
    produtoId,
    identificacaoId,
    aviso,
    fotografando,
    imagemPrevia,
    preparandoImagem,
    erroImagem,
    ean,
    previa,
    conferindo,
    recusados,
    salvando,
    resultado,
    desfazendo,
    erro,
    carregarSituacao,
    limparSituacao,
    iniciar,
    fotografar,
    confirmarFoto,
    lerEan,
    lerDeNovo,
    confirmarCodigo,
    alternarSugestao,
    salvar,
    desfazer,
    fechar,
  }
}
