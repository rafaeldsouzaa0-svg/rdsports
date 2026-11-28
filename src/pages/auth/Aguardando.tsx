// Conta nova esperando o treinador aceitar (pedido 28/11/2026 14h36: "depois
// dele confirmar o e-mail esperar para eu poder aceitar ele como
// estagiário"). Ao abrir, a conta manda um pedido pro treinador
// (`pedidos_estagiario`); quando ele aceita, o app abre sozinho (o perfil é
// conferido a cada 25 s, ou no botão "Conferir agora").
import { useEffect, useState } from 'react'
import { Hourglass, RefreshCw, LogOut, XCircle } from 'lucide-react'
import { Card, Button } from '../../components/ui'
import { useAuthStore } from '../../authStore'
import { usePerfil, pedirAcesso } from '../../estagiario'
import { conferirPerfil } from '../../syncManager'

export default function Aguardando() {
  const { user, sair } = useAuthStore()
  const nome = usePerfil((s) => s.nome)
  const [status, setStatus] = useState<'PENDENTE' | 'RECUSADO' | null>(null)
  const [conferindo, setConferindo] = useState(false)

  useEffect(() => { void pedirAcesso().then(setStatus) }, [])

  async function conferir() {
    setConferindo(true)
    await conferirPerfil()
    setStatus(await pedirAcesso())
    setConferindo(false)
  }

  const recusado = status === 'RECUSADO'
  return (
    <Card className="text-center flex flex-col items-center gap-3 !p-6">
      {recusado
        ? <XCircle size={40} style={{ color: 'var(--rd-erro)' }} />
        : <Hourglass size={40} className="rd-accent-text" />}
      <h1 className="text-xl font-black">
        {recusado ? 'Acesso não liberado' : `Quase lá${nome ? `, ${nome.split(' ')[0]}` : ''}!`}
      </h1>
      <p className="text-sm text-[var(--rd-text-dim)]">
        {recusado
          ? 'O treinador não aceitou o seu pedido de acesso. Fale com ele se achar que foi engano.'
          : 'Sua conta foi criada. Agora o treinador precisa aceitar você como estagiário e escolher a sua escola. Assim que ele aceitar, o app abre sozinho.'}
      </p>
      {user?.email && <p className="text-xs text-[var(--rd-text-dim)]">Conta: <strong>{user.email}</strong></p>}
      <div className="flex gap-2 flex-wrap justify-center mt-1">
        <Button variant="gold" onClick={conferir} disabled={conferindo} style={{ minHeight: 48 }}>
          <RefreshCw size={16} className={conferindo ? 'animate-spin' : ''} /> Conferir agora
        </Button>
        <Button onClick={() => sair()} style={{ minHeight: 48 }}><LogOut size={16} /> Sair</Button>
      </div>
    </Card>
  )
}
