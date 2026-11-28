// Perfil Estagiário/Auxiliar (pedido do Rafael, 28/11/2026):
// "Eles vão poder criar uma conta normal e vão poder olhar tudo somente da
// escola que eu autorizar eles. Então da H10 só pode ver coisas da H10, vão
// poder ter acesso a scout, estatística, perfil do aluno, aba de escola (só
// mostrando a escola que ele pertence) e poder ajustar o inventário."
//
// Como funciona:
// * O treinador cadastra o estagiário pelo e-mail (Configurações →
//   Estagiários) e marca as escolas liberadas. Isso fica na tabela
//   `estagiarios` do banco.
// * Quem entra com uma conta cadastrada ali vira ESTAGIÁRIO: o aparelho puxa
//   os dados da conta do treinador, e o próprio banco (regras de acesso) só
//   devolve o que é das escolas liberadas.
// * No aparelho do estagiário só o inventário e o scout (partidas) podem ser
//   mudados; o resto é só leitura (trava no store + telas sem botões de
//   editar + o banco recusa).
import { create } from 'zustand'
import { supabase } from './supabaseClient'

export type Papel = 'DONO' | 'ESTAGIARIO'

export interface PerfilAcesso {
  papel: Papel
  /** Conta do treinador de quem os dados são lidos (só pro estagiário). */
  donoId?: string
  /** Escolas liberadas (ids). */
  escolas: string[]
  nome?: string
}

export const PERFIL_DONO: PerfilAcesso = { papel: 'DONO', escolas: [] }

// --- Telas que o estagiário pode abrir ---
// Início, Escolas (só as liberadas), turma, perfil da atleta, inventário,
// jogos já feitos (Histórico + Relatório = scout), Estatísticas e
// Configurações (pra poder sair da conta). Scout ao vivo liberado em
// 28/11/2026 14h25 ("Ele pode fazer o scout ao vivo sim").
const ROTAS_PERMITIDAS = [
  /^\/$/,
  /^\/escolas\/?$/,
  /^\/escolas\/[^/]+\/?$/,
  /^\/escolas\/[^/]+\/inventario\/?$/,
  /^\/turmas\/[^/]+\/?$/,
  /^\/atletas\/[^/]+\/?$/,
  /^\/historico\/?$/,
  /^\/relatorio\/[^/]+\/?$/,
  /^\/scout\/[^/]+\/?$/,
  /^\/estatisticas\/?$/,
  /^\/configuracoes\/?$/,
  /^\/auth\//,
]

export function rotaPermitidaEstagiario(caminho: string): boolean {
  return ROTAS_PERMITIDAS.some((r) => r.test(caminho))
}

// --- Trava de edição ---
// Partes do estado que o estagiário pode mudar no aparelho: inventário,
// scout (partidas) e jogos agendados (ao começar o scout o jogo sai da lista).
const CHAVES_EDITAVEIS = new Set(['inventario', 'partidas', 'jogosAgendados'])

/** Fica só com o que o estagiário pode mudar. */
export function filtrarMudancaEstagiario<T extends Record<string, unknown>>(mudanca: T): Partial<T> {
  const saida: Partial<T> = {}
  for (const k of Object.keys(mudanca)) {
    if (CHAVES_EDITAVEIS.has(k)) (saida as Record<string, unknown>)[k] = mudanca[k]
  }
  return saida
}

/** Itens de inventário que o estagiário pode mandar pra nuvem: só os das
 *  escolas liberadas. */
export function inventarioDoEstagiario<T extends { escolaId: string }>(itens: T[], escolas: string[]): T[] {
  const liberadas = new Set(escolas)
  return itens.filter((i) => liberadas.has(i.escolaId))
}

/** Escolhe o cadastro que vale pra essa conta entre as linhas lidas da
 *  tabela `estagiarios`. Linha da própria conta (o treinador se cadastrou
 *  sem querer) não conta. */
export function perfilDasLinhas(
  linhas: Array<{ owner_id: string; escolas: string[] | null; nome?: string | null; email: string; ativo?: boolean }>,
  meuId: string,
  meuEmail: string,
): PerfilAcesso {
  const email = meuEmail.trim().toLowerCase()
  const valida = linhas.find((l) => l.owner_id !== meuId && l.email === email && l.ativo !== false && (l.escolas?.length ?? 0) > 0)
  if (!valida) return PERFIL_DONO
  return { papel: 'ESTAGIARIO', donoId: valida.owner_id, escolas: [...(valida.escolas ?? [])], nome: valida.nome ?? undefined }
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizarEmail(email))
}

// --- Guarda o perfil no aparelho (pra abrir certo mesmo sem internet) ---
const CHAVE = 'rdsports-perfil-acesso'

function lerGuardado(): PerfilAcesso {
  try {
    const raw = localStorage.getItem(CHAVE)
    if (!raw) return PERFIL_DONO
    const p = JSON.parse(raw) as PerfilAcesso
    return p.papel === 'ESTAGIARIO' && p.donoId ? p : PERFIL_DONO
  } catch {
    return PERFIL_DONO
  }
}

function guardar(p: PerfilAcesso) {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)) } catch { /* sem armazenamento: segue só na memória */ }
}

interface PerfilState extends PerfilAcesso {
  definir: (p: PerfilAcesso) => void
}

export const usePerfil = create<PerfilState>()((set) => ({
  ...lerGuardado(),
  definir: (p) => {
    guardar(p)
    set({ papel: p.papel, donoId: p.donoId, escolas: p.escolas, nome: p.nome })
  },
}))

/** true quando a conta logada é de estagiário. */
export function useEhEstagiario(): boolean {
  return usePerfil((s) => s.papel === 'ESTAGIARIO')
}

/** Pergunta ao banco se essa conta é de estagiário. Sem internet (ou se der
 *  erro), devolve `null` e o aparelho continua com o perfil que já tinha. */
export async function descobrirPerfil(): Promise<PerfilAcesso | null> {
  const { data: u } = await supabase.auth.getUser()
  const user = u.user
  if (!user?.email) return null
  const { data, error } = await supabase
    .from('estagiarios')
    .select('owner_id, escolas, nome, email, ativo')
    .eq('email', user.email.trim().toLowerCase())
  if (error) {
    // Tabela ainda não existe no banco = ninguém é estagiário ainda.
    if (/estagiarios/.test(error.message) && /(does not exist|schema cache|not find)/i.test(error.message)) return PERFIL_DONO
    return null
  }
  const perfil = perfilDasLinhas(data ?? [], user.id, user.email)
  if (perfil.papel === 'ESTAGIARIO') {
    // Proteção: conta que já tem escolas próprias é de treinador e nunca vira
    // estagiário (senão o aparelho apagaria os dados dela pra entrar no modo
    // estagiário).
    const { data: proprias, error: erroProprias } = await supabase.from('escolas').select('id').eq('owner_id', user.id).limit(1)
    if (erroProprias) return null
    if (proprias && proprias.length) return PERFIL_DONO
  }
  return perfil
}
