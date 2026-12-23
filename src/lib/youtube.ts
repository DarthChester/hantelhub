import type { Exercise } from './types'

type YoutubeInput = Pick<Exercise, 'name' | 'dumbbells_required' | 'required_equipment' | 'youtube_url'>

export function youtubeSearchUrl(ex: Omit<YoutubeInput, 'youtube_url'>): string {
  const name = ex.name.trim()
  const lower = name.toLowerCase()
  let suffix = 'richtige Ausführung'
  if (ex.dumbbells_required > 0 && !lower.includes('kurzhantel')) suffix = 'Kurzhantel richtige Ausführung'
  else if (ex.required_equipment.includes('band') && !lower.includes('band')) suffix = 'Widerstandsband richtige Ausführung'
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${suffix}`)}`
}

export function youtubeUrl(ex: YoutubeInput): string {
  const custom = ex.youtube_url?.trim()
  return custom ? custom : youtubeSearchUrl(ex)
}

export function isValidVideoUrl(url: string): boolean {
  return /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url.trim())
}
