import * as identificacoes from '~/servicos/identificacoes'
import type { AlteracaoCadastro, CadastroProduto, CampoRecusavel, PreviaCadastro, SituacaoCadastro } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'
import { LADO_FOTO_IDENTIFICACAO, reduzirFoto } from '~/utils/imagem'

export type PassoCadastro = 'foto' | 'codigo'

/** O último cadastro salvo, que o aviso "Cadastro salvo" deixa desfazer. */
export interface CadastroSalvo {
  identificacaoId: number
  produto: CadastroProduto
  alteracoes: AlteracaoCadastro[]
}

/**
 * Completar o cadastro do produto com dupla confirmação do repositor:
 * 1. a foto da frente ("é este produto"), que vira a foto de e-commerce. Pulada quando ele já tocou
 *    no produto na lista "É este produto?";
 * 2. o código de barras lido, conferido pela API (ERP, outros produtos, número impresso), na mesma tela
 *    do que será preenchido (só campos vazios). Salvar confirma o código.
 * Depois de salvar, o assistente fecha e o último cadastro salvo pode ser desfeito.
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
  const recusados = ref<CampoRecusavel[]>([])
  const salvando = ref(false)
  const salvo = ref<CadastroSalvo | null>(null)
  const desfazendo = ref(false)
  const erro = ref('')
  // Só a resposta do produto/assistente aberto por último vale.
  let ultimaSituacao = 0
  let rodada = 0
  let preparo: Promise<void> | null = null

  async function carregarSituacao(id: number) {
    const numero = ++ultimaSituacao
    try {
      const encontrada = await identificacoes.obterSituacaoCadastro(useNuxtApp().$api, id)
      if (numero === ultimaSituacao) situacao.value = encontrada
    } catch {
      // Sem a situação, o botão de completar o cadastro só não aparece.
      if (numero === ultimaSituacao) situacao.value = null
    }
  }

  function limparSituacao() {
    ultimaSituacao++
    situacao.value = null
  }

  /**
   * Abre o assistente. Com a identificação que achou o produto, reaproveita a foto (sem chamar a IA de novo);
   * se o repositor já escolheu o produto pela foto, a foto vale como confirmada e o assistente vai ao código.
   */
  function iniciar(id: number, identificacao: number | null = null, opcoes: { fotoConfirmada?: boolean } = {}) {
    rodada++
    preparo = null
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
    erro.value = ''
    passo.value = identificacao !== null && opcoes.fotoConfirmada ? 'codigo' : 'foto'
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

  /** Monta a foto de e-commerce a partir da foto da frente; sem ela, o cadastro segue sem a foto. */
  function prepararImagem() {
    if (identificacaoId.value === null) return Promise.resolve()
    const id = identificacaoId.value
    const numero = rodada
    erroImagem.value = ''
    preparandoImagem.value = true
    preparo = (async () => {
      try {
        const { imagem } = await identificacoes.prepararImagemEcommerce(useNuxtApp().$api, id)
        if (numero === rodada) imagemPrevia.value = imagem
      } catch (e) {
        if (numero === rodada) erroImagem.value = traduzirErroApi(e).mensagem
      } finally {
        if (numero === rodada) preparandoImagem.value = false
      }
    })()
    return preparo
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
      // A foto de e-commerce só entra no que será preenchido depois de pronta.
      if (preparo) await preparo
      if (numero !== rodada) return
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

  function alternarSugestao(campo: CampoRecusavel) {
    recusados.value = recusados.value.includes(campo)
      ? recusados.value.filter((recusado) => recusado !== campo)
      : [...recusados.value, campo]
  }

  /** Segunda confirmação: salva com o código de barras conferido. Devolve se salvou. */
  async function salvar(): Promise<boolean> {
    const identificacao = identificacaoId.value
    const id = produtoId.value
    if (identificacao === null || id === null || !previa.value || previa.value.bloqueio) return false
    const numero = rodada
    erro.value = ''
    salvando.value = true
    try {
      const gravado = await identificacoes.confirmarCadastro(useNuxtApp().$api, identificacao, {
        produtoId: id,
        ean: ean.value,
        recusados: recusados.value,
      })
      if (numero !== rodada) return false
      salvo.value = { identificacaoId: identificacao, ...gravado }
      aberto.value = false
      await carregarSituacao(id)
      return true
    } catch (e) {
      if (numero === rodada) erro.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      if (numero === rodada) salvando.value = false
    }
  }

  /** Desfaz o último cadastro salvo. Devolve se desfez; senão, o motivo fica em erro. */
  async function desfazer(): Promise<boolean> {
    const ultimo = salvo.value
    if (!ultimo) return false
    erro.value = ''
    desfazendo.value = true
    try {
      await identificacoes.desfazerCadastro(useNuxtApp().$api, ultimo.identificacaoId)
      salvo.value = null
      await carregarSituacao(ultimo.produto.id)
      return true
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      desfazendo.value = false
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
    salvo,
    desfazendo,
    erro,
    carregarSituacao,
    limparSituacao,
    iniciar,
    fotografar,
    confirmarFoto,
    lerEan,
    lerDeNovo,
    alternarSugestao,
    salvar,
    desfazer,
    fechar,
  }
}
