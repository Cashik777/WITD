import { escapeHtml } from './ssrHtml.js'
import { outlineAddress } from './sharePicture.js'
import { photoFile, photoKey } from './photoFile.js'

// On a phone the garment used to appear only once every script had arrived.
// The page now carries its first photo itself, standing exactly where the app
// is about to put the same one, outside #root so the app can't wipe it before
// its own is there. src/lib/firstPaint.ts takes it away again.
//
// Only classes the storefront already uses, so its style sheet has them. The
// distances are those of a phone: Header (102px), then ProductDetail.tsx or
// Shop.tsx down to the photo.
export interface FirstPhoto {
  // The photo's address without its size.
  lead: string
  srcset: string
  sizes: string
}

// Always the middle size: on a slow connection the full one takes seconds
// longer, and the app puts that one on top once it is there.
function tile({ lead }: FirstPhoto, distPath: string): string {
  const id = /\/uploads\/([0-9a-f-]{36})-cut$/.exec(lead)?.[1]
  const outline = id ? `/api/outline/${id}.webp` : outlineAddress(lead, distPath)
  const mask = outline ? ` style="--cut:url(${escapeHtml(outline)})"` : ''
  return (
    `<span class="block ${outline ? 'backdrop' : 'bg-ink'} relative aspect-[4/5] overflow-hidden"><span class="cut-light">` +
    `<img src="${escapeHtml(photoFile(lead, '600x750'))}" data-lead="${escapeHtml(photoKey(lead) ?? lead)}" fetchpriority="high" alt="" width="600" height="750" class="absolute inset-0 w-full h-full object-cover photo-air"${mask} />` +
    '</span></span>'
  )
}

const frame = (inside: string) =>
  `<div id="first-paint" aria-hidden="true" class="md:hidden absolute inset-x-0 top-0 z-30 pointer-events-none px-5" style="padding-top:102px">${inside}</div>` +
  '<noscript><style>#first-paint{display:none}</style></noscript>'

export function productFirstPaint(photo: FirstPhoto, distPath: string): string {
  return frame(`<div style="padding-top:72px">${tile(photo, distPath)}</div>`)
}

export function shopFirstPaint(photo: FirstPhoto, distPath: string, title: string, subtitle: string): string {
  return frame(
    `<div class="pt-10"><div class="bg-black"><p class="font-display text-4xl text-paper">${escapeHtml(title)}</p>` +
      `<p class="mt-3 text-base text-paper/75">${escapeHtml(subtitle)}</p></div>` +
      `<div class="grid grid-cols-2 gap-x-4" style="margin-top:192px">${tile(photo, distPath)}</div></div>`
  )
}

