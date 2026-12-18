import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cloud, Whistle, GraduationCap } from 'lucide-react'
import { useAuthStore } from '../../authStore'
import { PageTitle, Card, Button, Field, BotaoVoltar } from '../../components/ui'

export default function Cadastro() {
  const { cadastrar } = useAuthStore()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState(false)
  const [carregando, setCarregando] = useState(false)
  // Pedido 18/12/2026 (vários treinadores no mesmo app): quem cria a conta
  // diz se é treinador (entra direto, com o app vazio, só com os times dele)
  // ou estagiário (pede acesso ao treinador dele).
  const [tipo, setTipo] = useState<'TREINADOR' | 'ESTAGIARIO' | null>(null)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!tipo) { setErro('Escolha se você é treinador ou estagiário.'); return }
    setCarregando(true)
    const r = await cadastrar(email, senha, nome.trim() || undefined, tipo)
    setCarregando(false)
    if (!r.ok) { setErro(r.erro ?? 'Erro ao cadastrar.'); return }
    setSucesso(true)
  }

  return (
    <div className="max-w-md mx-auto">
      <BotaoVoltar to="/auth/login" label="Login" />
      <PageTitle icon={<Cloud size={22} />} title="Criar conta" />
      <Card>
        {sucesso ? (
          <div className="text-sm space-y-2">
            <p className="font-bold">Conta criada! ✓</p>
            <p>1. Abra o e-mail que mandamos e toque no link pra confirmar.</p>
            <p>2. Entre no app com seu e-mail e senha.</p>
            {tipo === 'TREINADOR'
              ? <p>3. Pronto: o app abre vazio pra você cadastrar suas escolas, turmas e atletas. Só você vê os seus dados.</p>
              : <p>3. Digite o e-mail do seu treinador e aguarde ele aceitar — o app abre sozinho depois disso.</p>}
          </div>
        ) : (
          <form onSubmit={onSubmit}>
            <div className="text-sm font-semibold mb-2">Você é:</div>
            <div className="grid grid-cols-2 gap-2 mb-4" role="radiogroup" aria-label="Tipo de conta">
              {([
                { id: 'TREINADOR' as const, titulo: 'Treinador', sub: 'Uso o app com os meus times', Icon: Whistle },
                { id: 'ESTAGIARIO' as const, titulo: 'Estagiário', sub: 'Ajudo um treinador (auxiliar)', Icon: GraduationCap },
              ]).map(({ id, titulo, sub, Icon }) => {
                const ativo = tipo === id
                return (
                  <button key={id} type="button" role="radio" aria-checked={ativo} onClick={() => setTipo(id)}
                    className="rounded-xl border p-3 text-left flex flex-col gap-1"
                    style={{ minHeight: 88, borderColor: ativo ? 'var(--rd-gold)' : 'var(--rd-border)', background: ativo ? 'color-mix(in srgb, var(--rd-gold) 14%, transparent)' : 'var(--rd-bg)', borderWidth: ativo ? 2 : 1 }}>
                    <Icon size={20} className={ativo ? 'rd-accent-text' : 'text-[var(--rd-text-dim)]'} />
                    <span className="font-black text-sm">{titulo}</span>
                    <span className="text-[11px] leading-tight text-[var(--rd-text-dim)]">{sub}</span>
                  </button>
                )
              })}
            </div>
            <Field label="Seu nome">
              <input className="rd-input" required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: João Pedro" />
            </Field>
            <Field label="E-mail">
              <input className="rd-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Senha (mínimo 6 caracteres)">
              <input className="rd-input" type="password" required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
            </Field>
            {erro && <p className="text-sm text-red-500 mb-3">{erro}</p>}
            <Button variant="gold" type="submit" className="w-full justify-center" style={{ minHeight: 48 }} disabled={carregando}>{carregando ? 'Criando…' : 'Criar conta'}</Button>
          </form>
        )}
        <Link to="/auth/login" className="inline-block mt-4 text-sm text-[var(--rd-text-dim)] underline">Já tenho conta — entrar</Link>
      </Card>
    </div>
  )
}
