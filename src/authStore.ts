import { create } from 'zustand'
import { supabase } from './supabaseClient'
import type { Session, User } from '@supabase/supabase-js'

interface AuthState {
  session: Session | null
  user: User | null
  carregando: boolean
  erro: string | null

  init: () => void
  entrar: (email: string, senha: string) => Promise<{ ok: boolean; erro?: string }>
  cadastrar: (email: string, senha: string, nome?: string, tipo?: 'TREINADOR' | 'ESTAGIARIO') => Promise<{ ok: boolean; erro?: string }>
  recuperarSenha: (email: string) => Promise<{ ok: boolean; erro?: string }>
  redefinirSenha: (novaSenha: string) => Promise<{ ok: boolean; erro?: string }>
  /** Sai só deste aparelho. Devolve false se a pessoa desistiu (havia coisa
   *  sem enviar e ela escolheu não sair). */
  sair: () => Promise<boolean>
}

function traduzErro(msg: string): string {
  if (msg.includes('email rate limit') || msg.includes('rate limit')) {
    return 'Muitos e-mails enviados em pouco tempo — aguarde alguns minutos e tente de novo.'
  }
  if (msg.includes('Email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar (abra o link que chegou na sua caixa de entrada).'
  }
  if (msg.includes('Invalid login credentials')) {
    return 'E-mail ou senha incorretos.'
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'Já existe uma conta com esse e-mail. Tente entrar em vez de cadastrar.'
  }
  if (msg.includes('Password should be')) {
    return 'A senha precisa ter pelo menos 6 caracteres.'
  }
  return msg
}

export const useAuthStore = create<AuthState>()((setState) => ({
  session: null,
  user: null,
  carregando: true,
  erro: null,

  init: () => {
    supabase.auth.getSession().then(({ data }) => {
      setState({ session: data.session, user: data.session?.user ?? null, carregando: false })
    })
    supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, user: session?.user ?? null, carregando: false })
    })
  },

  entrar: async (email, senha) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) return { ok: false, erro: traduzErro(error.message) }
    return { ok: true }
  },

  cadastrar: async (email, senha, nome, tipo) => {
    const { error } = await supabase.auth.signUp({
      email,
      password: senha,
      options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}#/auth/login`, data: { ...(nome ? { nome } : {}), ...(tipo ? { tipo } : {}) } },
    })
    if (error) return { ok: false, erro: traduzErro(error.message) }
    return { ok: true }
  },

  recuperarSenha: async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${window.location.pathname}#/auth/redefinir-senha`,
    })
    if (error) return { ok: false, erro: traduzErro(error.message) }
    return { ok: true }
  },

  redefinirSenha: async (novaSenha) => {
    const { error } = await supabase.auth.updateUser({ password: novaSenha })
    if (error) return { ok: false, erro: traduzErro(error.message) }
    return { ok: true }
  },

  sair: async () => {
    // Antes de sair, manda o que ainda não subiu (18/12/2026: vários
    // treinadores podem usar o mesmo aparelho; quando outra conta entra, a
    // cópia local é apagada).
    const { enviarAntesDeSair } = await import('./syncManager')
    const enviado = await enviarAntesDeSair()
    if (!enviado && !window.confirm('Algumas mudanças ainda não foram pra nuvem (parece que está sem internet). Se você sair e outra conta entrar neste aparelho, elas se perdem. Sair mesmo assim?')) {
      return false
    }
    // scope 'local': sai só DESTE aparelho. O padrão desconectava a conta de
    // todos os aparelhos ao mesmo tempo (pedido 18/12/2026).
    await supabase.auth.signOut({ scope: 'local' })
    return true
  },
}))
