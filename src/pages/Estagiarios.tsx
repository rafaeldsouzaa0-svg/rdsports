// Tela "Estagiários" (Configurações → Estagiários), pedido 28/11/2026.
// O treinador cadastra o e-mail da conta do estagiário e marca quais escolas
// ele pode ver. Fica direto no banco (tabela `estagiarios`), então precisa de
// internet — não passa pela sincronização do aparelho.
import { useEffect, useState } from 'react'
import { UserCog, Plus, Trash2, Check, School, Info, Hourglass, X } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { useStore } from '../store'
import { useAuthStore } from '../authStore'
import { PageTitle, Card, Button, Field, BotaoVoltar, EmptyState } from '../components/ui'
import { normalizarEmail, emailValido } from '../estagiario'

interface Pedido {
  user_id: string
  email: string
  nome: string | null
  status: 'PENDENTE' | 'RECUSADO'
  created_at: string
}

/** Um pedido de acesso: escolhe a(s) escola(s) e aceita, ou recusa. */
function CartaoPedido({ pedido, onAceitar, onRecusar }: { pedido: Pedido; onAceitar: (escolas: string[]) => Promise<void>; onRecusar: () => void }) {
  const [escolhidas, setEscolhidas] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)
  const recusado = pedido.status === 'RECUSADO'
  return (
    <Card style={{ borderColor: recusado ? undefined : 'var(--rd-gold)', opacity: recusado ? 0.7 : 1 }}>
      <div className="font-bold truncate">{pedido.nome || pedido.email}</div>
      {pedido.nome && <div className="text-xs text-[var(--rd-text-dim)] truncate">{pedido.email}</div>}
      <div className="text-xs mt-0.5 mb-3">
        {recusado ? 'Recusado — ainda dá pra aceitar' : `Pediu acesso em ${new Date(pedido.created_at).toLocaleDateString('pt-BR')}`}
      </div>
      <span className="block text-sm font-medium mb-2">Qual escola ele vai ver?</span>
      <EscolhaEscolas escolhidas={escolhidas} onTrocar={setEscolhidas} />
      <div className="flex gap-2 mt-3">
        <Button
          variant="gold" className="flex-1 justify-center" style={{ minHeight: 48 }}
          disabled={salvando || escolhidas.length === 0}
          onClick={async () => { setSalvando(true); await onAceitar(escolhidas); setSalvando(false) }}
        >
          <Check size={16} /> {escolhidas.length === 0 ? 'Marque a escola' : salvando ? 'Aceitando…' : 'Aceitar'}
        </Button>
        {!recusado && <Button onClick={onRecusar} style={{ minHeight: 48 }}><X size={16} /> Recusar</Button>}
      </div>
    </Card>
  )
}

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
  const [pedidos, setPedidos] = useState<Pedido[]>([])

  async function carregar() {
    if (!user) return
    const { data, error } = await supabase
      .from('estagiarios').select('id, email, nome, escolas, ativo')
      .eq('owner_id', user.id).order('created_at')
    if (error) { setErro('Não deu pra carregar os estagiários agora. Confira a internet e tente de novo.'); return }
    setErro(null)
    setLista((data ?? []) as LinhaEstagiario[])
    const { data: ped } = await supabase.from('pedidos_estagiario').select('user_id, email, nome, status, created_at').order('created_at')
    setPedidos((ped ?? []) as Pedido[])
  }

  async function aceitar(p: Pedido, escolasLiberadas: string[]) {
    if (!user) return
    // upsert: se ele já estava cadastrado (acesso pausado), só reativa.
    const { error } = await supabase.from('estagiarios').upsert(
      { owner_id: user.id, email: normalizarEmail(p.email), nome: p.nome, escolas: escolasLiberadas, ativo: true, updated_at: new Date().toISOString() },
      { onConflict: 'owner_id,email' },
    )
    if (error) { setErro('Não deu pra aceitar agora. Confira a internet e tente de novo.'); return }
    await supabase.from('pedidos_estagiario').delete().eq('user_id', p.user_id)
    setAviso(`${p.nome || p.email} aceito ✓ O app dele abre em até 1 minuto.`)
    await carregar()
  }

  async function recusar(p: Pedido) {
    if (!confirm(`Recusar o acesso de ${p.nome || p.email}?`)) return
    setPedidos((l) => l.map((x) => (x.user_id === p.user_id ? { ...x, status: 'RECUSADO' } : x)))
    const { error } = await supabase.from('pedidos_estagiario').update({ status: 'RECUSADO' }).eq('user_id', p.user_id)
    if (error) { setErro('Não deu pra recusar agora. Confira a internet.'); await carregar() }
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
                  <li>O estagiário cria uma conta no app escolhendo <strong>Estagiário</strong>, confirma o e-mail, entra e digita <strong>o seu e-mail</strong> ({user?.email ?? 'o e-mail da sua conta'}).</li>
                  <li>O pedido dele aparece aqui. Você marca a escola e toca em Aceitar.</li>
                  <li>Ele abre o app e já vê só aquela escola: jogos, estatísticas e perfil das atletas. Ele pode fazer o scout ao vivo e ajustar o inventário.</li>
                </ol>
              </div>
            </div>
          </Card>

          {pedidos.length > 0 && (
            <div className="mb-5">
              <h2 className="font-bold mb-2 flex items-center gap-2"><Hourglass size={18} className="rd-accent-text" /> Aguardando você aceitar ({pedidos.filter((p) => p.status === 'PENDENTE').length})</h2>
              <div className="grid gap-3">
                {[...pedidos].sort((a, b) => (a.status === b.status ? 0 : a.status === 'PENDENTE' ? -1 : 1)).map((p) => (
                  <CartaoPedido key={p.user_id} pedido={p} onAceitar={(ids) => aceitar(p, ids)} onRecusar={() => recusar(p)} />
                ))}
              </div>
            </div>
          )}
          {aviso && <p className="text-sm mb-3 text-center" role="status">{aviso}</p>}

          {lista && lista.length > 0 && <h2 className="font-bold mb-2 flex items-center gap-2"><UserCog size={18} className="rd-accent-text" /> Estagiários aceitos</h2>}
          {erro && <p className="text-sm mb-3" style={{ color: 'var(--rd-erro)' }}>{erro}</p>}

          {lista === null ? (
            !erro && <p className="text-sm text-[var(--rd-text-dim)]">Carregando…</p>
          ) : lista.length === 0 ? (
            pedidos.length === 0 && <EmptyState icon={<UserCog size={40} />} text="Nenhum estagiário ainda. Quando um estagiário pedir acesso com o seu e-mail, o pedido aparece aqui." />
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

          <details className="rd-card p-4 mt-5">
            <summary className="font-bold cursor-pointer flex items-center gap-2" style={{ minHeight: 32 }}><Plus size={18} className="rd-accent-text" /> Cadastrar pelo e-mail (sem esperar o pedido)</summary>
            <div className="mt-3">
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
            </div>
          </details>

        </>
      )}
    </div>
  )
}
