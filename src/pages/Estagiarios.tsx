// Tela "Estagiários" (Configurações → Estagiários), pedido 28/11/2026.
// O treinador cadastra o e-mail da conta do estagiário e marca quais escolas
// ele pode ver. Fica direto no banco (tabela `estagiarios`), então precisa de
// internet — não passa pela sincronização do aparelho.
import { useEffect, useState } from 'react'
import { UserCog, Plus, Trash2, Check, School, Info } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { useStore } from '../store'
import { useAuthStore } from '../authStore'
import { PageTitle, Card, Button, Field, BotaoVoltar, EmptyState } from '../components/ui'
import { normalizarEmail, emailValido } from '../estagiario'

interface LinhaEstagiario {
  id: string
  email: string
  nome: string | null
  escolas: string[]
  ativo: boolean
}

function EscolhaEscolas({ escolhidas, onTrocar }: { escolhidas: string[]; onTrocar: (ids: string[]) => void }) {
  const escolas = useStore((s) => s.escolas).filter((e) => !e.deletedAt)
  return (
    <div className="flex flex-wrap gap-2">
      {escolas.map((e) => {
        const marcada = escolhidas.includes(e.id)
        return (
          <button
            key={e.id}
            type="button"
            aria-pressed={marcada}
            onClick={() => onTrocar(marcada ? escolhidas.filter((x) => x !== e.id) : [...escolhidas, e.id])}
            className={`rd-btn text-sm ${marcada ? 'rd-btn-gold' : ''}`}
            style={{ minHeight: 44 }}
          >
            {marcada ? <Check size={16} /> : <School size={16} />} {e.nome}
          </button>
        )
      })}
    </div>
  )
}

export default function Estagiarios() {
  const user = useAuthStore((s) => s.user)
  const escolas = useStore((s) => s.escolas)
  const [lista, setLista] = useState<LinhaEstagiario[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [novasEscolas, setNovasEscolas] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  async function carregar() {
    if (!user) return
    const { data, error } = await supabase
      .from('estagiarios').select('id, email, nome, escolas, ativo')
      .eq('owner_id', user.id).order('created_at')
    if (error) { setErro('Não deu pra carregar os estagiários agora. Confira a internet e tente de novo.'); return }
    setErro(null)
    setLista((data ?? []) as LinhaEstagiario[])
  }
  useEffect(() => { void carregar() }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function adicionar() {
    setAviso(null)
    const e = normalizarEmail(email)
    if (!emailValido(e)) { setAviso('Digite o e-mail da conta do estagiário.'); return }
    if (e === normalizarEmail(user?.email ?? '')) { setAviso('Esse é o seu próprio e-mail.'); return }
    if (novasEscolas.length === 0) { setAviso('Marque pelo menos uma escola.'); return }
    setSalvando(true)
    const { error } = await supabase.from('estagiarios').insert({ email: e, nome: nome.trim() || null, escolas: novasEscolas })
    setSalvando(false)
    if (error) {
      setAviso(/duplicate|unique/i.test(error.message) ? 'Esse e-mail já está cadastrado.' : 'Não deu pra salvar agora. Confira a internet e tente de novo.')
      return
    }
    setNome(''); setEmail(''); setNovasEscolas([])
    setAviso('Estagiário cadastrado ✓')
    await carregar()
  }

  async function alterar(id: string, patch: Partial<LinhaEstagiario>) {
    setLista((l) => l?.map((x) => (x.id === id ? { ...x, ...patch } : x)) ?? l)
    const { error } = await supabase.from('estagiarios').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { setErro('Não deu pra salvar a mudança. Confira a internet.'); await carregar() }
  }

  async function remover(x: LinhaEstagiario) {
    if (!confirm(`Tirar o acesso de ${x.nome || x.email}? No próximo minuto o app dele deixa de mostrar os dados.`)) return
    setLista((l) => l?.filter((y) => y.id !== x.id) ?? l)
    const { error } = await supabase.from('estagiarios').delete().eq('id', x.id)
    if (error) { setErro('Não deu pra remover agora. Confira a internet.'); await carregar() }
  }

  const nomeEscola = (id: string) => escolas.find((e) => e.id === id)?.nome ?? 'Escola apagada'

  return (
    <div>
      <BotaoVoltar to="/configuracoes" label="Configurações" />
      <PageTitle icon={<UserCog size={24} />} title="Estagiários" subtitle="Quem pode ver qual escola" />

      {!user ? (
        <EmptyState icon={<UserCog size={40} />} text="Entre na sua conta pra cadastrar estagiários." />
      ) : (
        <>
          <Card className="mb-4">
            <div className="flex gap-2 text-sm">
              <Info size={18} className="rd-accent-text shrink-0 mt-0.5" />
              <div>
                <p className="font-bold mb-1">Como funciona</p>
                <ol className="list-decimal pl-4 space-y-0.5 text-[var(--rd-text-dim)]">
                  <li>O estagiário cria uma conta normal no app e confirma o e-mail.</li>
                  <li>Você cadastra aqui o e-mail dele e marca a escola.</li>
                  <li>Ele abre o app e já vê só aquela escola: jogos, estatísticas e perfil das atletas. Ele pode fazer o scout ao vivo e ajustar o inventário.</li>
                </ol>
              </div>
            </div>
          </Card>

          <Card className="mb-5">
            <div className="font-bold mb-3 flex items-center gap-2"><Plus size={18} className="rd-accent-text" /> Novo estagiário</div>
            <div className="grid sm:grid-cols-2 gap-x-3">
              <Field label="Nome">
                <input className="rd-input" placeholder="Ex.: João" value={nome} onChange={(e) => setNome(e.target.value)} />
              </Field>
              <Field label="E-mail da conta dele">
                <input className="rd-input" type="email" inputMode="email" autoCapitalize="none" placeholder="joao@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
            </div>
            <span className="block text-sm font-medium mb-2">Escola(s) liberada(s)</span>
            <EscolhaEscolas escolhidas={novasEscolas} onTrocar={setNovasEscolas} />
            <Button variant="gold" className="mt-4 w-full justify-center" style={{ minHeight: 48 }} onClick={adicionar} disabled={salvando}>
              <Plus size={16} /> {salvando ? 'Salvando…' : 'Cadastrar estagiário'}
            </Button>
            {aviso && <p className="text-sm mt-2 text-center" role="status">{aviso}</p>}
          </Card>

          {erro && <p className="text-sm mb-3" style={{ color: 'var(--rd-erro)' }}>{erro}</p>}

          {lista === null ? (
            !erro && <p className="text-sm text-[var(--rd-text-dim)]">Carregando…</p>
          ) : lista.length === 0 ? (
            <EmptyState icon={<UserCog size={40} />} text="Nenhum estagiário cadastrado ainda." />
          ) : (
            <div className="grid gap-3">
              {lista.map((x) => (
                <Card key={x.id} style={x.ativo ? undefined : { opacity: 0.6 }}>
                  <div className="flex items-start gap-2 mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold truncate">{x.nome || x.email}</div>
                      {x.nome && <div className="text-xs text-[var(--rd-text-dim)] truncate">{x.email}</div>}
                      <div className="text-xs mt-0.5">
                        {x.ativo ? `Vê: ${x.escolas.map(nomeEscola).join(', ') || 'nenhuma escola'}` : 'Acesso pausado'}
                      </div>
                    </div>
                    <Button variant="danger" onClick={() => remover(x)} aria-label={`Remover ${x.nome || x.email}`}><Trash2 size={16} /></Button>
                  </div>
                  <EscolhaEscolas escolhidas={x.escolas} onTrocar={(ids) => alterar(x.id, { escolas: ids })} />
                  <label className="flex items-center gap-2 mt-3 text-sm font-medium" style={{ minHeight: 44 }}>
                    <input type="checkbox" className="w-5 h-5" checked={x.ativo} onChange={(e) => alterar(x.id, { ativo: e.target.checked })} />
                    Acesso ativo
                  </label>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
