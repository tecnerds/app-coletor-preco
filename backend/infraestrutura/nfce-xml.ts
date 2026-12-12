import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { formatarCentavos } from '../service/dinheiro.js';
import { codigoDoErp } from '../service/erp.js';
import { ErroValidacao } from '../service/erros.js';
import {
  centavosDoXml,
  eanDoXml,
  instanteDoXml,
  milesimosDoXml,
  validarChaveAcesso,
  type ArquivoXml,
  type ItemNfce,
  type LeituraXml,
} from '../service/nfce.js';
import type { LeitorNfcePorta } from '../service/portas/nfce.js';
import { formatarMilesimos } from '../service/quantidade.js';

const TAMANHO_MAXIMO = 1024 * 1024;
/** 100 = autorizado; 150 = autorizado fora de prazo (contingência). */
const NOTA_AUTORIZADA = new Set(['100', '150']);
/** 135 = registrado e vinculado; 136 = registrado sem vínculo; 155 = cancelamento fora de prazo. */
const EVENTO_REGISTRADO = new Set(['135', '136', '155']);
/** Cancelamento e cancelamento por substituição (NFC-e de contingência trocada por outra). */
const EVENTOS_DE_CANCELAMENTO = new Set(['110111', '110112']);
// O bloco do consumidor (CPF/CNPJ e nome) sai do XML guardado: o app não precisa dele.
const BLOCO_DO_CONSUMIDOR = /<(?:[\w.-]+:)?dest\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?dest>/;

// Valores lidos como texto (sem float); det e detPag sempre como lista, mesmo com um só elemento.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: true,
  ignoreDeclaration: true,
  isArray: (nome) => nome === 'det' || nome === 'detPag',
});

type No = Record<string, unknown>;

/** Lê o XML que o emissor guarda (nfeProc ou procEventoNFe) e devolve a nota, o cancelamento ou o motivo de ignorar. */
export class LeitorNfceXml implements LeitorNfcePorta {
  ler(arquivo: ArquivoXml): LeituraXml {
    const { conteudo } = arquivo;
    if (Buffer.byteLength(conteudo, 'utf8') > TAMANHO_MAXIMO) return ignorar('Arquivo maior que 1 MB');
    // NFC-e não tem DOCTYPE; recusar antes de ler evita entidades montadas para estourar a memória.
    if (/<!DOCTYPE/i.test(conteudo)) return ignorar('XML com DOCTYPE não é aceito');
    if (XMLValidator.validate(conteudo) !== true) return ignorar('XML inválido');

    try {
      const raiz = no(parser.parse(conteudo));
      if (raiz.nfeProc !== undefined) return lerNota(no(raiz.nfeProc), conteudo);
      if (raiz.NFe !== undefined) return ignorar('Nota sem protocolo de autorização: o XML não foi autorizado pela SEFAZ');
      if (raiz.procEventoNFe !== undefined) return lerEvento(no(raiz.procEventoNFe));
      return ignorar('O arquivo não é NFC-e nem cancelamento de NFC-e');
    } catch (erro) {
      if (erro instanceof ErroValidacao) return ignorar(erro.message);
      throw erro;
    }
  }
}

function lerNota(proc: No, conteudo: string): LeituraXml {
  const infNFe = no(no(proc.NFe).infNFe);
  const ide = no(infNFe.ide);
  const modelo = texto(ide.mod);
  if (modelo !== '65') return ignorar(`Documento modelo ${modelo}: não é NFC-e (modelo 65)`);
  if (texto(ide.tpAmb) === '2') return ignorar('Nota de homologação (ambiente de testes da SEFAZ)');
  if (proc.protNFe === undefined) return ignorar('Nota sem protocolo de autorização');

  const protocolo = no(no(proc.protNFe).infProt);
  const situacao = texto(protocolo.cStat);
  if (!NOTA_AUTORIZADA.has(situacao)) return ignorar(`Nota não autorizada pela SEFAZ (cStat ${situacao})`);
  const chave = validarChaveAcesso(texto(infNFe['@_Id']).replace(/^NFe/, ''));
  if (texto(protocolo.chNFe) !== chave) return ignorar('A chave do protocolo não é a chave da nota');

  const avisos: string[] = [];
  const itens = lista(infNFe.det).map((det) => lerItem(no(det), avisos));
  const totais = no(no(infNFe.total).ICMSTot);
  const pagamento = no(infNFe.pag);
  const consumidor = infNFe.dest === undefined ? undefined : no(infNFe.dest);
  const autorizadaEm = textoOpcional(protocolo.dhRecbto);
  const tributos = textoOpcional(totais.vTotTrib);
  const troco = textoOpcional(pagamento.vTroco);

  return {
    tipo: 'nota',
    nota: {
      chave,
      cnpjEmitente: texto(no(infNFe.emit).CNPJ),
      nomeEmitente: texto(no(infNFe.emit).xNome),
      numero: Number(texto(ide.nNF)),
      serie: Number(texto(ide.serie)),
      tipoEmissao: Number(texto(ide.tpEmis)),
      emitidaEm: instanteDoXml(texto(ide.dhEmi)),
      protocolo: texto(protocolo.nProt),
      autorizadaEm: autorizadaEm === null ? null : instanteDoXml(autorizadaEm),
      itens,
      valorProdutosCentavos: centavosDoXml(texto(totais.vProd)).centavos,
      descontoCentavos: centavosDoXml(texto(totais.vDesc)).centavos,
      valorTotalCentavos: centavosDoXml(texto(totais.vNF)).centavos,
      tributosCentavos: tributos === null ? null : centavosDoXml(tributos).centavos,
      pagamentos: lista(pagamento.detPag).map((detalhe) => ({
        forma: texto(no(detalhe).tPag),
        valorCentavos: centavosDoXml(texto(no(detalhe).vPag)).centavos,
      })),
      trocoCentavos: troco === null ? 0 : centavosDoXml(troco).centavos,
      consumidorIdentificado:
        consumidor !== undefined &&
        [consumidor.CPF, consumidor.CNPJ, consumidor.idEstrangeiro].some((documento) => textoOpcional(documento) !== null),
      xmlSemConsumidor: conteudo.replace(BLOCO_DO_CONSUMIDOR, ''),
      avisos,
    },
  };
}

function lerItem(det: No, avisos: string[]): ItemNfce {
  const produto = no(det.prod);
  const numero = Number(texto(det['@_nItem']));
  const quantidade = milesimosDoXml(texto(produto.qCom));
  const unitario = centavosDoXml(texto(produto.vUnCom));
  const bruto = centavosDoXml(texto(produto.vProd)).centavos;
  const desconto = centavosOpcionais(produto.vDesc);
  const outros = centavosOpcionais(produto.vOutro);

  if (quantidade.arredondado) {
    avisos.push(`item ${numero}: quantidade ${texto(produto.qCom)} arredondada para ${formatarMilesimos(quantidade.milesimos)}`);
  }
  if (unitario.arredondado) {
    avisos.push(`item ${numero}: preço unitário ${texto(produto.vUnCom)} arredondado para R$ ${formatarCentavos(unitario.centavos)}`);
  }

  return {
    numero,
    codigo: codigoDoErp(texto(produto.cProd)),
    ean: eanDoXml(textoOpcional(produto.cEAN)),
    descricao: texto(produto.xProd),
    ncm: textoOpcional(produto.NCM),
    cfop: textoOpcional(produto.CFOP),
    unidade: textoOpcional(produto.uCom),
    quantidadeMilesimos: quantidade.milesimos,
    precoUnitarioCentavos: unitario.centavos,
    valorBrutoCentavos: bruto,
    descontoCentavos: desconto,
    outrosCentavos: outros,
    valorLiquidoCentavos: bruto - desconto + outros,
  };
}

function lerEvento(proc: No): LeituraXml {
  const evento = no(no(proc.evento).infEvento);
  const tipo = texto(evento.tpEvento);
  if (!EVENTOS_DE_CANCELAMENTO.has(tipo)) return ignorar(`Evento ${tipo} não é cancelamento`);

  const retorno = proc.retEvento === undefined ? undefined : no(no(proc.retEvento).infEvento);
  const situacao = retorno === undefined ? 'ausente' : texto(retorno.cStat);
  if (retorno === undefined || !EVENTO_REGISTRADO.has(situacao)) {
    return ignorar(`Cancelamento não foi registrado na SEFAZ (cStat ${situacao})`);
  }

  return {
    tipo: 'cancelamento',
    cancelamento: {
      chave: validarChaveAcesso(texto(evento.chNFe)),
      protocolo: textoOpcional(retorno.nProt),
      canceladaEm: instanteDoXml(texto(evento.dhEvento)),
    },
  };
}

function ignorar(motivo: string): LeituraXml {
  return { tipo: 'ignorado', motivo };
}

function no(valor: unknown): No {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new ErroValidacao('Estrutura do XML diferente da NFC-e');
  }
  return valor as No;
}

function lista(valor: unknown): unknown[] {
  if (valor === undefined) return [];
  return Array.isArray(valor) ? valor : [valor];
}

/** Texto obrigatório de um campo (a tag com atributo vira objeto com `#text`). */
function texto(valor: unknown): string {
  const lido = textoOpcional(valor);
  if (lido === null) throw new ErroValidacao('Campo obrigatório ausente no XML da NFC-e');
  return lido;
}

function textoOpcional(valor: unknown): string | null {
  const bruto = typeof valor === 'object' && valor !== null ? (valor as No)['#text'] : valor;
  if (typeof bruto !== 'string' && typeof bruto !== 'number') return null;
  const limpo = String(bruto).trim();
  return limpo === '' ? null : limpo;
}

function centavosOpcionais(valor: unknown): number {
  const lido = textoOpcional(valor);
  return lido === null ? 0 : centavosDoXml(lido).centavos;
}
