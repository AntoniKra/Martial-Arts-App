import { describe, expect, it } from 'vitest'
import { webmailLinkFor } from './webmailLink'

describe('webmailLinkFor', () => {
  it.each([
    ['athlete@gmail.com', 'Gmail', 'https://mail.google.com/'],
    ['Athlete@GMAIL.com ', 'Gmail', 'https://mail.google.com/'],
    ['athlete@hotmail.com', 'Outlook', 'https://outlook.live.com/mail/'],
    ['athlete@icloud.com', 'pocztę iCloud', 'https://www.icloud.com/mail'],
    ['athlete@wp.pl', 'pocztę WP', 'https://poczta.wp.pl/'],
    ['athlete@o2.pl', 'pocztę o2', 'https://poczta.o2.pl/'],
    ['athlete@op.pl', 'pocztę Onet', 'https://poczta.onet.pl/'],
    ['athlete@interia.pl', 'pocztę Interia', 'https://poczta.interia.pl/'],
  ])('links %s to %s', (email, name, url) => {
    expect(webmailLinkFor(email)).toEqual({ name, url })
  })

  it.each(['athlete@example.test', 'athlete@club.gmail.com.evil.test', 'gmail.com', ''])('offers no link for %j', (email) => {
    expect(webmailLinkFor(email)).toBeNull()
  })
})
