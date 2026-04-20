export const COURSE_OPTIONS = [
  { value: 'informatica', label: 'Informatica' },
  { value: 'administracao', label: 'Administracao' },
  { value: 'enfermagem', label: 'Enfermagem' },
  { value: 'agro', label: 'Agro' },
  { value: 'base_central', label: 'Base Central' },
  { value: 'outros', label: 'Outros' },
]

export const COURSE_LABELS = COURSE_OPTIONS.reduce((mapa, item) => {
  mapa[item.value] = item.label
  return mapa
}, {})

export function normalizarCurso(valor) {
  if (!valor) return 'base_central'
  return COURSE_LABELS[valor] ? valor : 'base_central'
}

export function nomeCurso(valor) {
  return COURSE_LABELS[normalizarCurso(valor)] || 'Base Central'
}

export function traduzirErroAcademia(error, fallback) {
  const code = error?.code || ''
  const detalhe = `${error?.message || ''} ${error?.details || ''}`.toLowerCase()

  if (
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42703' ||
    detalhe.includes('learning_activities') ||
    detalhe.includes('xp_ledger') ||
    detalhe.includes('unit_grade_redemptions') ||
    detalhe.includes('chat_pet_') ||
    detalhe.includes('chat_pet_invitations') ||
    detalhe.includes('academy_') ||
    detalhe.includes('course_area') ||
    detalhe.includes('xp_total') ||
    detalhe.includes('level')
  ) {
    return 'O sistema da Academia ainda nao foi configurado no banco. Rode o SQL da Academia no Supabase.'
  }

  if (detalhe.includes('xp insuficiente')) {
    return 'XP insuficiente para esta troca.'
  }

  if (detalhe.includes('minimo 20 xp')) {
    return 'A troca minima e de 20 XP.'
  }

  if (detalhe.includes('ja existe convite pendente')) {
    return 'Ja existe um convite pendente para este chat.'
  }

  if (detalhe.includes('apenas o convidado pode responder')) {
    return 'Somente o convidado pode aceitar ou recusar este convite.'
  }

  if (detalhe.includes('seguidores mutuos')) {
    return 'Para criar pet em dupla, os dois perfis precisam se seguir.'
  }

  if (code === '42501' || detalhe.includes('row-level security')) {
    return 'O banco bloqueou o convite do pet por permissao. Rode novamente o SQL da Academia/Pet no Supabase.'
  }

  return fallback
}
