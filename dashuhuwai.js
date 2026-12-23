/** @type {import('./_venera_.js')} */

// 大树漫画
// 说明：
// - 原域名 https://www.dashuhuwai.com 目前已停放，站点实际迁移到了 https://www.dashumanhua.com
//   （静态资源路径仍为 /dashuhuwai/）。如后续域名变更，可在源设置里修改“站点域名”。
// - 列表、分类、搜索、详情均为服务端渲染 HTML。
// - 阅读页内嵌 Dean Edwards packed JS，解包后得到 picTree 图片数组。

class DashuHuwai extends ComicSource {
  name = "大树漫画"

  key = "dashuhuwai"

  version = "1.0.0"

  minAppVersion = "1.6.0"

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/dashuhuwai.js"

  settings = {
    domain: {
      title: "站点域名",
      type: "input",
      default: "https://www.dashumanhua.com",
      validator: null,
    },
  }

  get baseUrl() {
    let domain = "https://www.dashumanhua.com"
    try {
      const value = this.loadSetting("domain")
      if (typeof value === "string" && value.trim()) {
        domain = value.trim()
      }
    } catch (e) {}
    domain = domain.replace(/\/+$/, "")
    if (!/^https?:\/\//i.test(domain)) {
      domain = "https://" + domain
    }
    return domain
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.baseUrl + "/",
    }
  }

  absUrl(url) {
    if (!url) return ""
    let value = String(url).trim().replace(/\\\//g, "/")
    if (!value) return ""
    if (value.indexOf("//") === 0) return "https:" + value
    if (/^https?:\/\//i.test(value)) return value
    return this.baseUrl + (value.charAt(0) === "/" ? "" : "/") + value
  }

  async getHtml(url) {
    const res = await Network.get(url, this.headers)
    if (res.status !== 200) {
      throw `请求失败: HTTP ${res.status}`
    }
    return res.body
  }

  extractId(input) {
    if (!input) return null
    const raw = String(input).trim()
    if (!raw) return null
    const matched = raw.match(/\/comic\/([^\/?#]+)/i)
    if (matched) {
      try {
        return decodeURIComponent(matched[1])
      } catch (e) {
        return matched[1]
      }
    }
    if (/^https?:\/\//i.test(raw)) return null
    if (/^[^\/\s?#]+$/.test(raw)) return raw
    return null
  }

  parseComicItem(item) {
    if (!item) return null
    const linkEl =
      item.querySelector(".ti a") ||
      item.querySelector(".img a") ||
      item.querySelector("a")
    if (!linkEl) return null
    const href = linkEl.attributes["href"] || ""
    const id = this.extractId(href)
    if (!id) return null
    const title = (linkEl.text || "").replace(/\s+/g, " ").trim()
    if (!title) return null

    const img = item.querySelector(".img img") || item.querySelector("img")
    let cover = ""
    if (img && img.attributes) {
      cover =
        img.attributes["data-original"] ||
        img.attributes["data-src"] ||
        img.attributes["src"] ||
        ""
    }
    return new Comic({
      id: id,
      title: title,
      cover: this.absUrl(cover),
    })
  }

  parseListDoc(doc) {
    const comics = []
    const seen = {}
    for (const item of doc.querySelectorAll("dl.cls dt")) {
      const comic = this.parseComicItem(item)
      if (comic && !seen[comic.id]) {
        seen[comic.id] = true
        comics.push(comic)
      }
    }

    let maxPage = 1
    for (const a of doc.querySelectorAll(".mypage a")) {
      const href = a.attributes["href"] || ""
      const matched = href.match(/index-(\d+)\.html/)
      if (matched) {
        const p = parseInt(matched[1], 10)
        if (!isNaN(p) && p > maxPage) maxPage = p
      }
    }
    return { comics: comics, maxPage: maxPage }
  }

  async loadList(path, page) {
    const html = await this.getHtml(this.absUrl(path))
    const doc = new HtmlDocument(html)
    try {
      const data = this.parseListDoc(doc)
      if (!data.comics.length && page > 1) {
        data.maxPage = page - 1
      }
      return data
    } finally {
      doc.dispose()
    }
  }

  explore = [
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => this.loadList("/updatecomic.html", page || 1),
    },
    {
      title: "最新上架",
      type: "multiPageComicList",
      load: async (page) => this.loadList("/newcomic.html", page || 1),
    },
    {
      title: "全部漫画",
      type: "multiPageComicList",
      load: async (page) =>
        this.loadList(`/category/all/index-${page || 1}.html`, page || 1),
    },
  ]

  category = {
    title: "大树漫画",
    parts: [
      {
        name: "类型",
        type: "fixed",
        itemType: "category",
        categories: [
          "全部",
          "冒险热血",
          "玄幻科幻",
          "侦探推理",
          "耽美爱情",
          "生活漫画",
          "其他",
          "武侠格斗",
        ],
        categoryParams: [
          "all",
          "maoxianrexue",
          "xuanhuankehuan",
          "zhentantuili",
          "danmeiaiqing",
          "shenghuomanhua",
          "qita",
          "wuxiagedou",
        ],
      },
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      const slugMap = {
        "全部": "all",
        "冒险热血": "maoxianrexue",
        "玄幻科幻": "xuanhuankehuan",
        "侦探推理": "zhentantuili",
        "耽美爱情": "danmeiaiqing",
        "生活漫画": "shenghuomanhua",
        "其他": "qita",
        "武侠格斗": "wuxiagedou",
      }
      let slug = param || slugMap[category] || "all"
      slug = String(slug).replace(/^\/+|\/+$/g, "")
      if (!/^[a-z0-9_-]+$/i.test(slug)) slug = "all"
      return await this.loadList(
        `/category/${slug}/index-${page || 1}.html`,
        page || 1,
      )
    },
  }

  search = {
    load: async (keyword, options, page) => {
      const term = (keyword || "").trim()
      if (!term) {
        return { comics: [], maxPage: 1 }
      }
      const url = `${this.baseUrl}/search?types=comic&searhword=${encodeURIComponent(term)}`
      const html = await this.getHtml(url)
      const doc = new HtmlDocument(html)
      try {
        const data = this.parseListDoc(doc)
        data.maxPage = 1
        return data
      } finally {
        doc.dispose()
      }
    },
    enableTagsSuggestions: false,
  }

  async loadInfo(id) {
    const comicId = this.extractId(id)
    if (!comicId) throw "无效的漫画ID"
    const url = `${this.baseUrl}/comic/${encodeURIComponent(comicId)}/`
    const html = await this.getHtml(url)
    const doc = new HtmlDocument(html)

    let title = comicId
    let cover = ""
    let description = ""
    let tags = {}
    let chapters = {}
    let authorNames = []
    let uploadTime = ""
    let updateTime = ""

    try {
      const titleEl =
        doc.querySelector(".bookms .bookname") || doc.querySelector(".bookname")
      if (titleEl) {
        const t = (titleEl.text || "").replace(/\s+/g, " ").trim()
        if (t) title = t
      }

      const coverEl =
        doc.querySelector(".bookms .img img") || doc.querySelector(".bookms img")
      let coverSrc = ""
      if (coverEl && coverEl.attributes) {
        coverSrc =
          coverEl.attributes["data-original"] ||
          coverEl.attributes["data-src"] ||
          coverEl.attributes["src"] ||
          ""
      }
      cover = this.absUrl(coverSrc)

      const descEl = doc.querySelector(".bookms .ms")
      if (descEl) {
        description = (descEl.text || "").replace(/\s+/g, " ").trim()
      }

      const kinds = []
      let status = ""
      for (const dd of doc.querySelectorAll(".bookms .shuxin dd")) {
        const gray = dd.querySelector(".gray")
        const label = gray ? (gray.text || "").replace(/[：:\s]/g, "") : ""
        const rawText = (dd.text || "").replace(/\s+/g, " ").trim()
        const valueText = rawText.replace(/^[^：:]*[：:]\s*/, "").trim()
        if (label === "作者") {
          for (const a of dd.querySelectorAll("a")) {
            const name = (a.text || "").trim()
            if (name && authorNames.indexOf(name) < 0) authorNames.push(name)
          }
          if (!authorNames.length && valueText) authorNames.push(valueText)
        } else if (label === "类型") {
          for (const a of dd.querySelectorAll("a")) {
            const name = (a.text || "").trim()
            if (name && kinds.indexOf(name) < 0) kinds.push(name)
          }
        } else if (label === "状态") {
          status = valueText
        } else if (label === "上架时间") {
          uploadTime = valueText
        } else if (label === "更新时间") {
          updateTime = valueText
        }
      }

      const extraTags = []
      for (const a of doc.querySelectorAll(".bookms .tags a")) {
        const tag = (a.text || "").replace(/^#/, "").trim()
        if (tag && kinds.indexOf(tag) < 0 && extraTags.indexOf(tag) < 0) {
          extraTags.push(tag)
        }
      }

      tags = {}
      if (authorNames.length) tags["作者"] = authorNames
      if (kinds.length) tags["类型"] = kinds
      if (extraTags.length) tags["标签"] = extraTags
      if (status) tags["状态"] = [status]

      const chapterRows = []
      const seenEp = {}
      let order = 0
      for (const li of doc.querySelectorAll("#ul_chapter1 li")) {
        const a = li.querySelector("a")
        if (!a) continue
        const href = a.attributes["href"] || ""
        const epId = this.absUrl(href)
        const name = (a.text || "").replace(/\s+/g, " ").trim()
        if (!epId || !name || seenEp[epId]) continue
        seenEp[epId] = true
        const sortValue = parseInt(li.attributes["data-sort"] || "", 10)
        chapterRows.push({
          epId: epId,
          name: name,
          sort: isNaN(sortValue) ? null : sortValue,
          order: order++,
        })
      }
      if (!chapterRows.length) {
        for (const a of doc.querySelectorAll("#chapter_list a")) {
          const href = a.attributes["href"] || ""
          if (href.indexOf("read-") < 0) continue
          const epId = this.absUrl(href)
          const name = (a.text || "").replace(/\s+/g, " ").trim()
          if (!epId || !name || seenEp[epId]) continue
          seenEp[epId] = true
          chapterRows.push({
            epId: epId,
            name: name,
            sort: null,
            order: order++,
          })
        }
      }

      chapterRows.sort((a, b) => {
        if (a.sort !== null && b.sort !== null) {
          if (a.sort !== b.sort) return a.sort - b.sort
          return a.order - b.order
        }
        if (a.sort !== null) return -1
        if (b.sort !== null) return 1
        return a.order - b.order
      })
      for (const c of chapterRows) {
        chapters[c.epId] = c.name
      }
    } finally {
      doc.dispose()
    }

    return new ComicDetails({
      title: title,
      subtitle: authorNames.join(" / "),
      cover: cover,
      description: description,
      tags: tags,
      chapters: chapters,
      url: url,
      uploadTime: uploadTime,
      updateTime: updateTime,
    })
  }

  unpackPacked(p, a, c, k) {
    const d = {}
    const e = (n) => {
      return (
        (n < a ? "" : e(parseInt(n / a))) +
        ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36))
      )
    }
    while (c--) {
      if (k[c]) {
        d[e(c)] = k[c]
      }
    }
    return p.replace(/\b\w+\b/g, (w) => (d[w] !== undefined ? d[w] : w))
  }

  extractPicTree(text) {
    if (!text) return []
    let matched = text.match(/var\s+picTree\s*=\s*(\[[\s\S]*?\])\s*;/)
    if (!matched) matched = text.match(/picTree\s*=\s*(\[[\s\S]*?\])\s*;/)
    if (!matched) return []
    const raw = matched[1]
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => typeof x === "string")
      }
    } catch (e) {}
    const result = []
    const quoteRegex = /["']([^"']+)["']/g
    let q
    while ((q = quoteRegex.exec(raw)) !== null) {
      result.push(q[1])
    }
    return result
  }

  parseChapterImages(html) {
    let best = []
    const consider = (text) => {
      const list = this.extractPicTree(text)
      if (list.length > best.length) best = list
    }

    const packedRegex =
      /eval\(function\(p,a,c,k,e,d\)\s*\{[\s\S]*?\}\s*\(\s*'([\s\S]*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\s\S]*?)'\.split\('\|'\)/g
    let m
    while ((m = packedRegex.exec(html)) !== null) {
      try {
        const unpacked = this.unpackPacked(
          m[1],
          parseInt(m[2], 10),
          parseInt(m[3], 10),
          m[4].split("|"),
        )
        consider(unpacked)
      } catch (e) {}
    }
    if (!best.length) {
      consider(html)
    }

    const images = []
    const seen = {}
    for (const item of best) {
      let url = String(item || "").trim().replace(/\\\//g, "/")
      if (!url) continue
      url = this.absUrl(url)
      if (!/^https?:\/\//i.test(url)) continue
      if (url.indexOf("/static/images/banquan") >= 0) continue
      if (!seen[url]) {
        seen[url] = true
        images.push(url)
      }
    }
    return images
  }

  async loadEp(comicId, epId) {
    let chapterUrl = ""
    const rawEp = epId == null ? "" : String(epId).trim()
    if (rawEp) {
      if (/^https?:\/\//i.test(rawEp)) {
        chapterUrl = rawEp
      } else if (rawEp.charAt(0) === "/") {
        chapterUrl = this.baseUrl + rawEp
      } else if (/^read-\d+\.html(\?.*)?$/i.test(rawEp)) {
        const cid = this.extractId(comicId) || comicId
        chapterUrl = `${this.baseUrl}/comic/${encodeURIComponent(cid)}/${rawEp}`
      } else if (/^\d+$/.test(rawEp)) {
        const cid = this.extractId(comicId) || comicId
        chapterUrl = `${this.baseUrl}/comic/${encodeURIComponent(cid)}/read-${rawEp}.html`
      } else {
        chapterUrl = this.absUrl(rawEp)
      }
    }
    if (!chapterUrl) throw "无效的章节ID"

    const headers = Object.assign({}, this.headers)
    if (comicId) {
      const cid = this.extractId(comicId)
      if (cid) {
        headers["Referer"] = `${this.baseUrl}/comic/${encodeURIComponent(cid)}/`
      }
    }
    const res = await Network.get(chapterUrl, headers)
    if (res.status !== 200) {
      throw `获取章节失败: HTTP ${res.status}`
    }
    const images = this.parseChapterImages(res.body)
    if (!images.length) {
      throw "未找到章节图片"
    }
    return { images: images }
  }

  comic = {
    loadInfo: async (id) => this.loadInfo(id),

    loadEp: async (comicId, epId) => this.loadEp(comicId, epId),

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": this.headers["User-Agent"],
          Referer: this.baseUrl + "/",
        },
      }
    },

    onThumbnailLoad: (url) => {
      return {
        headers: {
          "User-Agent": this.headers["User-Agent"],
          Referer: this.baseUrl + "/",
        },
      }
    },

    link: {
      domains: [
        "www.dashuhuwai.com",
        "dashuhuwai.com",
        "www.dashumanhua.com",
        "dashumanhua.com",
      ],
      linkToId: (url) => this.extractId(url),
    },

    enableTagsTranslate: false,
  }
}
