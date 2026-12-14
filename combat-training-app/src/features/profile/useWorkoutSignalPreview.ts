import { useEffect, useRef, useState } from 'react'
import type { WorkoutGong } from '@/application/audio/workoutGong'
import { createWebAudioWorkoutGong } from '@/infrastructure/audio/webAudioWorkoutGong'

export function useWorkoutSignalPreview() {
  const [playback, setPlayback] = useState<'playing' | 'finished' | null>(null)
  const gongRef = useRef<WorkoutGong | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const statusRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => {
    clearTimeout(timerRef.current)
    clearTimeout(statusRef.current)
    gongRef.current?.dispose()
  }, [])

  function play() {
    clearTimeout(timerRef.current)
    clearTimeout(statusRef.current)
    gongRef.current?.dispose()
    const gong = createWebAudioWorkoutGong()
    gongRef.current = gong
    // Unlock in the original user gesture, including iOS Safari.
    gong.unlock()
    gong.play('endingSoon')
    setPlayback('playing')
    timerRef.current = setTimeout(() => gong.play('workEnd'), 1200)
    statusRef.current = setTimeout(() => setPlayback('finished'), 1800)
  }
  return { play, playback }
}
