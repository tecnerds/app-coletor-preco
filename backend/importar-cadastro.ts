// Importa os produtos ativos de um CSV de cadastro do ERP numa loja própria, com as mesmas regras
// da importação de vendas (produto sem EAN fica ligado à loja pelo código).
// Uso: npm run importar:cadastro -- <arquivo.csv> --loja <id> --usuario <id> [--completar] [--confirmar]
// Com --completar, não importa: preenche categoria, subcategoria e o código de barras do ERP nos
// produtos já importados, só onde estiver vazio.
// Sem --confirmar, só mostra a prévia e não grava nada.
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadEnvFile } from 'node:process';
import { parseArgs } from 'node:util';
import { criarServicos } from './index.js';
import { abrirBanco } from './infraestrutura/banco.js';
import { lerCadastroCsv, lerDadosErpCsv } from './infraestrutura/cadastro-csv.js';
import { CAMINHO_BANCO_PADRAO } from './infraestrutura/configuracao.js';

if (existsSync('.env')) loadEnvFile();

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    loja: { type: 'string' },
    usuario: { type: 'string' },
    completar: { type: 'boolean', default: false },
    confirmar: { type: 'boolean', default: false },
  },
});
const [caminho] = positionals;
const lojaId = Number(values.loja);
const usuarioId = Number(values.usuario);

if (!caminho || !Number.isInteger(lojaId) || !Number.isInteger(usuarioId)) {
  console.error(
    'Uso: npm run importar:cadastro -- <arquivo.csv> --loja <id> --usuario <id> [--completar] [--confirmar]',
  );
  process.exit(1);
}

const banco = abrirBanco(process.env.CAMINHO_BANCO || CAMINHO_BANCO_PADRAO);
try {
  // A importação não emite token; a configuração do token só completa a composição dos serviços.
  const { importacoes } = criarServicos(banco, { segredoJwt: 'nao-usado', expiracaoToken: '1h' });

  if (values.completar) {
    const resultado = importacoes.completarComErp(lojaId, lerDadosErpCsv(readFileSync(caminho)), values.confirmar);
    console.log(values.confirmar ? 'Preenchido:' : 'Prévia (seria preenchido):', resultado);
    if (!values.confirmar) console.log('Nada foi gravado. Rode de novo com --confirmar para gravar.');
  } else {
    const arquivo = lerCadastroCsv(readFileSync(caminho), basename(caminho));

    const previa = importacoes.previa(lojaId, arquivo);
    console.log('Prévia:', previa.totais);
    if (previa.jaImportado) console.log('Este arquivo já foi importado nesta loja.');
    for (const conflito of previa.conflitos) {
      console.log(`Conflito no código ${conflito.codigoProduto}: ${conflito.mensagem}`);
    }

    if (values.confirmar) {
      console.log('Importado:', importacoes.importar(lojaId, arquivo, usuarioId));
    } else {
      console.log('Nada foi gravado. Rode de novo com --confirmar para importar.');
    }
  }
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
} finally {
  banco.close();
}
