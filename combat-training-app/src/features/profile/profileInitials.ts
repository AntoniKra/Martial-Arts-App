export function profileInitials(googleName: string | null | undefined, email: string): string {
  const words = googleName?.match(/\S+/gu) ?? []
  const firstLetter = (text: string | undefined) => text?.match(/\p{L}\p{M}*/u)?.[0] ?? ''
  const initials = words.length
    ? firstLetter(words[0]) + (words.length > 1 ? firstLetter(words[words.length - 1]) : '')
    : ''
  return (initials || firstLetter(email.split('@', 1)[0])).toLocaleUpperCase('pl')
}
