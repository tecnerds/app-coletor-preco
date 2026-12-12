// Importa numa loja própria as NFC-e de uma pasta extraída pelo Gerenciador de XML do emissor (Alterdata),
// incluindo as subpastas (Autorizados, Cancelados...). Cada item vira venda no estoque, o último preço do
// dia vira o preço do caixa, e o EAN e o NCM que faltam no cadastro vêm da nota. Importar a mesma pasta de
// novo não duplica nada.
// Uso: npm run importar:nfce -- <pasta> --loja <id> --usuario <id> [--confirmar]
// Sem --confirmar, só mostra a prévia e não grava nada.
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { parseArgs } from 'node:util';
import { criarServicos } from './index.js';
import { abrirBanco } from './infraestrutura/banco.js';
import { CAMINHO_BANCO_PADRAO } from './infraestrutura/configuracao.js';
import { lerPastaXml } from './infraestrutura/pasta-xml.js';
import { formatarCnpj, type PreviaNfce } from './service/nfce.js';

if (existsSync('.env')) loadEnvFile();

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    loja: { type: 'string' },
    usuario: { type: 'string' },
    confirmar: { type: 'boolean', default: false },
  },
});
const [pasta] = positionals;
const lojaId = Number(values.loja);
const usuarioId = Number(values.usuario);

if (!pasta || !Number.isInteger(lojaId) || !Number.isInteger(usuarioId)) {
  console.error('Uso: npm run importar:nfce -- <pasta> --loja <id> --usuario <id> [--confirmar]');
  process.exit(1);
}

const LIMITE_EXEMPLOS = 10;
const reais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (valor: number) => valor.toLocaleString('pt-BR');

function mostrarPrevia(previa: PreviaNfce): void {
  if (previa.cnpjEmitente) {
    const novo = previa.cnpjNovoNaLoja ? ' (será gravado na loja)' : '';
    console.log(`CNPJ do emitente: ${formatarCnpj(previa.cnpjEmitente)}${novo}`);
  }
  const { notas } = previa;
  console.log(
    `Notas novas: ${numero(notas.novas)} · canceladas no lote: ${numero(notas.canceladas)} · ` +
      `já importadas: ${numero(notas.jaImportadas)} · cancelamentos de notas já importadas: ${numero(notas.cancelamentosDeImportadas)}`,
  );
  if (previa.periodo) console.log(`Período: ${previa.periodo.inicio} a ${previa.periodo.fim}`);
  console.log(`Valor: ${reais(previa.valorTotalCentavos)} em ${numero(previa.itens)} itens`);
  console.log(`Produtos do cadastro: ${numero(previa.produtos.existentes)} · novos: ${numero(previa.produtos.novos)}`);
  console.log(
    `EANs que voltam ao cadastro: ${numero(previa.eansRecuperados.length)} · NCMs preenchidos: ${numero(previa.ncmsPreenchidos)}`,
  );
  for (const recuperado of previa.eansRecuperados.slice(0, LIMITE_EXEMPLOS)) {
    console.log(`  ${recuperado.codigo} ${recuperado.nome}: ${recuperado.ean}`);
  }
  if (previa.eansRecuperados.length > LIMITE_EXEMPLOS) {
    console.log(`  ... e mais ${numero(previa.eansRecuperados.length - LIMITE_EXEMPLOS)}`);
  }

  if (previa.divergencias.length > 0) console.log(`Divergências de EAN (não gravadas): ${previa.divergencias.length}`);
  for (const divergencia of previa.divergencias) {
    console.log(`  ${divergencia.codigo} ${divergencia.nome}: EAN ${divergencia.ean}: ${divergencia.motivo}`);
  }
  for (const faltando of previa.numerosFaltando) {
    const numeros = faltando.de === faltando.ate ? `${faltando.de}` : `${faltando.de} a ${faltando.ate}`;
    console.log(`Faltam na série ${faltando.serie} os números ${numeros}`);
  }
  if (previa.ignorados.length > 0) console.log(`Arquivos ignorados: ${previa.ignorados.length}`);
  for (const ignorado of previa.ignorados) console.log(`  ${ignorado.arquivo}: ${ignorado.motivo}`);
  for (const aviso of previa.avisos) console.log(`Aviso em ${aviso.arquivo}: ${aviso.mensagem}`);
}

const banco = abrirBanco(process.env.CAMINHO_BANCO || CAMINHO_BANCO_PADRAO);
try {
  // A importação não emite token; a configuração do token só completa a composição dos serviços.
  const { nfce } = criarServicos(banco, { segredoJwt: 'nao-usado', expiracaoToken: '1h' });
  const arquivos = lerPastaXml(pasta);
  console.log(`${numero(arquivos.length)} arquivo(s) XML em ${pasta}`);

  mostrarPrevia(nfce.previa(lojaId, arquivos));
  if (values.confirmar) {
    console.log('Importado:', nfce.importar(lojaId, arquivos, usuarioId));
  } else {
    console.log('Nada foi gravado. Rode de novo com --confirmar para importar.');
  }
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
} finally {
  banco.close();
}
