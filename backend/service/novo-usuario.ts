import { gerarHashSenha } from '../infraestrutura/senha.js';
import { ErroValidacao } from './erros.js';
import { textoObrigatorio } from './texto.js';
import type { NovoUsuario, PerfilUsuario, Usuario, UsuarioPublico } from './tipos.js';

const TAMANHO_MINIMO_SENHA = 8;
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface DadosNovoUsuario {
  nome: string;
  email: string;
  senha: string;
}

/** Valida os dados de uma conta nova e troca a senha pelo hash. */
export async function prepararUsuario(dados: DadosNovoUsuario, perfil: PerfilUsuario): Promise<NovoUsuario> {
  const nome = textoObrigatorio(dados.nome, 'Nome');
  const email = normalizarEmail(dados.email);
  if (!FORMATO_EMAIL.test(email)) throw new ErroValidacao('E-mail inválido');
  if (dados.senha.length < TAMANHO_MINIMO_SENHA) {
    throw new ErroValidacao(`Senha deve ter no mínimo ${TAMANHO_MINIMO_SENHA} caracteres`);
  }
  return { nome, email, hashSenha: await gerarHashSenha(dados.senha), perfil };
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function paraPublico({ hashSenha: _hashSenha, ...publico }: Usuario): UsuarioPublico {
  return publico;
}
