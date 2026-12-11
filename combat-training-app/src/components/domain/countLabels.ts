export function workoutCompletionCountLabel(completed: number | null, planned: number, kind: 'exercises' | 'rounds') {
  return [`${completed ?? ''}/${planned}`, kind === 'exercises' ? ' ćwiczeń' : ' rund'] as const
}

export function countOutOfLabel(count: number, total: number): string {
  return `${count} z ${total}`
}
