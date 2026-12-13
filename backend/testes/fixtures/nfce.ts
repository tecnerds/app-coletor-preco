// XMLs de NFC-e inventados para os testes, no leiaute 4.00 que o emissor grava (nfeProc com protocolo,
// assinatura e QR code). CNPJs de exemplo e chaves com dígito verificador válido; nenhuma nota real.

export const CNPJ_LOJA = '11222333000181';
export const CNPJ_OUTRO = '44555666000181';

export interface ItemXml {
  cProd: string;
  cEAN?: string;
  xProd: string;
  NCM?: string;
  CFOP?: string;
  uCom?: string;
  qCom: string;
  vUnCom: string;
  vProd: string;
  vDesc?: string;
  vOutro?: string;
}

export interface DadosChave {
  numero: number;
  /** Código IBGE da UF (padrão 33, Rio de Janeiro). */
  uf?: string;
  serie?: number;
  cnpj?: string;
  modelo?: '65' | '55';
  tipoEmissao?: 1 | 9;
  anoMes?: string;
}

export interface OpcoesNfceXml extends DadosChave {
  dhEmi: string;
  itens: ItemXml[];
  ambiente?: 1 | 2;
  pagamentos?: { tPag: string; vPag: string }[];
  troco?: string;
  consumidor?: { cpf: string; nome: string };
  cStat?: string;
  /** Sem protocolo, como o XML assinado antes de ir para a SEFAZ. */
  semProtocolo?: boolean;
  nomeEmitente?: string;
}

/** Chave de acesso da nota, com o dígito verificador calculado. */
export function chaveDe(dados: DadosChave): string {
  const semDigito =
    (dados.uf ?? '33') +
    (dados.anoMes ?? '2611') +
    (dados.cnpj ?? CNPJ_LOJA) +
    (dados.modelo ?? '65') +
    String(dados.serie ?? 1).padStart(3, '0') +
    String(dados.numero).padStart(9, '0') +
    String(dados.tipoEmissao ?? 1) +
    codigoNumerico(dados.numero);
  return semDigito + digitoVerificador(semDigito);
}

export function xmlNfce(opcoes: OpcoesNfceXml): string {
  const chave = chaveDe(opcoes);
  const totalProdutos = soma(opcoes.itens.map((item) => item.vProd));
  const totalDesconto = soma(opcoes.itens.map((item) => item.vDesc ?? '0.00'));
  const totalOutros = soma(opcoes.itens.map((item) => item.vOutro ?? '0.00'));
  const totalNota = totalProdutos - totalDesconto + totalOutros;
  const pagamentos = opcoes.pagamentos ?? [{ tPag: '01', vPag: reais(totalNota) }];
  const ambiente = opcoes.ambiente ?? 1;

  const itens = opcoes.itens
    .map(
      (item, indice) => `<det nItem="${indice + 1}"><prod><cProd>${item.cProd}</cProd><cEAN>${item.cEAN ?? 'SEM GTIN'}</cEAN><xProd>${item.xProd}</xProd><NCM>${item.NCM ?? '21069090'}</NCM><CFOP>${item.CFOP ?? '5102'}</CFOP><uCom>${item.uCom ?? 'UN'}</uCom><qCom>${item.qCom}</qCom><vUnCom>${item.vUnCom}</vUnCom><vProd>${item.vProd}</vProd><cEANTrib>${item.cEAN ?? 'SEM GTIN'}</cEANTrib><uTrib>${item.uCom ?? 'UN'}</uTrib><qTrib>${item.qCom}</qTrib><vUnTrib>${item.vUnCom}</vUnTrib>${item.vDesc ? `<vDesc>${item.vDesc}</vDesc>` : ''}${item.vOutro ? `<vOutro>${item.vOutro}</vOutro>` : ''}<indTot>1</indTot></prod><imposto><vTotTrib>1.00</vTotTrib><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS><PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISOutr></PIS><COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS></imposto></det>`,
    )
    .join('');

  const consumidor = opcoes.consumidor
    ? `<dest><CPF>${opcoes.consumidor.cpf}</CPF><xNome>${opcoes.consumidor.nome}</xNome><indIEDest>9</indIEDest></dest>`
    : '';

  const protocolo = opcoes.semProtocolo
    ? ''
    : `<protNFe versao="4.00"><infProt><tpAmb>${ambiente}</tpAmb><verAplic>SVRS202611011200</verAplic><chNFe>${chave}</chNFe><dhRecbto>${opcoes.dhEmi}</dhRecbto><nProt>3332600${String(opcoes.numero).padStart(8, '0')}</nProt><digVal>ZmFrZURpZ1ZhbA==</digVal><cStat>${opcoes.cStat ?? '100'}</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe>`;

  const nota = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${chave}" versao="4.00"><ide><cUF>33</cUF><cNF>${codigoNumerico(opcoes.numero)}</cNF><natOp>VENDA</natOp><mod>${opcoes.modelo ?? '65'}</mod><serie>${opcoes.serie ?? 1}</serie><nNF>${opcoes.numero}</nNF><dhEmi>${opcoes.dhEmi}</dhEmi><tpNF>1</tpNF><idDest>1</idDest><cMunFG>3301009</cMunFG><tpImp>4</tpImp><tpEmis>${opcoes.tipoEmissao ?? 1}</tpEmis><cDV>${chave.at(-1)}</cDV><tpAmb>${ambiente}</tpAmb><finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>Emissor de teste 1.0</verProc></ide><emit><CNPJ>${opcoes.cnpj ?? CNPJ_LOJA}</CNPJ><xNome>${opcoes.nomeEmitente ?? 'MERCADO EXEMPLO LTDA'}</xNome><xFant>MERCADO EXEMPLO</xFant><enderEmit><xLgr>RUA DE TESTE</xLgr><nro>100</nro><xBairro>CENTRO</xBairro><cMun>3301009</cMun><xMun>CAMPOS DOS GOYTACAZES</xMun><UF>RJ</UF><CEP>28000000</CEP></enderEmit><IE>12345678</IE><CRT>1</CRT></emit>${consumidor}${itens}<total><ICMSTot><vBC>0.00</vBC><vICMS>0.00</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.00</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${reais(totalProdutos)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>${reais(totalDesconto)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS><vOutro>${reais(totalOutros)}</vOutro><vNF>${reais(totalNota)}</vNF><vTotTrib>${reais(opcoes.itens.length * 100)}</vTotTrib></ICMSTot></total><transp><modFrete>9</modFrete></transp><pag>${pagamentos.map((pagamento) => `<detPag><indPag>0</indPag><tPag>${pagamento.tPag}</tPag><vPag>${pagamento.vPag}</vPag></detPag>`).join('')}${opcoes.troco ? `<vTroco>${opcoes.troco}</vTroco>` : ''}</pag><infAdic><infCpl>PROCON: Tel 151</infCpl></infAdic></infNFe><infNFeSupl><qrCode><![CDATA[https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=${chave}|2|${ambiente}|1|0000000000000000000000000000000000000000]]></qrCode><urlChave>www.fazenda.rj.gov.br/nfce/consulta</urlChave></infNFeSupl>${ASSINATURA}</NFe>`;

  return `<?xml version="1.0" encoding="UTF-8"?>${opcoes.semProtocolo ? nota : `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${nota}${protocolo}</nfeProc>`}`;
}

export interface OpcoesCancelamentoXml {
  chave: string;
  dhEvento: string;
  tpEvento?: string;
  cStat?: string;
  nProt?: string;
}

export function xmlCancelamento(opcoes: OpcoesCancelamentoXml): string {
  const tpEvento = opcoes.tpEvento ?? '110111';
  const cnpj = opcoes.chave.slice(6, 20);
  return `<?xml version="1.0" encoding="UTF-8"?><procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><evento versao="1.00"><infEvento Id="ID${tpEvento}${opcoes.chave}01"><cOrgao>33</cOrgao><tpAmb>1</tpAmb><CNPJ>${cnpj}</CNPJ><chNFe>${opcoes.chave}</chNFe><dhEvento>${opcoes.dhEvento}</dhEvento><tpEvento>${tpEvento}</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>333260000000000</nProt><xJust>Cliente desistiu da compra no caixa</xJust></detEvento></infEvento>${ASSINATURA}</evento><retEvento versao="1.00"><infEvento><tpAmb>1</tpAmb><verAplic>SVRS202611011200</verAplic><cOrgao>33</cOrgao><cStat>${opcoes.cStat ?? '135'}</cStat><xMotivo>Evento registrado e vinculado a NF-e</xMotivo><chNFe>${opcoes.chave}</chNFe><tpEvento>${tpEvento}</tpEvento><nSeqEvento>1</nSeqEvento><dhRegEvento>${opcoes.dhEvento}</dhRegEvento><nProt>${opcoes.nProt ?? '333260000009999'}</nProt></infEvento></retEvento></procEventoNFe>`;
}

const ASSINATURA =
  '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/><SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"/></SignedInfo><SignatureValue>YXNzaW5hdHVyYS1kZS10ZXN0ZQ==</SignatureValue></Signature>';

function codigoNumerico(numero: number): string {
  return String((numero * 7919 + 13) % 100_000_000).padStart(8, '0');
}

function digitoVerificador(semDigito: string): string {
  let total = 0;
  for (let posicao = 0; posicao < semDigito.length; posicao++) {
    total += Number(semDigito[semDigito.length - 1 - posicao]) * (2 + (posicao % 8));
  }
  const resto = total % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

function soma(valores: string[]): number {
  return valores.reduce((total, valor) => total + Math.round(Number(valor) * 100), 0);
}

function reais(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;
}
