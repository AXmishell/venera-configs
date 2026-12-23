/** @type {import('./_venera_.js')} */

/**
 * 百漫屋 (www.ql1.net)
 *
 * 站点为 MacCMS/stui 模板：
 * - 列表/分类: /vodshow/2-----------.html
 * - 详情: /book/{id}.html
 * - 章节: /zhangjie/{bookId}-{source}-{index}.html
 * - 章节图片：章节页给出 txt_url（一段返回 show("...<img>...") 的脚本），
 *   从脚本内容提取 <img> 图片地址。
 *
 * 注意：站点可能存在 JS 跳转验证；如遇验证页，请在网页端打开一次后再试。
 */
class BaiManWu extends ComicSource {
  name = "百漫屋"

  key = "baimanwu"

  version = "1.0.0"

  minAppVersion = "1.6.0"

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/baimanwu.js"

  base = "https://www.ql1.net"

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept":
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.base + "/",
    }
  }

  decodeEntities(text) {
    return String(text == null ? "" : text)
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#x27;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .replace(/\s+/g, " ")
      .trim()
  }

  fixUrl(url) {
    if (!url) return ""
    let u = String(url).trim().replace(/\\\//g, "/")
    if (u.indexOf("//") === 0) return "https:" + u
    if (/^https?:\/\//i.test(u)) return u
    if (u.charAt(0) === "/") return this.base + u
    return this.base + "/" + u
  }

  parseAttrs(text) {
    const attrs = {}
    const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
    let m
    while ((m = re.exec(text || ""))) {
      attrs[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3]
    }
    return attrs
  }

  parseList(html) {
    const comics = []
    const seen = {}
    const re = /<a\b([^>]*class=["'][^"']*stui-vodlist__thumb[^"']*["'][^>]*)>/gi
    let m
    while ((m = re.exec(html || ""))) {
      const attrs = this.parseAttrs(m[1])
      const href = attrs["href"] || ""
      const idMatch = href.match(/\/book\/(\d+)\.html/)
      if (!idMatch) continue
      const id = idMatch[1]
      if (seen[id]) continue
      const title = this.decodeEntities(attrs["title"] || "")
      if (!title) continue
      const cover = this.fixUrl(attrs["data-original"] || attrs["data-src"] || attrs["src"] || "")
      seen[id] = true
      comics.push(
        new Comic({
          id: id,
          title: title,
          cover: cover,
        })
      )
    }
    return comics
  }

  async getHtml(path) {
    const url = path.indexOf("http") === 0 ? path : this.base + path
    const res = await Network.get(url, this.headers)
    if (res.status !== 200) {
      throw `请求失败: HTTP ${res.status}`
    }
    if (/window\.location\.href\s*=\s*["']\/lander/.test(res.body)) {
      throw "站点返回跳转验证页，请稍后重试或在网页端完成验证"
    }
    return res.body
  }

  listPath(page) {
    const p = page && page > 1 ? page : 1
    return p === 1
      ? "/vodshow/2-----------.html"
      : `/vodshow/2--------${p}---.html`
  }

  async loadList(page) {
    const html = await this.getHtml(this.listPath(page))
    const comics = this.parseList(html)
    let maxPage = 1
    const pageMatches = html.match(/vodshow\/2[^"']*?(\d+)---\.html/g) || []
    for (const item of pageMatches) {
      const n = item.match(/-(\d+)---\.html$/)
      if (n) maxPage = Math.max(maxPage, parseInt(n[1], 10))
    }
    if (!comics.length && (!page || page <= 1)) {
      // 首页兜底
      const home = await this.getHtml("/")
      return { comics: this.parseList(home), maxPage: 1 }
    }
    return { comics: comics, maxPage: maxPage }
  }

  explore = [
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => this.loadList(page),
    },
  ]

  category = {
    title: this.name,
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["漫画更新"],
        itemType: "category",
        categoryParams: ["/vodshow/2-----------.html"],
      },
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = page && page > 1 ? page : 1
      let path = param || "/vodshow/2-----------.html"
      if (p > 1) {
        path = /vodshow\/2-----------\.html/.test(path)
          ? `/vodshow/2--------${p}---.html`
          : path
      }
      const html = await this.getHtml(path)
      const comics = this.parseList(html)
      let maxPage = 1
      const pageMatches = html.match(/vodshow\/2[^"']*?(\d+)---\.html/g) || []
      for (const item of pageMatches) {
        const n = item.match(/-(\d+)---\.html$/)
        if (n) maxPage = Math.max(maxPage, parseInt(n[1], 10))
      }
      return { comics: comics, maxPage: maxPage }
    },
    optionList: [],
  }

  search = {
    load: async (keyword, options, page) => {
      const p = page && page > 1 ? page : 1
      let path = `/vodsearch/${encodeURIComponent(keyword)}----------.html`
      if (p > 1) {
        path = `/vodsearch/${encodeURIComponent(keyword)}--------${p}---.html`
      }
      const html = await this.getHtml(path)
      const comics = this.parseList(html)
      return {
        comics: comics,
        maxPage: comics.length && p > 1 ? p + 1 : comics.length && p === 1 ? 1 : p,
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: (url) => ({ headers: this.headers }),

    loadInfo: async (id) => {
      const bookId = String(id || "").trim()
      if (!bookId) throw "无效的漫画ID"
      const html = await this.getHtml(`/book/${encodeURIComponent(bookId)}.html`)

      let title = bookId
      const titleMatch =
        html.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i) ||
        html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
      if (titleMatch) title = this.decodeEntities(titleMatch[1])

      let cover = ""
      const coverBlock =
        (html.match(/<div[^>]+class=["'][^"']*stui-content__thumb[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
          [])[1] || ""
      const coverImg = coverBlock.match(/<img\b[^>]*>/i) || html.match(/<img\b[^>]*class=["'][^"']*lazyload[^"']*["'][^>]*>/i)
      if (coverImg) {
        const attrs = this.parseAttrs(coverImg[0].replace(/^<img/i, ""))
        cover = this.fixUrl(attrs["data-original"] || attrs["data-src"] || attrs["src"] || "")
      }

      let description = ""
      const descMatch =
        html.match(/<span[^>]*class=["'][^"']*detail-content[^"']*["'][^>]*>([\s\S]*?)<\/span>/i) ||
        html.match(/<span[^>]*class=["'][^"']*detail-sketch[^"']*["'][^>]*>([\s\S]*?)<\/span>/i) ||
        html.match(/<div[^>]*class=["'][^"']*stui-pannel_bd[^"']*["'][^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/i)
      if (descMatch) description = this.decodeEntities(descMatch[1])

      let author = ""
      const authorMatch =
        html.match(/<span[^>]*class=["'][^"']*text-muted[^"']*["'][^>]*>\s*作者[：:]\s*<\/span>\s*([^<]+)/i) ||
        html.match(/作者[：:]\s*<a[^>]*>([^<]+)<\/a>/i)
      if (authorMatch) author = this.decodeEntities(authorMatch[1])

      let category = ""
      const catMatch = html.match(/<span[^>]*class=["'][^"']*text-muted[^"']*["'][^>]*>\s*分类[：:]\s*<\/span>\s*<a[^>]*>([^<]+)<\/a>/i)
      if (catMatch) category = this.decodeEntities(catMatch[1])

      let updateInfo = ""
      const updateMatch = html.match(/<span[^>]*class=["'][^"']*text-muted[^"']*["'][^>]*>\s*更新[：:]\s*<\/span>\s*([^<]+)/i)
      if (updateMatch) updateInfo = this.decodeEntities(updateMatch[1])

      const chapters = {}
      const chapterRe = /<a\b[^>]*href=["']([^"']*\/zhangjie\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
      let cm
      while ((cm = chapterRe.exec(html))) {
        const href = cm[1]
        const name = this.decodeEntities(cm[2])
        if (!href || !name) continue
        let key = href
        if (/^https?:\/\//i.test(key)) {
          const u = key.match(/\/zhangjie\/[^"']+/)
          key = u ? u[0] : key
        }
        chapters[key] = name
      }
      if (!Object.keys(chapters).length) {
        throw "未找到章节列表"
      }

      const tags = {}
      if (author) tags["作者"] = [author]
      if (category) tags["分类"] = [category]

      return new ComicDetails({
        title: title,
        subtitle: author,
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        recommend: [],
      })
    },

    loadEp: async (comicId, epId) => {
      const rawEp = String(epId || "").trim()
      if (!rawEp) throw "无效的章节ID"
      let chapterUrl = rawEp
      if (!/^https?:\/\//i.test(chapterUrl)) {
        chapterUrl = chapterUrl.charAt(0) === "/" ? this.base + chapterUrl : this.base + "/" + chapterUrl
      }
      const res = await Network.get(chapterUrl, this.headers)
      if (res.status !== 200) {
        throw `获取章节失败: HTTP ${res.status}`
      }
      const html = res.body

      let images = []
      const txtMatch = html.match(/var\s+txt_url\s*=\s*["']([^"']+)["']/i)
      if (txtMatch) {
        let txtUrl = txtMatch[1]
        txtUrl = txtUrl.replace(/img\.manga8\.xyz/g, "img3.manga8.xyz")
        txtUrl = txtUrl.replace(/img2\.manga8\.xyz/g, "img4.manga8.xyz")
        txtUrl = this.fixUrl(txtUrl)
        const txtRes = await Network.get(txtUrl, {
          ...this.headers,
          Referer: chapterUrl,
        })
        if (txtRes.status === 200) {
          images = this.extractImages(txtRes.body)
        }
      }

      if (!images.length) {
        images = this.extractImages(html)
      }
      if (!images.length) {
        throw "未找到章节图片"
      }
      return { images: images }
    },

    extractImages(text) {
      const result = []
      const seen = {}
      const re = /<img\b[^>]*?src\s*=\s*["']([^"']+)["'][^>]*>/gi
      let m
      while ((m = re.exec(text || ""))) {
        let url = m[1]
        if (!url) continue
        url = url.replace(/\\\//g, "/")
        if (/^data:image/i.test(url)) continue
        url = this.fixUrl(url)
        if (seen[url]) continue
        seen[url] = true
        result.push(url)
      }
      return result
    },

    onImageLoad: (url, comicId, epId) => ({
      headers: {
        ...this.headers,
        Referer: this.base + "/",
      },
    }),

    link: {
      domains: ["www.ql1.net", "ql1.net"],
      linkToId: (url) => {
        const m = String(url || "").match(/\/book\/(\d+)\.html/)
        return m ? m[1] : null
      },
    },

    enableTagsTranslate: false,
  }
}
