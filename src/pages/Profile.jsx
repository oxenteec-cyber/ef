import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import ProfileBlocks from '../components/ProfileBlocks'
import SocialLoader from '../components/SocialLoader'
import { supabase } from '../lib/supabase'
import { nomeCurso } from '../lib/academy'
import { nomeInstituicaoCurto } from '../lib/education'

export default function Profile() {
  const [perfil, setPerfil] = useState(null)
  const [posts, setPosts] = useState([])
  const [republicados, setRepublicados] = useState([])
  const [seguidores, setSeguidores] = useState(0)
  const [seguindo, setSeguindo] = useState(0)
  const [carregando, setCarregando] = useState(true)

  const navigate = useNavigate()

  useEffect(() => {
    carregarPerfil()
  }, [])

  async function carregarPerfil() {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/auth')
        return
      }

      const { data: perfilData } = await supabase
        .from('profiles')
        .select('*')
        .eq('account_id', user.id)
        .single()

      setPerfil(perfilData)

      const [postsResp, seguidoresResp, seguindoResp, repostsResp] = await Promise.all([
        supabase
          .from('posts')
          .select('*')
          .eq('profile_id', perfilData.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_profile_id', perfilData.id),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_profile_id', perfilData.id),
        supabase
          .from('reposts')
          .select('post_id')
          .eq('profile_id', perfilData.id),
      ])

      setPosts(postsResp.data || [])
      setSeguidores(seguidoresResp.count || 0)
      setSeguindo(seguindoResp.count || 0)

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
    } finally {
      setCarregando(false)
    }
  }

  if (carregando) {
    return <SocialLoader variant="profile" showBottomNav />
  }

  return (
    <div className="container">
      <div className="profile-topbar">
        <h2>@{perfil.username}</h2>
      </div>

      <div className="page">
        <section className="profile-hero-card own-profile">
          <div className="profile-hero-glow" />

          <div className="profile-header-modern">
            {perfil.foto_url ? (
              <img src={perfil.foto_url} alt={perfil.nome} className="profile-modern-avatar" />
            ) : (
              <div className="profile-modern-avatar fallback">
                {perfil.nome?.charAt(0)?.toUpperCase()}
              </div>
            )}

            <div className="profile-hero-copy">
              <p className="profile-kicker">Seu espaco</p>
              <h1>{perfil.nome}</h1>
              <p className="profile-handle">@{perfil.username}</p>
              <p className="profile-academy-chip">
                Nivel {perfil.level || 1} - {perfil.xp_total || 0} XP - {nomeCurso(perfil.course_area)}
              </p>
              <p className="profile-school-chip">
                {nomeInstituicaoCurto(perfil.institution_name)}{' '}
                {perfil.enrollment_number ? `| Matricula ${perfil.enrollment_number}` : ''}
              </p>
              <p className="profile-bio-modern">
                {perfil.bio || 'Seu perfil ainda nao tem bio. Conte um pouco sobre voce.'}
              </p>
            </div>
          </div>

          <div className="profile-stats-modern">
            <div className="profile-stat-card">
              <strong>{posts.length}</strong>
              <span>posts</span>
            </div>
            <div className="profile-stat-card">
              <strong>{seguidores}</strong>
              <span>seguidores</span>
            </div>
            <div className="profile-stat-card">
              <strong>{seguindo}</strong>
              <span>seguindo</span>
            </div>
          </div>

          <div className="profile-buttons-modern">
            <button
              className="profile-primary-btn"
              onClick={() => navigate('/novo-post')}
            >
              Novo post
            </button>

            <button
              className="profile-secondary-btn"
              onClick={() => navigate('/novo-story')}
            >
              Novo story
            </button>

            <button
              className="profile-secondary-btn"
              onClick={() => navigate('/editar-perfil')}
            >
              Editar perfil
            </button>

            <button
              className="profile-secondary-btn"
              onClick={() => navigate('/conexoes')}
            >
              Conexoes
            </button>

            <button
              className="profile-secondary-btn"
              onClick={() => navigate('/academia')}
            >
              Academia
            </button>
          </div>
        </section>

        <ProfileBlocks
          posts={posts}
          republicados={republicados}
          titulo="Seu feed"
          descricao="Publicacoes do seu perfil em grade."
          emptyTitle="Nenhuma publicacao ainda"
          emptyDescription="Publique uma nota, uma foto ou um video curto para preencher sua grade."
        />
      </div>

      <BottomNav />
    </div>
  )
}
