import { normalizarParaBusca } from './texto.js';

/**
 * Abreviações do cadastro do ERP, para "biscoito" achar "BISC. VILMA".
 *
 * Só entra aqui o que tem um sentido só nos nomes dos produtos. Para incluir uma, escreva sem acento e
 * em minúsculas; quando a palavra varia ("plástico", "plástica"), ponha as duas formas.
 * Se o sentido muda conforme o lugar no nome, use REGRAS_DE_CONTEXTO.
 */
const ABREVIACOES = new Map<string, string>(
  Object.entries({
    // Tipo do produto
    abs: 'absorvente',
    achoc: 'achocolatado',
    adoc: 'adocante',
    amac: 'amaciante',
    apar: 'aparelho',
    azeito: 'azeitona',
    band: 'bandeja',
    beb: 'bebida',
    bisc: 'biscoito',
    cerv: 'cerveja',
    choc: 'chocolate',
    cobert: 'cobertura',
    cond: 'condicionador',
    conj: 'conjunto',
    deseng: 'desengordurante',
    desinf: 'desinfetante',
    desod: 'desodorante',
    det: 'detergente',
    deterg: 'detergente',
    hamb: 'hamburguer',
    hidr: 'hidratante',
    inset: 'inseticida',
    iog: 'iogurte',
    ling: 'linguica',
    mist: 'mistura',
    pap: 'papel',
    pip: 'pipoca',
    prend: 'prendedor',
    q: 'queijo',
    refri: 'refrigerante',
    refrig: 'refrigerante',
    req: 'requeijao',
    sab: 'sabonete',
    shamp: 'shampoo',
    // Sabor, tipo e embalagem
    aero: 'aerosol',
    alc: 'alcool',
    alum: 'aluminio',
    baun: 'baunilha',
    bov: 'bovino bovina',
    churr: 'churrasco',
    conc: 'concentrado',
    cong: 'congelado',
    crem: 'cremoso',
    desc: 'descartavel',
    descart: 'descartavel',
    ext: 'extra',
    gel: 'gelatina',
    hig: 'higienico',
    inst: 'instantaneo instantanea',
    lact: 'lactea',
    liq: 'liquido liquida',
    mor: 'morango',
    perf: 'perfumado',
    pim: 'pimenta',
    plast: 'plastico plastica',
    quim: 'quimico',
    ral: 'ralado',
    rech: 'recheado',
    term: 'termica',
    trad: 'tradicional',
    trat: 'tratamento',
    vde: 'verde',
    virg: 'virgem',
  }),
);

/** Abreviações cujo sentido depende da posição ou da palavra vizinha. Valem na ordem, antes do dicionário. */
const REGRAS_DE_CONTEXTO: { trecho: RegExp; por: string; /** Só em nomes assim. */ em?: RegExp }[] = [
  // "SARDINHA 125G M. TOMATE" é molho; "M.TODESCHINI" é macarrão; "SPRAY M. PRIME" não é nenhum dos dois.
  { trecho: /\bm\.\s*tomate/, por: 'molho de tomate' },
  { trecho: /^m\./, por: 'macarrao ' },
  { trecho: /\bmac\.\s*inst\b\.?/, por: 'macarrao instantaneo ' },
  // No meio do nome, "MAC." é a escova dental macia.
  { trecho: /^mac\./, por: 'macarrao ' },
  { trecho: /^esc\.\s*dental/, por: 'escova dental' },
  { trecho: /^ref\./, por: 'refrigerante ' },
  { trecho: /^acucar ref\./, por: 'acucar refinado ' },
  { trecho: /^salg\./, por: 'salgadinho ' },
  { trecho: /\bsalg\./, por: 'salgado ' },
  { trecho: /\bcer\.\s*mat\./, por: 'cereal matinal ' },
  { trecho: /^cer\./, por: 'cerveja ' },
  { trecho: /^temp\./, por: 'tempero ' },
  { trecho: /\btemp\./, por: 'temperado temperada ' },
  { trecho: /^limp\./, por: 'limpador ' },
  { trecho: /\blimp\./, por: 'limpeza ' },
  { trecho: /\bcr\.\s*cracker/, por: 'cream cracker' },
  { trecho: /^cr\./, por: 'creme ' },
  { trecho: /\bleit\.\s*cond\./, por: 'leite condensado ' },
  { trecho: /^ins\./, por: 'inseticida ' },
  { trecho: /\bsol\./, por: 'soluvel ', em: /^cafe/ },
  { trecho: /\bsol\./, por: 'solido ', em: /^atum/ },
  { trecho: /\be\.\s*virg/, por: 'extra virg' },
  { trecho: /(zero |s\/)lact\./, por: '$1lactose ' },
  // "INT." também é "inteiro" (palmito, cogumelo) e "intenso" (amaciante).
  { trecho: /\bint\./, por: 'integral ', em: /^(pao|leite|iog|bisc|mac|arroz|suco|farinha)/ },
  // "CHOC" também aparece sem ponto: "RECH. CHOC/COCO".
  { trecho: /\bchoc\b(?!\.)/, por: 'chocolate' },
];

/** O nome com as abreviações conhecidas escritas por extenso, em minúsculas e sem acento. */
export function nomePorExtenso(nomeDoCadastro: string): string {
  const nome = normalizarParaBusca(nomeDoCadastro);
  const comContexto = REGRAS_DE_CONTEXTO.reduce(
    (texto, { trecho, por, em }) => (em && !em.test(nome) ? texto : texto.replace(trecho, por)),
    nome,
  );
  return comContexto
    .replace(/\b([a-z]+)\./g, (tudo, abreviacao: string) => {
      const palavra = ABREVIACOES.get(abreviacao);
      return palavra ? `${palavra} ` : tudo;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Diz se uma palavra digitada (já normalizada, ver termosDeBusca) casa com o nome do produto.
 * No nome como está no cadastro vale qualquer trecho. Por extenso, só o começo da palavra: senão
 * "cola" acharia todo "CHOC.", porque "chocolate" contém "cola".
 */
export function nomeContemTermo(nome: string, termo: string): boolean {
  if (normalizarParaBusca(nome).includes(termo)) return true;
  return nomePorExtenso(nome)
    .split(/[^a-z0-9]+/)
    .some((palavra) => palavra.startsWith(termo));
}
