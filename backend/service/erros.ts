// Erros de negócio. A camada api traduz cada um para o status HTTP correspondente.

export class ErroAplicacao extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = new.target.name;
  }
}

/** Dado de entrada viola uma regra de negócio (HTTP 422). */
export class ErroValidacao extends ErroAplicacao {}

/** Registro procurado não existe (HTTP 404). */
export class ErroNaoEncontrado extends ErroAplicacao {}

/** Registro já existe, ex.: e-mail ou EAN duplicado (HTTP 409). */
export class ErroConflito extends ErroAplicacao {}

/** Credenciais ou token inválidos (HTTP 401). */
export class ErroNaoAutorizado extends ErroAplicacao {}

/** Serviço externo (a IA ou o recorte de fundo) não configurado ou fora do ar (HTTP 503). */
export class ErroIndisponivel extends ErroAplicacao {}
