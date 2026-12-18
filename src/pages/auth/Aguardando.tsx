// Conta nova esperando o treinador aceitar (pedido 28/11/2026 14h36: "depois
// dele confirmar o e-mail esperar para eu poder aceitar ele como
// estagiário"). Quando o treinador aceita, o app abre sozinho (o perfil é
// conferido a cada 25 s, ou no botão "Conferir agora").
//
// Desde 18/12/2026 (vários treinadores no mesmo app): o estagiário digita o
// e-mail do treinador dele — só esse treinador vê o pedido. E quem é
// treinador (criou a conta antes de existir a escolha no cadastro, ou tocou
// errado) pode dizer "Sou treinador" e entra direto com o app vazio.
import { useEffect, useState } from 'react'
import { Hourglass, RefreshCw, LogOut, XCircle, Send, Whistle } from 'lucide-react'
import { Card, Button, Field } from '../../components/ui'
import { useAuthStore } from '../../authStore'
import { usePerfil, meuPedido, pedirAcesso, virarTreinador, type MeuPedido } from '../../estagiario'
import { conferirPerfil } from '../../syncManager'

export default function Aguardando() {
  const { user, sair } = useAuthStore()
  const nome = usePerfil((s) => s.nome)
  const [pedido, setPedido] = useState<MeuPedido | null | undefined>(undefined)
  const [trocando, setTrocando] = useState(false)
  const [emailTreinador, setEmailTreinador] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [conferindo, setConferindo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => { void meuPedido().then(setPedido) }, [])

  async function conferir() {
    setConferindo(true)
    await conferirPerfil()
    setPedido(await meuPedido())
    setConferindo(false)
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    const r = await pedirAcesso(emailTreinador)
    setEnviando(false)
    if (!r.ok) { setErro(r.erro ?? 'Não deu pra mandar o pedido.'); return }
    setTrocando(false)
    setPedido(await meuPedido())
  }

  async function souTreinador() {
    if (!window.confirm('Você é treinador e quer usar o app com os seus próprios times? O app abre vazio pra você cadastrar suas escolas, turmas e atletas. Ninguém mais vê os seus dados.')) return
    setErro(null)
    setConferindo(true)
    const r = await virarTreinador()
    if (!r.ok) { setErro(r.erro ?? 'Não deu pra mudar agora.'); setConferindo(false); return }
    await conferirPerfil()
    setConferindo(false)
  }

  const primeiro = nome ? nome.split(' ')[0] : ''
  const recusado = pedido?.status === 'RECUSADO'
  const mostrarFormulario = pedido === null || trocando || recusado
  const carregandoPedido = pedido === undefined

  return (
    <div className="grid gap-3">
      <Card className="flex flex-col items-center gap-3 !p-6 text-center">
        {recusado
          ? <XCircle size={40} style={{ color: 'var(--rd-erro)' }} />
          : <Hourglass size={40} className="rd-accent-text" />}
        <h1 className="text-xl font-black">
          {recusado ? 'Acesso não liberado' : mostrarFormulario ? `Falta pouco${primeiro ? `, ${primeiro}` : ''}!` : `Quase lá${primeiro ? `, ${primeiro}` : ''}!`}
        </h1>

        {carregandoPedido ? (
          <p className="text-sm text-[var(--rd-text-dim)]">Conferindo sua conta…</p>
        ) : mostrarFormulario ? (
          <form onSubmit={enviar} className="w-full text-left">
            <p className="text-sm text-[var(--rd-text-dim)] mb-3 text-center">
              {recusado
                ? `${pedido?.treinadorEmail ? `O treinador ${pedido.treinadorEmail}` : 'O treinador'} não aceitou o pedido. Se foi engano, fale com ele ou peça pra outro treinador.`
                : 'Se você é estagiário ou auxiliar, digite o e-mail do seu treinador. Só ele recebe o pedido e escolhe a escola que você vai ver.'}
            </p>
            <Field label="E-mail do seu treinador">
              <input className="rd-input" type="email" required value={emailTreinador} onChange={(e) => setEmailTreinador(e.target.value)}
                placeholder="treinador@email.com" autoCapitalize="none" autoCorrect="off" style={{ minHeight: 48 }} />
            </Field>
            {erro && <p className="text-sm mb-3" style={{ color: 'var(--rd-erro)' }}>{erro}</p>}
            <Button variant="gold" type="submit" className="w-full justify-center" disabled={enviando} style={{ minHeight: 48 }}>
              <Send size={16} /> {enviando ? 'Enviando…' : 'Pedir acesso'}
            </Button>
          </form>
        ) : (
          <>
            <p className="text-sm text-[var(--rd-text-dim)]">
              Seu pedido foi enviado para <strong className="text-[var(--rd-text)]">{pedido?.treinadorEmail ?? 'o treinador'}</strong>. Assim que ele aceitar e escolher a sua escola, o app abre sozinho.
            </p>
            <button type="button" className="text-xs underline text-[var(--rd-text-dim)]" onClick={() => { setEmailTreinador(''); setTrocando(true) }} style={{ minHeight: 44 }}>
              Errei o e-mail / pedir pra outro treinador
            </button>
          </>
        )}

        {user?.email && <p className="text-xs text-[var(--rd-text-dim)]">Sua conta: <strong>{user.email}</strong></p>}
        <div className="flex gap-2 flex-wrap justify-center">
          {!mostrarFormulario && !carregandoPedido && (
            <Button variant="gold" onClick={conferir} disabled={conferindo} style={{ minHeight: 48 }}>
              <RefreshCw size={16} className={conferindo ? 'animate-spin' : ''} /> Conferir agora
            </Button>
          )}
          <Button onClick={() => sair()} style={{ minHeight: 48 }}><LogOut size={16} /> Sair</Button>
        </div>
      </Card>

      <Card className="text-center !p-5">
        <div className="font-bold mb-1">É treinador?</div>
        <p className="text-sm text-[var(--rd-text-dim)] mb-3">Use o app com os seus próprios times. Seus dados ficam só na sua conta.</p>
        {erro && !mostrarFormulario && <p className="text-sm mb-3" style={{ color: 'var(--rd-erro)' }}>{erro}</p>}
        <Button onClick={souTreinador} disabled={conferindo} className="w-full justify-center" style={{ minHeight: 48 }}>
          <Whistle size={16} /> Sou treinador
        </Button>
      </Card>
    </div>
  )
}
