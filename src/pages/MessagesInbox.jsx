import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import SocialLoader from '../components/SocialLoader'
import {
  CHAT_UPDATED_EVENT,
  contarMensagensNaoLidas,
  listarConversasDoPerfil,
  obterOutroPerfilId,
  traduzirErroChat,
} from '../lib/chat'
import { supabase } from '../lib/supabase'

function IconeMensagem() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
      <path d="M8 9h8" />
      <path d="M8 13h6" />
    </svg>
  )
}

function formatarHoraLista(dataIso) {
  if (!dataIso) return ''

  const data = new Date(dataIso)
  const hoje = new Date()
  const mesmaData = data.toDateString() === hoje.toDateString()

  if (mesmaData) {
    return data.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })
}

function resumirMensagem(texto) {
  const valor = (texto || '').trim()

  if (!valor) return 'Nenhuma mensagem ainda.'
  if (valor.toLowerCase() === '[foto]') return 'Foto enviada'
  if (valor.toLowerCase() === '[video]') return 'Video enviado'
  if (valor.length <= 64) return valor

  return `${valor.slice(0, 61)}...`
}

function getInicial(nome) {
  return nome?.charAt(0)?.toUpperCase() || 'U'
}

export default function MessagesInbox() {
  const [perfil, setPerfil] = useState(null)
  const [conversas, setConversas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    iniciar()
  }, [])

  useEffect(() => {
    if (!perfil?.id) return undefined

    const recarregar = async () => {
      try {
        await carregarInbox(perfil.id)
      } catch (error) {
        setErro(traduzirErroChat(error, 'Nao foi possivel atualizar sua inbox agora.'))
      }
    }

    const aoAtualizarChat = async () => {
      await recarregar()
    }

    const channel = supabase
      .channel(`chat-inbox-realtime-${perfil.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
        },
        async () => {
          await recarregar()
        }
      )
      .subscribe()

    const intervalId = window.setInterval(() => {
      recarregar()
    }, 4000)

    window.addEventListener(CHAT_UPDATED_EVENT, aoAtualizarChat)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener(CHAT_UPDATED_EVENT, aoAtualizarChat)
      supabase.removeChannel(channel)
    }
  }, [perfil?.id])

  async function iniciar() {
    try {
      setCarregando(true)
      setErro('')

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/auth')
        return
      }

      const { data: perfilData, error: perfilError } = await supabase
        .from('profiles')
        .select('id, nome, username, foto_url')
        .eq('account_id', user.id)
        .single()

      if (perfilError) throw perfilError

      setPerfil(perfilData)
      await carregarInbox(perfilData.id)
    } catch (error) {
      setErro(traduzirErroChat(error, 'Nao foi possivel carregar suas mensagens agora.'))
    } finally {
      setCarregando(false)
    }
  }

  async function carregarInbox(profileId) {
    const conversasBase = await listarConversasDoPerfil(profileId)
    const outrosPerfisIds = [
      ...new Set(
        conversasBase
          .map((conversa) => obterOutroPerfilId(conversa, profileId))
          .filter(Boolean)
      ),
    ]

    const perfisResp =
      outrosPerfisIds.length > 0
        ? await supabase
            .from('profiles')
            .select('id, nome, username, foto_url')
            .in('id', outrosPerfisIds)
        : { data: [], error: null }

    if (perfisResp.error) throw perfisResp.error

    const { porConversa } = await contarMensagensNaoLidas(profileId, conversasBase)
    const perfisMap = new Map((perfisResp.data || []).map((item) => [item.id, item]))

    setConversas(
      conversasBase
        .map((conversa) => {
          const outroPerfilId = obterOutroPerfilId(conversa, profileId)
          const outroPerfil = perfisMap.get(outroPerfilId)

          if (!outroPerfil) return null

          return {
            ...conversa,
            outroPerfil,
            totalNaoLidas: porConversa.get(conversa.id) || 0,
          }
        })
        .filter(Boolean)
    )
  }

  function abrirPerfilPorUsername(username) {
    if (!username) return

    if (perfil?.username === username) {
      navigate('/perfil')
      return
    }

    navigate(`/usuario/${username}`)
  }

  if (carregando) {
    return <SocialLoader variant="feed" showBottomNav />
  }

  return (
    <div className="container">
      <div className="topbar chat-list-topbar">
        <div>
          <h1>Mensagens</h1>
          <p className="chat-topbar-subtitle">Suas conversas em tempo real</p>
        </div>

        <button
          type="button"
          className="chat-topbar-action"
          onClick={() => navigate('/pesquisar')}
        >
          <IconeMensagem />
          <span>Nova</span>
        </button>
      </div>

      <div className="page chat-list-page">
        {erro ? <div className="alert-box erro-box">{erro}</div> : null}

        {conversas.length === 0 ? (
          <div className="empty-state chat-empty-state">
            <h3>Sua inbox esta vazia</h3>
            <p>Abra um perfil e toque em Mensagem para iniciar um chat.</p>
            <button
              type="button"
              className="profile-primary-btn chat-empty-cta"
              onClick={() => navigate('/pesquisar')}
            >
              Encontrar pessoas
            </button>
          </div>
        ) : (
          <div className="chat-list">
            {conversas.map((conversa) => (
              <div key={conversa.id} className="chat-list-item">
                <button
                  type="button"
                  className="chat-list-main-btn"
                  onClick={() => navigate(`/mensagens/${conversa.outroPerfil.username}`)}
                >
                  <div className="chat-avatar">
                    {conversa.outroPerfil.foto_url ? (
                      <img src={conversa.outroPerfil.foto_url} alt={conversa.outroPerfil.nome} />
                    ) : (
                      <span>{getInicial(conversa.outroPerfil.nome)}</span>
                    )}
                  </div>

                  <div className="chat-list-copy">
                    <div className="chat-list-head">
                      <strong>{conversa.outroPerfil.nome}</strong>
                      <span>
                        {formatarHoraLista(
                          conversa.last_message_at || conversa.updated_at || conversa.created_at
                        )}
                      </span>
                    </div>

                    <div className="chat-list-meta">
                      <p>
                        {conversa.last_sender_profile_id === perfil?.id ? 'Voce: ' : ''}
                        {resumirMensagem(conversa.last_message_preview)}
                      </p>

                      {conversa.totalNaoLidas > 0 ? (
                        <span className="chat-unread-badge">
                          {conversa.totalNaoLidas > 9 ? '9+' : conversa.totalNaoLidas}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="chat-list-profile-link"
                  onClick={() => abrirPerfilPorUsername(conversa.outroPerfil.username)}
                >
                  @{conversa.outroPerfil.username}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  )
}
