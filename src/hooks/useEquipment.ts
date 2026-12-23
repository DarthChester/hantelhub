import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { dbError } from '../lib/errors'
import type { EquipmentItem, Handle, Plate, Profile } from '../lib/types'

type State = {
  profile: Profile | null
  handles: Handle[]
  plates: Plate[]
  items: EquipmentItem[]
  loading: boolean
  error: string | null
}

const toNum = (v: unknown): number => Number(v ?? 0)

export function useEquipment() {
  const { user } = useAuth()
  const [state, setState] = useState<State>({ profile: null, handles: [], plates: [], items: [], loading: true, error: null })

  const reload = useCallback(async () => {
    if (!user) return
    const [p, h, pl, it] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('equipment_handles').select('*').order('sort_order').order('created_at'),
      supabase.from('equipment_plates').select('*').order('weight_kg').order('has_grip'),
      supabase.from('equipment_items').select('*').order('category').order('name')
    ])
    const err = p.error ?? h.error ?? pl.error ?? it.error
    const profile = p.data
      ? ({
          ...p.data,
          ceiling_height_cm: toNum(p.data.ceiling_height_cm),
          body_height_cm: p.data.body_height_cm === null ? null : toNum(p.data.body_height_cm)
        } as Profile)
      : null
    setState({
      profile,
      handles: (h.data ?? []).map((x) => ({
        ...x,
        handle_weight_kg: toNum(x.handle_weight_kg),
        quantity: toNum(x.quantity),
        max_load_kg: x.max_load_kg === null ? null : toNum(x.max_load_kg)
      })) as Handle[],
      plates: (pl.data ?? []).map((x) => ({
        ...x,
        weight_kg: toNum(x.weight_kg),
        quantity: toNum(x.quantity),
        has_grip: Boolean(x.has_grip)
      })) as Plate[],
      items: (it.data ?? []).map((x) => ({ ...x, quantity: toNum(x.quantity) })) as EquipmentItem[],
      loading: false,
      error: err ? dbError(err) : null
    })
  }, [user])

  useEffect(() => {
    reload()
  }, [reload])

  return { ...state, reload }
}
