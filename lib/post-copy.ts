// The words that go with a promo card when it's posted: a caption (Instagram, Threads, TikTok,
// LinkedIn), a short post that fits X with its link, hashtags and alt text. Pure, so the Marketing
// page can redo it as the card's wording changes; the facts come from /api/marketing/promo.

import type { PromoNumberId, PromoTemplateId } from './prefs'
import { milestoneOf, pickMilestone, type MilestoneFacts, type MilestoneId } from './milestones'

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
  milestone: MilestoneFacts     // what Milestone can celebrate
}

/** The card's own settings that change its words. */
export interface PostCard {
  headline: string
  tagline: string
  notes?: string
  numbers?: PromoNumberId[]     // which figures the card shows (countries only when on)
  figure?: string               // a typed big number
  figureLabel?: string
  milestone?: MilestoneId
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
export function postCopy(t: PromoTemplateId, f: PostFacts, card: PostCard): PostCopy {
  const head = oneLine(card.headline)
  const nums = card.numbers ?? ['downloads', 'price']
  const downloads = nums.includes('downloads') ? f.downloads : null
  const countries = nums.includes('countries') && f.countries > 1 ? f.countries : 0
  const tag = card.tagline ? sentence(oneLine(card.tagline)) : ''
  const link = f.storeUrl ? `${freeOrPrice(f)}: ${f.storeUrl}` : freeOrPrice(f)
  const linkShort = f.storeUrl ?? ''
  const rated = f.rating != null && f.ratingCount >= 3 ? `Rated ${f.rating.toFixed(1)}★ from ${f.ratingCount.toLocaleString('en-US')} ratings.` : ''
  const notes = (card.notes ? card.notes.split('\n').map((l) => l.trim()).filter(Boolean) : f.notes).slice(0, 4)
  const features = ((t === 'feature' || t === 'steps' || t === 'versus' || t === 'notify') && card.notes ? card.notes.split('\n').map((l) => l.trim()).filter(Boolean) : f.features).slice(0, 4)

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
    case 'spotlight':
      caption = [sentence(head), tag, `${f.name}: ${link}`].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `An iPhone showing ${f.name}, with a close-up of its screen, under the words “${head}”.`
      break
    case 'number': {
      // The same figure the card shows (see bigNumber in share-render/promo.tsx).
      const picked = card.milestone && card.milestone !== 'auto' ? milestoneOf(card.milestone, f.milestone) : null
      const fig = card.figure ?? picked?.value ?? downloads ?? (countries ? String(countries) : f.rating != null && f.ratingCount >= 3 ? `${f.rating.toFixed(1)}★` : '')
      const line = `${fig} ${head}`.trim()
      caption = [sentence(line), countries && downloads ? `From ${countries} countries.` : '', 'Thank you to everyone using it.', link].filter(Boolean).join('\n\n')
      short = `${sentence(line)} Thank you!`
      alt = `A large “${fig}” and the words “${head}”, above iPhones showing ${f.name}.`
      break
    }
    case 'cascade':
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
    case 'quote':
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
    case 'milestone': {
      // The same milestone the card shows; a typed figure and label are used as typed.
      const m = pickMilestone(card.milestone, f.milestone, { downloads: !!downloads, countries: !!countries })
      const label = card.figureLabel ?? (card.figure ? '' : m?.label.toLowerCase() ?? '')
      const phrase = card.figure ? `${card.figure} ${label}`.trim() : m?.phrase ?? ''
      const thanks = phrase ? `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)} for ${f.name}. Thank you!` : `Thank you for using ${f.name}!`
      caption = [thanks, tag, countries && m?.id !== 'countries' ? `From ${countries} countries and counting.` : '', link].filter(Boolean).join('\n\n')
      short = thanks
      alt = `Confetti around ${phrase ? `“${phrase}”` : f.name} and the words “${head}”.`
      break
    }
    case 'store':
    case 'download':
      caption = [sentence(head), tag, rated, link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `${f.name}'s App Store page${rated ? `, ${rated.toLowerCase()}` : ''}.`
      break
    case 'bleed':
      caption = [sentence(head), tag, link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `A full-screen view of ${f.name} with the words “${head}”.`
      break
    case 'steps': {
      const steps = features.slice(0, 3)
      caption = [`How ${f.name} works:`, steps.map((s, i) => `${i + 1}. ${s}`).join('\n'), link].filter(Boolean).join('\n\n')
      short = `How ${f.name} works: ${steps.map((s, i) => `${i + 1}) ${s.replace(/[.:]$/, '')}`).join(' ')}`
      alt = `${f.name} in ${steps.length} steps, each with an iPhone screenshot: ${steps.join('; ')}.`
      break
    }
    case 'versus':
      caption = [sentence(head), features.map((x) => `✓ ${x}`).join('\n'), link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${features.slice(0, 3).map((x) => `✓ ${x.replace(/[.:]$/, '')}`).join(' ')}`
      alt = `A comparison table: ${f.name} ticks ${features.join(', ')}; other apps are crossed out.`
      break
    case 'notify':
      caption = [sentence(head), tag, features.length ? bullets(features.slice(0, 3)) : '', link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `An iPhone Lock Screen showing notifications from ${f.name}${features.length ? `: ${features.slice(0, 3).join('; ')}` : ''}.`
      break
    case 'wall':
      caption = [sentence(head), tag, link].filter(Boolean).join('\n\n')
      short = `${sentence(head)} ${tag}`.trim()
      alt = `A tilted wall of ${f.name} screenshots behind its icon and the words “${head}”.`
      break
    case 'offer': {
      const price = card.figure || f.price || ''
      const was = card.figureLabel ? ` (was ${card.figureLabel})` : ''
      caption = [sentence(head), price ? `${price}${was} on the App Store.` : '', tag, f.storeUrl ?? ''].filter(Boolean).join('\n\n')
      short = `${sentence(head)}${price ? ` ${price}${was}.` : ''}`
      alt = `A price tag reading “${price}”${was ? `, the old price ${card.figureLabel} struck out` : ''}, with ${f.name} on iPhones.`
      break
    }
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
