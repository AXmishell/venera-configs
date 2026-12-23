/** @type {import('./_venera_.js')} */

/**
 * Kmoe (vol.moe / kxx.moe)
 *
 * 站点提供 Kindle/EPUB 漫画资源目录与下载，没有公开的在线阅读图片接口。
 * 本配置实现：
 * - 列表/分页: /data_list.php?p=page
 * - 搜索: /data_list.php?s=keyword&p=page
 * - 详情与卷列表: /c/{id}.htm + /data_book.php?h={hash}
 *
 * 注意：章节阅读需要登录后在网页端下载 CBZ/EPUB/MOBI，Venera 内暂不支持直接看图。
 */
class KoxMoe extends ComicSource {
  name = "Kmoe"

  key = "koxmoe"

  version = "1.0.0"

  minAppVersion = "1.6.0"

  url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/koxmoe.js"

  settings = {
    domain: {
      title: "站点域名",
      type: "input",
      default: "https://kxx.moe",
    },
  }

  get baseUrl() {
    let domain = "https://kxx.moe"
    try {
      const value = this.loadSetting("domain")
      if (typeof value === "string" && value.trim()) {
        domain = value.trim()
      }
    } catch (e) {}
    domain = domain.replace(/\/+$/, "")
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain
    return domain
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: this.baseUrl + "/",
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
    if (u.charAt(0) === "/") return this.baseUrl + u
    return "https://" + u
  }

  extractId(url) {
    const m = String(url || "").match(/\/c\/([A-Za-z0-9_-]+)\.htm/i)
    return m ? m[1] : null
  }

  parseComic(item) {
    if (!item) return null
    const id = item.id || this.extractId(item.url_book || item.urlBook || "")
    const title = this.decodeEntities(item.name || item.title || "")
    if (!id || !title) return null
    return new Comic({
      id: String(id),
      title: title,
      subTitle: item.author || "",
      cover: this.fixUrl(item.url_cover || item.urlCover || ""),
      description:
        `${item.status || ""} ${item.lang || ""} ${item.newvol || ""}`.trim(),
      tags: [item.lang, item.status].filter(Boolean),
    })
  }

  async getList(keyword, page) {
    const p = page && page > 1 ? page : 1
    let url = `${this.baseUrl}/data_list.php?p=${p}`
    if (keyword) {
      url += `&s=${encodeURIComponent(keyword)}`
    }
    const res = await Network.get(url, this.headers)
    if (res.status !== 200) {
      throw `请求失败: HTTP ${res.status}`
    }
    let json
    try {
      json = JSON.parse(res.body)
    } catch (e) {
      throw "接口返回数据解析失败"
    }
    const list = Array.isArray(json.data) ? json.data : []
    const comics = list.map((x) => this.parseComic(x)).filter(Boolean)
    const totalPage = parseInt(json.totalpage || "0")
    return {
      comics: comics,
      maxPage:
        totalPage > 0
          ? totalPage
          : parseInt(json.nowpage || String(p)) || p,
    }
  }

  explore = [
    {
      title: "全部漫画",
      type: "multiPageComicList",
      load: async (page) => this.getList("", page),
    },
  ]

  category = {
    title: this.name,
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["全部"],
        itemType: "category",
        categoryParams: [""],
      },
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      return await this.getList(param || "", page)
    },
    optionList: [],
  }

  search = {
    load: async (keyword, options, page) => {
      return await this.getList(keyword, page)
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: (url) => ({ headers: this.headers }),

    loadInfo: async (id) => {
      const bookKey = String(id || "").trim()
      if (!bookKey) throw "无效的漫画ID"
      const pageUrl = `${this.baseUrl}/c/${encodeURIComponent(bookKey)}.htm`
      const res = await Network.get(pageUrl, this.headers)
      if (res.status !== 200) {
        throw `获取详情失败: HTTP ${res.status}`
      }
      const html = res.body

      let title = bookKey
      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i)
      if (titleMatch) {
        title = this.decodeEntities(titleMatch[1]).replace(/\s*\[Kmoe\]\s*$/i, "")
        title = title.split(" : ")[0].trim() || title
      }
      if (!title) {
        const h1 = html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i)
        if (h1) title = this.decodeEntities(h1[1])
      }

      let cover = ""
      const coverMatch =
        html.match(/<img[^>]+class=["'][^"']*img_book[^"']*["'][^>]+src=["']([^"']+)["']/i) ||
        html.match(/<img[^>]+src=["']([^"']+)["'][^>]+class=["'][^"']*img_book/i) ||
        html.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      if (coverMatch) cover = this.fixUrl(coverMatch[1])

      let author = ""
      const authorMatch =
        html.match(/作者[：:]\s*<[^>]*>\s*([^<]+)/i) ||
        html.match(/<a[^>]+href=["'][^"']*list\.php\?s=[^"']*["'][^>]*>([^<]+)<\/a>/i)
      if (authorMatch) author = this.decodeEntities(authorMatch[1])

      let description = ""
      const descMatch = html.match(
        /document\.getElementById\(["']div_desc_content["']\)\.innerHTML\s*=\s*["']([\s\S]*?)["'];/
      )
      if (descMatch) {
        description = this.decodeEntities(descMatch[1].replace(/\\"/g, '"'))
      }

      let status = ""
      const statusMatch = html.match(/var\s+bookstatus\s*=\s*["']([^"']*)["']/i)
      if (statusMatch) status = statusMatch[1]

      const chapters = {}
      const hashMatch = html.match(/Kmoe\.book\(\s*[^,]+,\s*["']([^"']+)["']\s*\)/i)
      const hash = hashMatch ? hashMatch[1] : ""
      if (hash) {
        try {
          const dataRes = await Network.get(
            `${this.baseUrl}/data_book.php?h=${encodeURIComponent(hash)}`,
            this.headers
          )
          if (dataRes.status === 200) {
            const bookData = JSON.parse(dataRes.body)
            if (Array.isArray(bookData.voldata)) {
              for (const vol of bookData.voldata) {
                if (!vol || vol[0] == null) continue
                const volId = String(vol[0])
                const type = vol[3] ? String(vol[3]) : ""
                const volName = vol[5] ? String(vol[5]) : `第${volId}卷`
                const pages = vol[7] ? `（${vol[7]}页）` : ""
                chapters[volId] = `${volName}${type ? "" : ""}${pages}`.trim()
              }
            }
          }
        } catch (e) {
          // 详情页仍可展示，不因卷数据失败而整体报错
        }
      }

      const tags = {}
      if (author) tags["作者"] = [author]
      if (status) tags["状态"] = [status]
      const langMatch = html.match(/var\s+is_jpn\s*=\s*["']?(\d+)/i)
      if (langMatch && langMatch[1] === "1") tags["语言"] = ["日文"]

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
      throw "Kmoe 仅提供 CBZ/EPUB/MOBI 下载，暂不支持在线阅读图片；请在网页端登录后下载对应卷"
    },

    onImageLoad: (url, comicId, epId) => ({ headers: this.headers }),

    link: {
      domains: ["vol.moe", "www.vol.moe", "kxx.moe", "kzo.moe", "www.kxx.moe"],
      linkToId: (url) => {
        const m = String(url || "").match(/\/c\/([A-Za-z0-9_-]+)\.htm/i)
        return m ? m[1] : null
      },
    },

    enableTagsTranslate: false,
  }
}
