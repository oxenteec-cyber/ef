import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import ProfileBlocks from '../components/ProfileBlocks'
import SocialLoader from '../components/SocialLoader'
import { supabase } from '../lib/supabase'
import { nomeCurso } from '../lib/academy'
import { mascararMatricula, nomeInstituicaoCurto } from '../lib/education'

export default function UserProfile() {
  const { username } = useParams()
  const navigate = useNavigate()

  const [perfil, setPerfil] = useState(null)
  const [meuPerfil, setMeuPerfil] = useState(null)
  const [seguindo, setSeguindo] = useState(false)
  const [seguidores, setSeguidores] = useState(0)
  const [seguindoCount, setSeguindoCount] = useState(0)
  const [postsCount, setPostsCount] = useState(0)
  const [posts, setPosts] = useState([])
  const [republicados, setRepublicados] = useState([])
  const [perfilPrivado, setPerfilPrivado] = useState(false)
  const [solicitacaoPendente, setSolicitacaoPendente] = useState(false)
  const [solicitacaoId, setSolicitacaoId] = useState(null)
  const [alternandoFollow, setAlternandoFollow] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    carregarPerfil()
  }, [username])

  async function carregarPerfil() {
    setErro('')

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return

    const { data: meu, error: meuError } = await supabase
      .from('profiles')
      .select('*')
      .eq('account_id', user.id)
      .single()

    if (meuError) {
      setErro('Nao foi possivel carregar seu perfil.')
      return
    }

    setMeuPerfil(meu)

    const { data: perfilVisitado, error: perfilError } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', username)
      .single()

    if (perfilError) {
      setErro('Nao foi possivel carregar este perfil.')
      return
    }

    setPerfil(perfilVisitado)
    setPerfilPrivado(Boolean(perfilVisitado.is_private))

    if (!perfilVisitado) return

    const [
      followResp,
      seguidoresResp,
      seguindoResp,
      solicitacaoResp,
      postsCountResp,
    ] = await Promise.all([
      supabase
        .from('follows')
        .select('id')
        .eq('follower_profile_id', meu.id)
        .eq('following_profile_id', perfilVisitado.id)
        .maybeSingle(),
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_profile_id', perfilVisitado.id),
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_profile_id', perfilVisitado.id),
      supabase
        .from('follow_requests')
        .select('id, status')
        .eq('requester_profile_id', meu.id)
        .eq('receiver_profile_id', perfilVisitado.id)
        .eq('status', 'pending')
        .maybeSingle(),
      supabase
        .from('posts')
        .select('*', { count: 'exact', head: true })
        .eq('profile_id', perfilVisitado.id),
    ])

    if (
      followResp.error ||
      seguidoresResp.error ||
      seguindoResp.error ||
      postsCountResp.error ||
      (solicitacaoResp.error && solicitacaoResp.error.code !== 'PGRST116')
    ) {
      if (solicitacaoResp.error && solicitacaoResp.error.code !== 'PGRST116') {
        setErro('Rode o SQL de privacidade e solicitacoes para liberar este recurso.')
      } else {
        setErro('Nao foi possivel carregar os dados de seguidores.')
      }
      return
    }

    setSeguindo(!!followResp.data)
    setSeguidores(seguidoresResp.count || 0)
    setSeguindoCount(seguindoResp.count || 0)
    setPostsCount(postsCountResp.count || 0)
    setSolicitacaoPendente(!!solicitacaoResp.data)
    setSolicitacaoId(solicitacaoResp.data?.id || null)

    const podeVerConteudo =
      meu.id === perfilVisitado.id ||
      !Boolean(perfilVisitado.is_private) ||
      !!followResp.data

    if (!podeVerConteudo) {
      setPosts([])
      setRepublicados([])
      return
    }

    const [postsResp, repostsResp] = await Promise.all([
      supabase
        .from('posts')
        .select('*')
        .eq('profile_id', perfilVisitado.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('reposts')
        .select('post_id')
        .eq('profile_id', perfilVisitado.id),
    ])

    if (postsResp.error || repostsResp.error) {
      setErro('Nao foi possivel carregar as publicacoes deste perfil.')
      return
    }

    setPosts(postsResp.data || [])

    const idsRepublicados = (repostsResp.data || []).map((item) => item.post_id)

    if (idsRepublicados.length > 0) {
      const republicadosResp = await supabase
        .from('posts')
        .select('*')
        .in('id', idsRepublicados)

      const mapaRepublicados = new Map(
        (republicadosResp.data || []).map((post) => [post.id, post])
      )

      setRepublicados(
        idsRepublicados.map((id) => mapaRepublicados.get(id)).filter(Boolean)
      )
    } else {
      setRepublicados([])
    }
  }

  async function alternarFollow() {
    if (!meuPerfil || !perfil || alternandoFollow) return
    if (meuPerfil.id === perfil.id) return

    setErro('')
    setAlternandoFollow(true)

    try {
      if (seguindo) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_profile_id', meuPerfil.id)
          .eq('following_profile_id', perfil.id)

        if (error) throw error

        setSeguindo(false)
        setSeguidores((prev) => Math.max(0, prev - 1))
      } else if (perfilPrivado) {
        if (solicitacaoPendente) {
          let cancelarRequest = supabase
            .from('follow_requests')
            .update({
              status: 'canceled',
              updated_at: new Date().toISOString(),
              responded_at: new Date().toISOString(),
            })
            .eq('requester_profile_id', meuPerfil.id)
            .eq('receiver_profile_id', perfil.id)
            .eq('status', 'pending')

          if (solicitacaoId) {
            cancelarRequest = cancelarRequest.eq('id', solicitacaoId)
          }

          const { error } = await cancelarRequest

          if (error) throw error

          setSolicitacaoPendente(false)
          setSolicitacaoId(null)
        } else {
          const agoraIso = new Date().toISOString()

          const { data, error } = await supabase
            .from('follow_requests')
            .upsert(
              {
                requester_profile_id: meuPerfil.id,
                receiver_profile_id: perfil.id,
                status: 'pending',
                updated_at: agoraIso,
                responded_at: null,
              },
              {
                onConflict: 'requester_profile_id,receiver_profile_id',
              }
            )
            .select('id')
            .limit(1)

          if (error) throw error

          setSolicitacaoPendente(true)
          setSolicitacaoId(data?.[0]?.id || null)
        }
      } else {
        const { error } = await supabase.from('follows').insert({
          follower_profile_id: meuPerfil.id,
          following_profile_id: perfil.id,
        })

        if (error) throw error

        setSeguindo(true)
        setSeguidores((prev) => prev + 1)

        await supabase.from('notifications').insert({
          receiver_profile_id: perfil.id,
          actor_profile_id: meuPerfil.id,
          type: 'follow',
        })
      }
    } catch {
      setErro('Nao foi possivel atualizar o follow agora.')
    } finally {
      setAlternandoFollow(false)
    }
  }

  if (!perfil) return <SocialLoader variant="profile" showBottomNav />

  const ehMeuPerfil = meuPerfil?.id === perfil.id
  const podeVerConteudo = ehMeuPerfil || !perfilPrivado || seguindo
  const textoBotaoFollow = seguindo
    ? 'Seguindo'
    : perfilPrivado
    ? solicitacaoPendente
      ? 'Solicitado'
      : 'Solicitar'
    : 'Seguir'
  const classeBotaoFollow =
    seguindo || solicitacaoPendente
      ? 'profile-secondary-btn'
      : 'profile-primary-btn'

  return (
    <div className="container">
      <div className="profile-topbar">
        <h2>@{perfil.username}</h2>
      </div>

      <div className="page">
        {erro ? <div className="alert-box erro-box">{erro}</div> : null}

        <section className="profile-hero-card visitor-profile">
          <div className="profile-hero-glow" />

          <div className="profile-header-modern">
            {perfil.foto_url ? (
              <img
                src={perfil.foto_url}
                alt={perfil.nome}
                className="profile-modern-avatar"
              />
            ) : (
              <div className="profile-modern-avatar fallback">
                {perfil.nome?.charAt(0)?.toUpperCase()}
              </div>
            )}

            <div className="profile-hero-copy">
              <p className="profile-kicker">Perfil</p>
              <h1>{perfil.nome}</h1>
              <p className="profile-handle">@{perfil.username}</p>
              <p className="profile-academy-chip">
                Nivel {perfil.level || 1} - {perfil.xp_total || 0} XP - {nomeCurso(perfil.course_area)}
              </p>
              <p className="profile-school-chip">
                {nomeInstituicaoCurto(perfil.institution_name)}{' '}
                {perfil.enrollment_number
                  ? `| Matricula ${mascararMatricula(perfil.enrollment_number)}`
                  : ''}
              </p>
              <p className="profile-bio-modern">
                {perfil.bio || 'Este perfil ainda nao adicionou uma bio.'}
              </p>
            </div>
          </div>

          <div className="profile-stats-modern profile-stats-visitor">
            <div className="profile-stat-card">
              <strong>{postsCount}</strong>
              <span>posts</span>
            </div>
            <div className="profile-stat-card">
              <strong>{seguidores}</strong>
              <span>seguidores</span>
            </div>
            <div className="profile-stat-card">
              <strong>{seguindoCount}</strong>
              <span>seguindo</span>
            </div>
          </div>

          {!ehMeuPerfil && (
            <div className="profile-buttons-modern two-actions">
              <button
                className={classeBotaoFollow}
                onClick={alternarFollow}
                disabled={alternandoFollow}
              >
                {alternandoFollow ? 'Processando...' : textoBotaoFollow}
              </button>

              <button
                type="button"
                className="profile-secondary-btn"
                onClick={() => navigate(`/mensagens/${perfil.username}`)}
              >
                Mensagem
              </button>
            </div>
          )}
        </section>

        <ProfileBlocks
          posts={posts}
          republicados={republicados}
          titulo="Feed do perfil"
          descricao={
            podeVerConteudo
              ? seguindo
                ? 'Voce acompanha este perfil.'
                : perfilPrivado
                ? solicitacaoPendente
                  ? 'Solicitacao enviada. Aguarde aprovacao.'
                  : 'Conta privada. Envie solicitacao para seguir.'
                : 'Toque nas publicacoes para abrir.'
              : 'Conta privada. Envie solicitacao para ver as publicacoes.'
          }
          emptyTitle={podeVerConteudo ? 'Sem publicacoes visiveis' : 'Conta privada'}
          emptyDescription={
            podeVerConteudo
              ? 'Quando este usuario publicar, as postagens vao aparecer na grade.'
              : 'Somente seguidores aceitos podem ver stories e postagens deste perfil.'
          }
        />
      </div>

      <BottomNav />
    </div>
  )
}
