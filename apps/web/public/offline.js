const lang = location.pathname.split('/')[1]
if (['fr', 'ar', 'en'].includes(lang)) document.querySelector('#home').href = `/${lang}`

async function readings() {
  const pages = await caches.open('jamah-v4-pages')
  const links = (await pages.keys()).reverse().filter(({ url }) =>
    /^\/(ar|fr|en)\/(islam\/coran|bibliotheque\/ouvrages|memorisation)(\/|$)/.test(new URL(url).pathname))
  const nav = document.querySelector('nav')
  for (const request of links.slice(0, 8)) {
    const page = await pages.match(request, { ignoreVary: true })
    if (!page) continue
    const link = document.createElement('a')
    link.href = request.url
    link.style.display = 'block'
    link.textContent = (await page.text()).match(/<title>([^<]+)<\/title>/i)?.[1] || new URL(request.url).pathname
    nav.append(link)
  }
}

readings().catch(() => {})
