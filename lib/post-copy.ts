// The words that go with a promo card when it's posted: a caption (Instagram, Threads, TikTok,
// LinkedIn), a short post that fits X with its link, hashtags and alt text. Pure, so the Marketing
// page can redo it as the card's wording changes; the facts come from /api/marketing/promo.

import type { PromoTemplateId } from './prefs'

export interface PostFacts {
  name: string
  storeUrl: string | null
  price: string | null          // "Free", "$2.99"
  genre: string | null
  rating: number | null
  ratingCount: number
  downloads: string | null      // "5K+", or null under 100
  countries: number
  version: string | null
  notes: string[]               // release notes, a few
  features: string[]            // from the description, a few
  quote: { body: string; reviewer: string } | null
}

export interface PostCopy {
  caption: string
  short: string                 // ≤ 280 characters, link included (X counts a link as 23)
  hashtags: string[]
  alt: string
}

const unmark = (s: string) => s.replace(/\*/g, '')
const oneLine = (s: string) => unmark(s).replace(/\s*\n\s*/g, ' ').trim()
const bullets = (items: string[]) => items.map((i) => `• ${i}`).join('\n')
const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`)

// Category hashtags people actually follow, per App Store genre.
const GENRE_TAGS: Record<string, string[]> = {
  Productivity: ['#productivity', '#productivityapp'],
  Finance: ['#personalfinance', '#budgeting'],
  'Health & Fitness': ['#wellness', '#healthyhabits'],
  Lifestyle: ['#lifestyle', '#selfimprovement'],
  Utilities: ['#iphonetips', '#utilities'],
  Education: ['#learning', '#studytips'],
  Books: ['#reading', '#booklover'],
  Reference: ['#reference', '#learning'],
  'Photo & Video': ['#photography', '#iphonephotography'],
  Music: ['#music', '#musicapp'],
  Entertainment: ['#entertainment'],
  'Graphics & Design': ['#design', '#creativity'],
  'Social Networking': ['#community'],
  Games: ['#mobilegames', '#indiegame'],
  Travel: ['#travel', '#traveltips'],
  News: ['#news'],
  'Medical': ['#health'],
  'Food & Drink': ['#food', '#cooking'],
  Navigation: ['#maps'],
  Sports: ['#sports'],
  Business: ['#business', '#smallbusiness'],
  'Developer Tools': ['#developer', '#coding'],
}

/** Up to five: the app's own tag, its category's two, then #iosapp and #indiedev. (3–5 does best.) */
export function hashtagsFor(f: PostFacts): string[] {
  const own = `#${f.name.replace(/[^\p{L}\p{N}]/gu, '')}`
  const genre = (f.genre && GENRE_TAGS[f.genre]) || []
  return [...new Set([own, ...genre, '#iosapp', '#indiedev'])].slice(0, 5)
}

const freeOrPrice = (f: PostFacts) => (f.price === 'Free' ? 'Free on the App Store' : f.price ? `${f.price} on the App Store` : 'On the App Store')

/**
 * The card's post. `headline`/`tagline`/`notes` are the card's own wording (the defaults when it
 * has none), so the caption opens with the same words the picture does.
 */
export function postCopy(t: PromoTemplateId, f: PostFacts, card: { headline: string; tagline: string; notes?: string }): PostCopy {
  const head = oneLine(card.headline)
  const tag = card.tagline ? sentence(oneLine(card.tagline)) : ''
  const link = f.storeUrl ? `${freeOrPrice(f)}: ${f.storeUrl}` : freeOrPrice(f)
  const linkShort = f.storeUrl ?? ''
  const rated = f.rating != null && f.ratingCount >= 3 ? `Rated ${f.rating.toFixed(1)}★ from ${f.ratingCount.toLocaleString('en-US')} ratings.` : ''
  const notes = (card.notes ? card.notes.split('\n').map((l) => l.trim()).filter(Boolean) : f.notes).slice(0, 4)
  const features = (t === 'feature' && card.notes ? card.notes.split('\n').map((l) => l.trim()).filter(Boolean) : f.features).slice(0, 4)

  let caption: string
  let short: string
  let alt: string
  switch (t) {
    case 'hook':
      caption = [sentence(head), `That's why ${f.name} exists. ${tag}`.trim(), features.length ? bullets(features.slice(0, 3)) : '', link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} That's why ${f.name} exists.`
      alt = `${f.name} promo: the words “${head}” above iPhones showing the app.`
      break
    case 'update':
      caption = [`${f.name}${f.version ? ` ${f.version}` : ''} is out. What's new:`, bullets(notes.length ? notes : ['Performance improvements and bug fixes']), `Update now. ${link}`].join('\n\n')
      short = `${f.name}${f.version ? ` ${f.version}` : ''} is out${notes[0] ? `: ${notes[0].replace(/[.:]$/, '')}` : ''}${notes.length > 1 ? ', and more' : ''}.`
      alt = `${f.name}${f.version ? ` version ${f.version}` : ''} release notes: ${notes.join('; ')}.`
      break
    case 'screens':
      caption = [`A look inside ${f.name}.`, tag, features.length ? bullets(features.slice(0, 3)) : '', link].filter(Boolean).join('\n\n')
      short = `A look inside ${f.name}. ${tag}`.trim()
      alt = `iPhone screenshots of ${f.name}, under the words “${head}”.`
      break
    case 'feature':
      caption = [`Why ${f.name}?`, bullets(features), link].filter(Boolean).join('\n\n')
      short = `Why ${f.name}? ${features.slice(0, 2).map(sentence).join(' ')}`.trim()
      alt = `${f.name} features: ${features.join('; ')}.`
      break
    case 'loved':
      caption = [`${f.name} is now used in ${f.countries} countries.`, 'Thank you to everyone using it, wherever you are.', link].join('\n\n')
      short = `${f.name} is now used in ${f.countries} countries. Thank you, everyone!`
      alt = `World map with a dot for each of the ${f.countries} countries ${f.name} has been downloaded in.`
      break
    case 'reviews':
    case 'highlight': {
      const q = f.quote
      caption = [q ? `“${q.body}”\n— ${q.reviewer}` : head, rated, `Reviews like this are why we keep building ${f.name}.`, link].filter(Boolean).join('\n\n')
      short = q ? `“${q.body.length > 150 ? q.body.slice(0, 149).replace(/\s+\S*$/, '') + '…' : q.body}” — ${q.reviewer}` : `${head}. ${rated}`
      alt = q ? `A five-star App Store review of ${f.name} from ${q.reviewer}: “${q.body}”` : `${f.name} App Store reviews.`
      break
    }
    case 'rated':
      caption = [`${f.name} is ${rated ? rated.charAt(0).toLowerCase() + rated.slice(1) : 'loved on the App Store.'}`, tag, link].filter(Boolean).join('\n\n')
      short = `${f.name}: ${rated || 'loved on the App Store.'}`
      alt = f.rating != null ? `A laurel wreath around ${f.name}'s App Store rating of ${f.rating.toFixed(1)} stars.` : `${f.name} on the App Store.`
      break
    case 'milestone':
      caption = [f.downloads ? `${f.downloads} downloads of ${f.name}. Thank you!` : `Thank you for using ${f.name}!`, f.countries > 1 ? `From ${f.countries} countries and counting.` : '', link].filter(Boolean).join('\n\n')
      short = f.downloads ? `${f.downloads} downloads of ${f.name}. Thank you!` : `Thank you for using ${f.name}!`
      alt = `Confetti around ${f.downloads ? `“${f.downloads} downloads”` : f.name} and the words “${head}”.`
      break
    case 'store':
    case 'download':
      caption = [sentence(head), tag, rated, link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `${f.name}'s App Store page${rated ? `, ${rated.toLowerCase()}` : ''}.`
      break
    default: // launch
      caption = [sentence(head), tag, features.length ? bullets(features.slice(0, 3)) : '', link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `${f.name} app icon above iPhones showing the app, with the words “${head}”.`
  }
  // X: 280 characters, a link counts as 23.
  const room = 280 - (linkShort ? 24 : 0)
  const trimmed = short.length > room ? short.slice(0, room - 1).replace(/\s+\S*$/, '') + '…' : short
  return { caption, short: linkShort ? `${trimmed} ${linkShort}` : trimmed, hashtags: hashtagsFor(f), alt }
}
