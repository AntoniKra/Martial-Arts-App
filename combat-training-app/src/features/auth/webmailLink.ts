export interface WebmailLink {
  /** Polish accusative form for the button: "Otwórz {name}". */
  name: string
  url: string
}

// Common providers of the target users (Poland). Unknown domains get no button rather than a guess.
const providers: { domains: string[]; link: WebmailLink }[] = [
  { domains: ['gmail.com', 'googlemail.com'], link: { name: 'Gmail', url: 'https://mail.google.com/' } },
  { domains: ['outlook.com', 'outlook.pl', 'hotmail.com', 'live.com', 'msn.com'], link: { name: 'Outlook', url: 'https://outlook.live.com/mail/' } },
  { domains: ['icloud.com', 'me.com', 'mac.com'], link: { name: 'pocztę iCloud', url: 'https://www.icloud.com/mail' } },
  { domains: ['wp.pl'], link: { name: 'pocztę WP', url: 'https://poczta.wp.pl/' } },
  { domains: ['o2.pl', 'tlen.pl'], link: { name: 'pocztę o2', url: 'https://poczta.o2.pl/' } },
  { domains: ['onet.pl', 'op.pl', 'onet.eu', 'vp.pl', 'autograf.pl', 'spoko.pl'], link: { name: 'pocztę Onet', url: 'https://poczta.onet.pl/' } },
  { domains: ['interia.pl', 'interia.eu', 'poczta.fm'], link: { name: 'pocztę Interia', url: 'https://poczta.interia.pl/' } },
]

export function webmailLinkFor(email: string): WebmailLink | null {
  const domain = email.trim().toLowerCase().split('@').at(-1)
  if (!domain || !email.includes('@')) return null
  return providers.find((provider) => provider.domains.includes(domain))?.link ?? null
}
