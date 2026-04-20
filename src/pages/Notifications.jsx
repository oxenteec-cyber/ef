import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import BottomNav from '../components/BottomNav'

export default function Notifications() {
  const [meuPerfilId, setMeuPerfilId] = useState(null)
  const [meuUsername, setMeuUsername] = useState('')
  const [notificacoes, setNotificacoes] = useState([])
  const [solicitacoes, setSolicitacoes] = useState([])
  const [processandoSolicitacaoId, setProcessandoSolicitacaoId] = useState(null)
  const [erroSolicitacoes, setErroSolicitacoes] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    let notificationsChannel
    let followRequestsChannel

    async function iniciar() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) return

      const { data: perfilData } = await supabase
        .from('profiles')
        .select('*')
        .eq('account_id', user.id)
        .single()

      if (!perfilData) return
      setMeuPerfilId(perfilData.id)
      setMeuUsername(perfilData.username || '')

      await marcarComoLidas(perfilData.id)
      await carregarNotificacoes(perfilData.id)
      await carregarSolicitacoes(perfilData.id)

      notificationsChannel = supabase
        .channel(`notificacoes-realtime-${perfilData.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `receiver_profile_id=eq.${perfilData.id}`,
          },
          async () => {
            await marcarComoLidas(perfilData.id)
            await carregarNotificacoes(perfilData.id)
          }
        )
        .subscribe()

      followRequestsChannel = supabase
        .channel(`follow-requests-${perfilData.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'follow_requests',
            filter: `receiver_profile_id=eq.${perfilData.id}`,
          },
          async () => {
            await carregarSolicitacoes(perfilData.id)
          }
        )
        .subscribe()
    }

    iniciar()

    return () => {
      if (notificationsChannel) {
        supabase.removeChannel(notificationsChannel)
      }
      if (followRequestsChannel) {
        supabase.removeChannel(followRequestsChannel)
      }
    }
  }, [])

  async function marcarComoLidas(profileId) {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('receiver_profile_id', profileId)
      .is('read_at', null)
  }

  async function carregarNotificacoes(profileId) {
    const { data } = await supabase
      .from('notifications')
      .select(
        `
          *,
          actor:actor_profile_id (
            id,
            nome,
            username,
            foto_url
          )
        `
      )
      .eq('receiver_profile_id', profileId)
      .order('created_at', { ascending: false })

    setNotificacoes(data || [])
  }

  async function carregarSolicitacoes(profileId) {
    const { data } = await supabase
      .from('follow_requests')
      .select(
        `
          id,
          requester_profile_id,
          receiver_profile_id,
          status,
          created_at,
          requester:requester_profile_id (
            id,
            nome,
            username,
            foto_url
          )
        `
      )
      .eq('receiver_profile_id', profileId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })

    setSolicitacoes(data || [])
  }

  async function aceitarSolicitacao(solicitacao) {
    if (!meuPerfilId || processandoSolicitacaoId) return

    setErroSolicitacoes('')
    setProcessandoSolicitacaoId(solicitacao.id)

    try {
      const agoraIso = new Date().toISOString()

      const { error: aceitarError } = await supabase
        .from('follow_requests')
        .update({
          status: 'accepted',
          responded_at: agoraIso,
          updated_at: agoraIso,
        })
        .eq('id', solicitacao.id)
        .eq('receiver_profile_id', meuPerfilId)
        .eq('status', 'pending')

      if (aceitarError) throw aceitarError

      const { error: seguirError } = await supabase
        .from('follows')
        .upsert(
          {
            follower_profile_id: solicitacao.requester_profile_id,
            following_profile_id: meuPerfilId,
          },
          {
            onConflict: 'follower_profile_id,following_profile_id',
          }
        )

      if (seguirError) throw seguirError

      await carregarSolicitacoes(meuPerfilId)
    } catch {
      setErroSolicitacoes('Nao foi possivel aceitar a solicitacao agora.')
    } finally {
      setProcessandoSolicitacaoId(null)
    }
  }

  async function recusarSolicitacao(solicitacao) {
    if (!meuPerfilId || processandoSolicitacaoId) return

    setErroSolicitacoes('')
    setProcessandoSolicitacaoId(solicitacao.id)

    try {
      const agoraIso = new Date().toISOString()

      const { error } = await supabase
        .from('follow_requests')
        .update({
          status: 'rejected',
          responded_at: agoraIso,
          updated_at: agoraIso,
        })
        .eq('id', solicitacao.id)
        .eq('receiver_profile_id', meuPerfilId)
        .eq('status', 'pending')

      if (error) throw error

      await carregarSolicitacoes(meuPerfilId)
    } catch {
      setErroSolicitacoes('Nao foi possivel recusar a solicitacao agora.')
    } finally {
      setProcessandoSolicitacaoId(null)
    }
  }

  function formatarTempo(dataIso) {
    const data = new Date(dataIso)
    const agora = new Date()
    const diff = Math.floor((agora - data) / 1000)

    if (diff < 60) return 'agora'
    if (diff < 3600) return `${Math.floor(diff / 60)} min`
    if (diff < 86400) return `${Math.floor(diff / 3600)} h`
    return `${Math.floor(diff / 86400)} d`
  }

  function textoNotificacao(notificacao) {
    switch (notificacao.type) {
      case 'follow':
        return 'comecou a te seguir'
      case 'like_post':
        return 'curtiu seu post'
      case 'like_comment':
        return 'curtiu seu comentario'
      case 'comment':
        return 'comentou no seu post'
      case 'reply':
        return 'respondeu seu comentario'
      case 'repost':
        return 'repostou seu post'
      case 'story':
        return 'publicou um story'
      case 'message':
        return 'te enviou uma mensagem'
      default:
        return 'interagiu com voce'
    }
  }

  function abrirPerfilPorUsername(username) {
    if (!username) return

    if (username === meuUsername) {
      navigate('/perfil')
      return
    }

    navigate(`/usuario/${username}`)
  }

  return (
    <div className="container">
      <div className="topbar">
        <h1>Notificacoes</h1>
      </div>

      <div className="page">
        {erroSolicitacoes ? <div className="alert-box erro-box">{erroSolicitacoes}</div> : null}

        {solicitacoes.length > 0 && (
          <div className="notification-requests-section">
            <h3>Solicitacoes de follow</h3>

            <div className="feed-list">
              {solicitacoes.map((solicitacao) => (
                <div className="notification-card request" key={solicitacao.id}>
                  <div className="notification-left">
                    {solicitacao.requester?.foto_url ? (
                      <img src={solicitacao.requester.foto_url} alt="" />
                    ) : (
                      <div className="mini-avatar">
                        {solicitacao.requester?.nome?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                    )}
                  </div>

                  <div className="notification-content">
                    <p>
                      <button
                        type="button"
                        className="notification-username-btn"
                        onClick={() =>
                          abrirPerfilPorUsername(solicitacao.requester?.username)
                        }
                      >
                        {solicitacao.requester?.username || 'usuario'}
                      </button>{' '}
                      quer seguir voce
                    </p>
                    <span>{formatarTempo(solicitacao.created_at)}</span>
                  </div>

                  <div className="notification-request-actions">
                    <button
                      type="button"
                      className="action-btn"
                      disabled={processandoSolicitacaoId === solicitacao.id}
                      onClick={() => recusarSolicitacao(solicitacao)}
                    >
                      Recusar
                    </button>
                    <button
                      type="button"
                      className="action-btn request-accept-btn"
                      disabled={processandoSolicitacaoId === solicitacao.id}
                      onClick={() => aceitarSolicitacao(solicitacao)}
                    >
                      Aceitar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {notificacoes.length === 0 && solicitacoes.length === 0 ? (
          <div className="empty-state">
            <p>Nenhuma notificacao ainda.</p>
          </div>
        ) : notificacoes.length > 0 ? (
          <div className="feed-list">
            {notificacoes.map((notificacao) => (
              <div className="notification-card" key={notificacao.id}>
                <div className="notification-left">
                  {notificacao.actor?.foto_url ? (
                    <img src={notificacao.actor.foto_url} alt="" />
                  ) : (
                    <div className="mini-avatar">
                      {notificacao.actor?.nome?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                  )}
                </div>

                <div className="notification-content">
                  <p>
                    <button
                      type="button"
                      className="notification-username-btn"
                      onClick={() => abrirPerfilPorUsername(notificacao.actor?.username)}
                    >
                      {notificacao.actor?.username || 'usuario'}
                    </button>{' '}
                    {textoNotificacao(notificacao)}
                  </p>
                  <span>{formatarTempo(notificacao.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <BottomNav />
    </div>
  )
}
